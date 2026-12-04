<template>
  <div class="stack">
    <LoadingState v-if="loading" title="全部成员" subtitle="正在加载成员数据" />

    <div v-else-if="errorText" class="card">
      <ErrorState title="加载失败" :message="errorText" @retry="loadMembers" />
    </div>

    <template v-else>
      <div class="strip">
        <div class="m">
          <span>成员</span><b>{{ memberTotal }}</b>
        </div>
        <div class="m">
          <span>合计 AC</span><b>{{ totalAc }}</b>
        </div>
        <div class="m">
          <span>合计提交</span><b>{{ totalSubmit }}</b>
        </div>
        <div class="m">
          <span>需关注</span><b>{{ attentionCount }}</b
          ><span>人</span>
        </div>
        <span class="sep"></span>
        <div class="gap-cell">
          <span class="lb">排序</span>
          <div class="seg-tabs strip-seg" role="group" aria-label="成员排序">
            <button
              type="button"
              class="t"
              :class="{ on: sortMode === 'attention' }"
              :aria-pressed="sortMode === 'attention'"
              @click="sortMode = 'attention'"
            >
              需关注优先
            </button>
            <button
              type="button"
              class="t"
              :class="{ on: sortMode === 'ac' }"
              :aria-pressed="sortMode === 'ac'"
              @click="sortMode = 'ac'"
            >
              AC 降序
            </button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">全部成员</div>
          <div class="card-s">{{ memberTotal }} 人</div>
        </div>
        <div class="card-b">
          <template v-if="sortedMembers.length > 0">
            <div class="tbl th mrow">
              <span>成员</span>
              <span class="num">生涯 AC</span>
              <span class="num hide-640">生涯提交</span>
              <span class="num hide-640">AC 率</span>
              <span class="num">本周 AC</span>
              <span class="num hide-1024">最后提交</span>
              <span class="status-cell">状态</span>
            </div>
            <div v-for="member in sortedMembers" :key="member.userId" class="tbl mrow">
              <span class="who">
                <span class="avatar">
                  <img v-if="member.avatar" :src="member.avatar" alt="" />
                  <template v-else>{{ member.avatarText }}</template>
                </span>
                <span class="nm" :title="member.name">{{ member.name }}</span>
                <span class="gp">{{ member.groupName }}</span>
              </span>
              <span class="num">{{ member.acCount }}</span>
              <span class="num hide-640">{{ member.submitCount }}</span>
              <span class="num hide-640">{{ member.acRate }}</span>
              <span class="num">{{ member.weekAc === null ? "—" : member.weekAc }}</span>
              <span class="num hide-1024">{{ member.lastSubmitText }}</span>
              <span class="status-cell" :title="member.needAttention ? '0 提交' : undefined">
                <template v-if="member.needAttention">
                  <span class="st bad">需关注</span><span class="muted status-note">0 提交</span>
                </template>
                <span v-else class="muted">—</span>
              </span>
            </div>
          </template>
          <EmptyState
            v-else
            title="还没有成员"
            description="等同学注册并绑定 OJ 账号后，这里会显示全组的生涯与本周训练数据。"
          >
            <AppButton size="sm" @click="loadMembers">刷新</AppButton>
          </EmptyState>
        </div>
      </div>

      <p class="foot-note">
        「需关注」= 生涯 0 提交；合计 AC / 合计提交为成员之和。本周 AC 与最后提交取自
        /api/core/statistic/ranking 的 period / lastSubmitTime。
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import API, { type CoreStatisticRankingItem } from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { shanghaiDateParts } from "@/utils/date"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "CoachOverview" })

/** 后端 ranking 接口 pageSize 上限 50（超过会被静默截断），必须按页循环拉全。 */
const RANKING_PAGE_SIZE = 50
/** 翻页保护上限：40 页 × 50 = 2000 名成员，防止后端异常时死循环。 */
const MAX_RANKING_PAGES = 40

type SortMode = "attention" | "ac"

interface CoachMemberRow {
  userId: number
  name: string
  avatar: string
  avatarText: string
  groupName: string
  acCount: number
  submitCount: number
  weekAc: number | null
  lastSubmitText: string
  acRate: string
  needAttention: boolean
}

const loading = ref(false)
const errorText = ref("")
const memberTotal = ref(0)
const members = ref<CoachMemberRow[]>([])
const sortMode = ref<SortMode>("attention")

