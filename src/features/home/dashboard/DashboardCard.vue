<template>
  <section class="card" data-testid="home-dashboard">
    <div class="card-h">
      <div class="card-t">仪表盘</div>
      <div class="card-s">来自统计服务</div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" title="仪表盘加载失败" :message="errorText" @retry="load" />

      <LoadingState v-else-if="loading" title="正在读取仪表盘" subtitle="" :height="72" />

      <EmptyState
        v-else-if="isEmpty"
        title="还没有刷题数据"
        description="绑定 OJ 账号并同步后，这里会显示你的刷题数据"
        icon="inbox"
      />

      <template v-else>
        <div class="metrics" data-testid="home-dashboard-metrics">
          <template v-for="(item, index) in metricItems" :key="item.key">
            <span v-if="index > 0" class="sep" aria-hidden="true"></span>
            <div class="m">
              <span>{{ item.label }}</span>
              <b class="num" :data-testid="item.testId">{{ item.value }}</b>
            </div>
          </template>
        </div>
        <p v-if="excludedNote" class="note" data-testid="dashboard-availability-note">
          {{ excludedNote }}
        </p>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页仪表盘卡：只渲染后端返回的字段。
 *
 * 四项 = 今日 / 本周 / 生涯已解决题数 + 本周提交次数，全部是 OJD 现算值；
 * 不再有「本周 AC 率」（通过率整条链路已删）。缺失字段显示「—」，不做 0 兜底。
 */
import { computed, onMounted } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { platformLabelOf } from "@/shared/utils/platform"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { useDashboard } from "./useDashboard"

interface MetricItem {
  key: string
  label: string
  value: number | string
  testId: string
}

const auth = useAuthStore()
const { metrics, loading, errorText, isEmpty, load } = useDashboard(() => auth.user?.id ?? null)

const metricItems = computed<MetricItem[]>(() => {
  const items: MetricItem[] = []
  const push = (
    key: string,
    label: string,
    value: number | string | null,
    testId: string,
    missingText = "",
  ): void => {
    if (value !== null) items.push({ key, label, value, testId })
    else if (missingText) items.push({ key, label, value: missingText, testId })
  }
  push("today", "今日已解决题数", metrics.value?.todaySolved ?? null, "dashboard-today-solved")
  push("week", "本周已解决题数", metrics.value?.weekSolved ?? null, "dashboard-week-solved")
  // 本周提交次数取 WEEK 响应的 submits；缺失时显示「—」，不当 0
  push(
    "week-submits",
    "本周提交次数",
    metrics.value?.weekSubmits ?? null,
    "dashboard-week-submits",
    "—",
  )
  push("career", "生涯已解决题数", metrics.value?.careerSolved ?? null, "dashboard-career-solved")
  return items
})

const excludedNote = computed(() => {
  const platforms = metrics.value?.excludedPlatforms ?? []
  if (!platforms.length) return ""
  return (
    platforms.map((platform) => platformLabelOf(platform)).join("、") +
    " 没有提交流水：今日 / 本周的已解决题数与提交次数不含这些平台。"
  )
})

onMounted(() => {
  void load()
})
</script>

<style scoped>
.metrics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 20px;
  min-height: 56px;
}
.sep {
  width: 1px;
  height: 28px;
  background: var(--line-soft);
  flex: none;
}
@media (max-width: 640px) {
  .metrics {
    gap: 8px 12px;
  }
  .m {
    flex: 1 1 auto;
  }
  .sep {
    display: none;
  }
}
</style>
