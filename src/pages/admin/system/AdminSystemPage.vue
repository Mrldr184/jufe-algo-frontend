<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton
        size="sm"
        :disabled="healthLoading"
        data-testid="system-health-refresh"
        @click="loadHealth"
      >
        刷新
      </AppButton>
    </PageHeader>

    <section class="card" data-testid="system-health-card">
      <div class="card-h">
        <div class="card-t">服务状态</div>
      </div>
      <div class="card-b">
        <LoadingState v-if="healthLoading" title="正在检查" subtitle="" :height="60" />
        <template v-else>
          <p class="health-line">
            <span
              class="st"
              :class="healthTone"
              data-testid="system-health-status"
              :data-state="healthState"
            >
              {{ healthLabel }}
            </span>
            <span class="health-ver" data-testid="system-health-version">
              版本 {{ health?.version ?? "—" }}
            </span>
          </p>
          <p v-if="healthNote" class="note" data-testid="system-health-note">{{ healthNote }}</p>

          <dl v-if="health" class="facts">
            <div class="fact">
              <dt>数据库</dt>
              <dd
                :class="health.db === 'ok' ? 'ok' : 'bad'"
                data-testid="system-health-db"
                :data-db="health.db"
              >
                {{ health.db === "ok" ? "正常" : "不可用" }}
              </dd>
            </div>
            <div class="fact">
              <dt>迁移版本</dt>
              <dd
                :class="health.migration.ok ? 'ok' : 'bad'"
                data-testid="system-health-migration"
                :data-ready="health.migration.ok ? 'true' : 'false'"
              >
                {{ health.migration.version }}（{{ health.migration.ok ? "已到位" : "未到位" }}）
              </dd>
            </div>
            <div class="fact">
              <dt>作业队列</dt>
              <dd data-testid="system-health-river">{{ health.river.queued }} 个待处理</dd>
            </div>
          </dl>

          <div
            v-if="health && (health.sources?.length ?? 0) > 0"
            class="sources"
            data-testid="system-health-sources"
          >
            <h3 class="sources-t">上游数据源新鲜度</h3>
            <ul class="source-list">
              <li
                v-for="source in health.sources ?? []"
                :key="source.platform"
                class="source"
                data-testid="system-health-source"
                :data-platform="source.platform"
              >
                <div class="source-head">
                  <span class="source-name" data-testid="source-name">{{
                    platformLabelOf(source.platform)
                  }}</span>
                  <span
                    class="st"
                    :class="sourceTone(source.status)"
                    data-testid="source-status"
                    :data-status="source.status"
                    >{{ sourceStatusLabel(source.status) }}</span
                  >
                </div>
                <dl class="source-facts">
                  <div class="fact">
                    <dt>最近上游数据</dt>
                    <dd data-testid="source-last-upstream">
                      {{ formatShanghaiDateTime(source.last_upstream_at) }}
                    </dd>
                  </div>
                  <div class="fact">
                    <dt>连续空窗</dt>
                    <dd data-testid="source-consecutive-empty">
                      {{ source.consecutive_empty }} 次
                    </dd>
                  </div>
                  <div v-if="source.last_error" class="fact fact--wide">
                    <dt>最近异常</dt>
                    <dd data-testid="source-last-error">{{ source.last_error }}</dd>
                  </div>
                </dl>
              </li>
            </ul>
          </div>
        </template>
      </div>
    </section>

    <div class="card">
      <div class="card-b tabs-bar">
        <div class="seg-tabs" role="tablist" aria-label="运维与系统分区">
          <button
            type="button"
            class="t"
            :class="{ on: tab === 'logs' }"
            role="tab"
            :aria-selected="tab === 'logs'"
            data-testid="system-tab-logs"
            @click="switchTab('logs')"
          >
            操作日志
          </button>
          <button
            type="button"
            class="t"
            :class="{ on: tab === 'config' }"
            role="tab"
            :aria-selected="tab === 'config'"
            data-testid="system-tab-config"
            @click="switchTab('config')"
          >
            系统配置
          </button>
        </div>
      </div>
    </div>

    <AdminOperationLogsPage v-if="tab === 'logs'" embedded />
    <AdminSystemConfigsPage v-else embedded />
  </section>
</template>

<script setup lang="ts">
/**
 * 运维与系统：服务状态 + 操作日志 + 系统配置。
 *
 * 服务状态读 GET /api/admin/system/health（仅 ADMIN，恒 200，降级写在 body 里）：
 * /healthz 只允许本机，浏览器打不到，不再直连。四个状态互斥且都有可见出口：
 * 正常 / 降级（body 里 status=degraded、db=down、migration.ok=false）/ 异常（4xx5xx 的 problem）/ 不可达（网络失败，status=0）。
 * 403 不整页拦截：状态卡上写「当前账号无权查看服务状态」，日志与配置分区各自处理自己的 403。
 *
 * - 日志/配置复用原后台页组件（embedded 去掉各自页头），避免第三套实现。
 * - 分区状态同步到 query.tab，旧 /admin/operation-logs 与 /admin/system-configs 直接 redirect 到这里。
 */