const toNumber = (value: unknown): number => {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

const padTwo = (value: number): string => String(value).padStart(2, "0")

/** 秒级时间戳 → Asia/Shanghai 的 MM-DD HH:mm；0 / 非法值显示「—」。 */
const formatLastSubmit = (timeSeconds: unknown): string => {
  const seconds = toNumber(timeSeconds)
  if (seconds <= 0) return "—"
  const parts = shanghaiDateParts(new Date(seconds * 1000))
  return `${padTwo(parts.month)}-${padTwo(parts.day)} ${padTwo(parts.hour)}:${padTwo(parts.minute)}`
}

/** AC 率取整百分比（与 demo 一致，如 29%）；0 提交显示「—」，不出现 NaN。 */
const formatAcRate = (acCount: number, submitCount: number): string => {
  if (submitCount <= 0) return "—"
  return `${Math.round((acCount / submitCount) * 100)}%`
}

const toMemberRow = (item: CoreStatisticRankingItem): CoachMemberRow => {
  const userId = toNumber(item.userId ?? item.id)
  const name = String(item.name || item.username || `用户 ${userId}`)
  const acCount = toNumber(item.acCount)
  const submitCount = toNumber(item.submitCount)
  const weekAcValue = item.period?.ac?.thisWeek
  const weekAc =
    weekAcValue === undefined || weekAcValue === null || !Number.isFinite(Number(weekAcValue))
      ? null
      : Number(weekAcValue)
  return {
    userId,
    name,
    avatar: item.avatar || "",
    avatarText: name.slice(0, 1),
    groupName: String(item.groupName || "").trim() || "未分组",
    acCount,
    submitCount,
    weekAc,
    lastSubmitText: formatLastSubmit(item.lastSubmitTime),
    acRate: formatAcRate(acCount, submitCount),
    needAttention: submitCount === 0,
  }
}

const totalAc = computed(() => members.value.reduce((sum, item) => sum + item.acCount, 0))
const totalSubmit = computed(() => members.value.reduce((sum, item) => sum + item.submitCount, 0))
const attentionCount = computed(() => members.value.filter((item) => item.needAttention).length)

/** 默认「需关注优先」= 0 提交优先 → 生涯 AC 降序；切换只重排，不重新请求。 */
const sortedMembers = computed(() => {
  const list = [...members.value]
  list.sort((a, b) => {
    if (sortMode.value === "attention" && a.needAttention !== b.needAttention) {
      return a.needAttention ? -1 : 1
    }
    if (b.acCount !== a.acCount) return b.acCount - a.acCount
    return a.userId - b.userId
  })
  return list
})

const loadMembers = async () => {
  if (loading.value) return
  loading.value = true
  errorText.value = ""
  members.value = []
  try {
    // 先取 total（pageSize=1），再按 50/页拉全，避免被后端 pageSize 上限静默截断。
    const first = await API.core.statistic.ranking({ mode: "user", page: 1, pageSize: 1 })
    if (!first.success) {
      memberTotal.value = 0
      errorText.value = first.message || "加载全组状态失败"
      return
    }
    const total = Math.max(0, Math.floor(toNumber(first.data?.data?.total)))
    memberTotal.value = total
    if (total === 0) return

    const pageCount = Math.min(Math.ceil(total / RANKING_PAGE_SIZE), MAX_RANKING_PAGES)
    const list: CoreStatisticRankingItem[] = []
    for (let page = 1; page <= pageCount; page += 1) {
      const response = await API.core.statistic.ranking({
        mode: "user",
        page,
        pageSize: RANKING_PAGE_SIZE,
      })
      if (!response.success) {
        memberTotal.value = 0
        errorText.value = response.message || "加载全组状态失败"
        return
      }
      const pageList = response.data?.data?.list
      if (!Array.isArray(pageList) || pageList.length === 0) break
      list.push(...pageList)
      if (list.length >= total || pageList.length < RANKING_PAGE_SIZE) break
    }
    members.value = list.map(toMemberRow)
    // 翻页保护截断时以实际取到的人数为准，避免汇总条与表格行数不一致。
    if (members.value.length < memberTotal.value) memberTotal.value = members.value.length
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadMembers()
})

// PR7：KeepAlive 再次进入（距上次 >60s）刷新全组状态。
useActivationRefresh(() => loadMembers())
</script>

<style scoped>
/* 仅排版：状态列里徽章与「0 提交」的间距，颜色/圆角/字号全部来自公共类。 */
.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/*
 * ≤640：design-system 的 .mrow 只有 3 列，但本页可见 4 列（成员 / 生涯AC / 本周AC / 状态），
 * 只补第 4 列时状态列会换行压到下一行，因此补成 4 列并收窄数值列。
 * 列宽按 390 宽核算：成员列约 101px（头像 28 + 姓名约 65，3 字姓名不省略），
 * 状态下「0 提交」在窄屏改由 title 承载（保留 .st「需关注」20px），避免挤掉姓名；
 * 行距收 8px、隐去全表都是「未分组」的组名（纯冗余）。
 */
@media (max-width: 640px) {
  .mrow {
    grid-template-columns: minmax(0, 1fr) 56px 64px 72px;
    gap: 8px;
  }
  .status-note {
    display: none;
  }
  .who .gp {
    display: none;
  }
}
</style>
