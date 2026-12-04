<template>
  <div class="stack">
    <!-- 热力图卡：复用 PR2 组件（真实数据） -->
    <HeatmapCard
      :data="heatmapData"
      :year="heatmapYear"
      :last-submit-at="lastSubmitAt"
      :last-sync-at="lastSyncAt"
      :loading="heatmapLoading"
      :error="heatmapError"
      @retry="loadHeatmap"
    />

    <div class="grid2">
      <!-- 提交趋势：结构级占位 —— 页面加载中显示加载态，加载完显示「建设中」空态（不画假图表） -->
      <LoadingState v-if="trendLoading" title="提交趋势" subtitle="最近 30 天" />
      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">提交趋势</div>
          <div class="card-s">最近 30 天</div>
        </div>
        <div class="card-b">
          <EmptyState
            icon="inbox"
            title="提交趋势建设中"
            description="趋势图将在下一阶段上线，暂时可以先看热力图和平台 AC 率。"
          >
            <AppButton size="sm" @click="goAllActivities">查看全部动态</AppButton>
          </EmptyState>
        </div>
      </div>

      <!-- 平台 AC 率：PLATFORM_ORDER 固定 6 行，未绑定/0 提交显示「—」 -->
      <LoadingState v-if="platformLoading" title="平台 AC 率" subtitle="AC / 提交" />
      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">平台 AC 率</div>
          <div class="card-s">AC / 提交</div>
        </div>
        <ErrorState
          v-if="platformError"
          title="平台 AC 率加载失败"
          :message="platformError"
          @retry="loadPlatform"
        />
        <div v-else class="rate">
          <div v-for="row in platformRows" :key="row.platform" class="rate-row">
            <span>{{ row.label }}</span>
            <span class="b"><i :style="{ width: row.percent + '%' }"></i></span>
            <span class="v num">{{ row.text }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import API, {
  type CoreStatisticHeatmapRequest,
  type CoreStatisticPlatformPeriodItem,
} from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import HeatmapCard from "@/components/HeatmapCard.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import type { HeatmapDatum } from "@/components/home/heatmapYear"
import { useUserStore } from "@/stores/user"
import { shanghaiDateParts } from "@/utils/date"
import { PLATFORM_ORDER, getPlatformLabel } from "@/utils/platform"
import { buildHeatmapRange } from "@/utils/statistics"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "Training" })

/**
 * 训练页（v11 demo data-screen="training"，结构级）。
 *
 * 结构：热力图卡（复用 PR2 HeatmapCard）→ .grid2（提交趋势占位 / 平台 AC 率 6 行）。
 * 数据：heatmap（提交口径）+ platformPeriod（AC / 提交）+ submitLog 最近一条 / spider.status（热力图信息栏）。
 * 五态：热力图与平台卡各自 loading/error；提交趋势按 Lead 拍板做「加载态 → 建设中空态」，不画假图表。
 */
const router = useRouter()
const userStore = useUserStore()

const currentUserId = computed(() => Number(userStore.userId) || 0)
const heatmapYear = computed(() => shanghaiDateParts(new Date()).year)

/* ---------------- 热力图 ---------------- */
const heatmapData = ref<HeatmapDatum[]>([])
const heatmapLoading = ref(true)
const heatmapError = ref("")
const lastSubmitAt = ref(0)
const lastSyncAt = ref(0)

/* ---------------- 提交趋势（结构级占位） ---------------- */
const trendLoading = ref(true)

/* ---------------- 平台 AC 率 ---------------- */
const platformStats = ref<CoreStatisticPlatformPeriodItem[]>([])
const platformLoading = ref(true)
const platformError = ref("")

const percentOf = (ac: number, submit: number): number => {
  if (!Number.isFinite(ac) || !Number.isFinite(submit) || submit <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((ac / submit) * 100)))
}

/** 按 demo 口径用整数百分比（窄列 44px）；0 提交显示「—」 */
const rateText = (ac: number, submit: number): string => {
  if (!Number.isFinite(ac) || !Number.isFinite(submit) || submit <= 0) return "—"
  return String(Math.round((ac / submit) * 100)) + "%"
}

const platformRows = computed(() =>
  PLATFORM_ORDER.map((platform) => {
    const item = platformStats.value.find((entry) => entry.platform === platform)
    const ac = Number(item?.ac?.total || 0)
    const submit = Number(item?.submit?.total || 0)
    return {
      platform,
      label: getPlatformLabel(platform) || platform,
      percent: percentOf(ac, submit),
      text: rateText(ac, submit),
    }
  }),
)

const loadHeatmap = async () => {
  heatmapLoading.value = true
  heatmapError.value = ""
  try {
    const range = buildHeatmapRange()
    const request: CoreStatisticHeatmapRequest = {
      startDate: range.startDate,
      endDate: range.endDate,
      isAc: false,
    }
    if (currentUserId.value > 0) request.userId = currentUserId.value
    const response = await API.core.statistic.heatmap(request)
    if (!response.success) {
      heatmapData.value = []
      heatmapError.value = response.message || "热力图加载失败"
      return
    }
    heatmapData.value = (response.data?.data || []).filter((item) => Number(item.count) > 0)
  } finally {
    heatmapLoading.value = false
  }
}

const loadPlatform = async () => {
  platformLoading.value = true
  platformError.value = ""
  try {
    if (!currentUserId.value) {
      platformStats.value = []
      return
    }
    const response = await API.core.statistic.platformPeriod(currentUserId.value)
    if (!response.success) {
      platformStats.value = []
      platformError.value = response.message || "平台 AC 率加载失败"
      return
    }
    platformStats.value = response.data?.data || []
  } finally {
    platformLoading.value = false
  }
}

/** 热力图信息栏「最近提交 / 同步」：最近一条提交 + 各平台最近一次成功同步的最大值 */
const loadLastActivity = async () => {
  if (!currentUserId.value) return
  const [logResponse, spiderResponse] = await Promise.all([
    API.core.submitLog.getById(currentUserId.value, -1, 1),
    API.core.spider.status(currentUserId.value),
  ])
  if (logResponse.success) {
    lastSubmitAt.value = Number(logResponse.data?.data?.[0]?.time || 0)
  }
  if (spiderResponse.success) {
    const times = (spiderResponse.data?.data || [])
      .map((item) => Number(item.lastSuccessAt) || 0)
      .filter((seconds) => seconds > 0)
    lastSyncAt.value = times.length > 0 ? Math.max(...times) : 0
  }
}

const goAllActivities = () => router.push("/allActivities")

onMounted(() => {
  void (async () => {
    try {
      await Promise.all([loadHeatmap(), loadPlatform(), loadLastActivity()])
    } finally {
      trendLoading.value = false
    }
  })()
})

// PR7：KeepAlive 再次进入（距上次 >60s）刷新热力图 / 平台明细 / 最近提交。
useActivationRefresh(() => Promise.all([loadHeatmap(), loadPlatform(), loadLastActivity()]))
</script>