import { computed, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import { formatShanghaiDateTime, getSystemHealth, type SystemHealth } from "@/features/admin-ops"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { problemMessage, type Problem } from "@/shared/api/problem"
import { platformLabelOf } from "@/shared/utils/platform"
import AdminOperationLogsPage from "@/pages/admin/operation-logs/AdminOperationLogsPage.vue"
import AdminSystemConfigsPage from "@/pages/admin/system-configs/AdminSystemConfigsPage.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "运维与系统" }]

type TabKey = "logs" | "config"
/** 状态卡的五种出口：契约里的两态 + 三类拿不到快照的原因 */
type HealthState = "ok" | "degraded" | "error" | "unreachable" | "forbidden"

const route = useRoute()
const router = useRouter()

const tab = ref<TabKey>(route.query.tab === "config" ? "config" : "logs")
const health = ref<SystemHealth | null>(null)
const healthProblem = ref<Problem | null>(null)
const healthLoading = ref(true)

const healthState = computed<HealthState>(() => {
  const problem = healthProblem.value
  if (problem) {
    if (problem.status === 403) return "forbidden"
    // status=0 只在传输层拿不到响应（断网/连接被重置）时出现，见 features/admin-ops/api.ts
    return problem.status === 0 ? "unreachable" : "error"
  }
  const current = health.value
  if (!current) return "error"
  const degraded = current.status === "degraded" || current.db === "down" || !current.migration.ok
  return degraded ? "degraded" : "ok"
})

const healthLabel = computed(() => {
  switch (healthState.value) {
    case "ok":
      return "正常"
    case "degraded":
      return "降级"
    case "unreachable":
      return "不可达"
    case "forbidden":
      return "无权查看"
    default:
      return "异常"
  }
})

const healthTone = computed(() => {
  if (healthState.value === "ok") return "ok"
  if (healthState.value === "degraded") return "wait"
  return "bad"
})

type SourceStatus = "ok" | "stale" | "unknown"

/** 上游数据源新鲜度状态 → 中文（opaque 新枚举原样展示） */
const sourceStatusLabel = (status?: string | null): string => {
  switch (status) {
    case "ok":
      return "正常"
    case "stale":
      return "停更"
    case "unknown":
      return "未知"
    default:
      return status || "未知"
  }
}

const sourceTone = (status?: string | null): "ok" | "wait" | "bad" => {
  switch (status as SourceStatus | string | null | undefined) {
    case "ok":
      return "ok"
    case "unknown":
      return "wait"
    default:
      return "bad"
  }
}

/** 降级时逐项说清是哪一条依赖出问题，不笼统写「服务降级」 */
const degradedReasons = computed(() => {
  const current = health.value
  if (!current) return []
  const reasons: string[] = []
  if (current.db === "down") reasons.push("数据库不可用")
  if (!current.migration.ok) reasons.push("迁移版本未到位")
  if (reasons.length === 0 && current.status === "degraded") reasons.push("依赖异常")
  return reasons
})

const healthNote = computed(() => {
  const problem = healthProblem.value
  switch (healthState.value) {
    case "forbidden":
      return "当前账号无权查看服务状态。"
    case "unreachable":
      return "无法连接服务。"
    case "error":
      return problem ? problemMessage(problem) : "暂时无法获取服务状态。"
    case "degraded":
      return "降级：" + degradedReasons.value.join("、") + "。"
    default:
      return ""
  }
})

const loadHealth = async (): Promise<void> => {
  healthLoading.value = true
  healthProblem.value = null
  const result = await getSystemHealth()
  health.value = result.data
  healthProblem.value = result.problem
  healthLoading.value = false
}

const switchTab = (next: TabKey): void => {
  if (tab.value === next) return
  tab.value = next
  void router.replace({ path: "/dashboard/system", query: { tab: next } })
}

watch(
  () => route.query.tab,
  (value) => {
    tab.value = value === "config" ? "config" : "logs"
  },
)

onMounted(() => {
  void loadHealth()
})
</script>

<style scoped>
.health-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 0;
}
.health-ver {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--ink-3);
}
.note {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 32px;
  margin: 12px 0 0;
}
.fact {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.fact dt {
  font-size: 12px;
  color: var(--ink-3);
}
.fact dd {
  margin: 0;
  font-size: 13px;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.fact dd.ok {
  color: var(--ink);
}
.fact dd.bad {
  color: var(--bad);
}
.sources {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
}
.sources-t {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
}
.source-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px 16px;
}
.source {
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  background: var(--card-2);
}
.source-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.source-name {
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}
.source-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 6px 0 0;
}
.fact--wide {
  flex: 1 1 100%;
}
.source-facts .fact dt {
  font-size: 12px;
  color: var(--ink-3);
}
.source-facts .fact dd {
  font-size: 12px;
  color: var(--ink);
}
.tabs-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
</style>
