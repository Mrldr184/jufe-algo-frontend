<template>
  <div class="stack">
    <div class="seg-tabs" role="tablist" aria-label="排行榜视图">
      <button
        type="button"
        class="t"
        role="tab"
        :class="{ on: mode === 'user' }"
        :aria-selected="mode === 'user'"
        @click="switchMode('user')"
      >
        用户
      </button>
      <button
        type="button"
        class="t"
        role="tab"
        :class="{ on: mode === 'team' }"
        :aria-selected="mode === 'team'"
        @click="switchMode('team')"
      >
        团队
      </button>
    </div>

    <LoadingState v-if="loading" title="排行榜" subtitle="按刷题数" />

    <div v-else class="card">
      <div class="card-h">
        <div class="card-t">排行榜</div>
        <div class="card-s">按刷题数</div>
      </div>
      <div class="card-b">
        <ErrorState v-if="errorText" title="排行榜加载失败" :message="errorText" @retry="retry" />
        <EmptyState
          v-else-if="rows.length === 0"
          :icon="mode === 'team' ? 'inbox' : 'trophy'"
          :title="mode === 'team' ? '还没有团队' : '暂无排行数据'"
          :description="
            mode === 'team'
              ? '新建团队后，成员会按团队汇总排名。'
              : '等同学们提交后，这里会出现全站排行。'
          "
        >
          <AppButton v-if="mode === 'team'" variant="primary" size="sm" @click="goTeam">
            新建团队
          </AppButton>
        </EmptyState>
        <template v-else>
          <div class="tbl th rkrow">
            <span>排名</span>
            <span>{{ mode === "user" ? "用户" : "团队" }}</span>
            <span class="hide-1024">{{ mode === "user" ? "组" : "成员" }}</span>
            <span class="num">刷题数</span>
            <span class="num hide-640">提交数</span>
          </div>
          <div
            v-for="row in rows"
            :key="rowKey(row)"
            class="tbl rkrow"
            :class="{ top3: row.rank <= 3 }"
          >
            <span class="num">{{ row.rank }}</span>
            <span class="who">
              <span class="nm" :title="row.name">{{ row.name }}</span>
              <span v-if="isMe(row)" class="me-tag">我</span>
            </span>
            <span class="muted hide-1024 group-cell" :title="groupColumn(row)">{{
              groupColumn(row)
            }}</span>
            <span class="num">{{ row.acTotal }}</span>
            <span class="num hide-640">{{ row.submitTotal }}</span>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, { type CoreStatisticRankingItem } from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { useUserStore } from "@/stores/user"
import { MAX_PAGE_FETCH } from "@/utils/pagination"
import { mapTeamRankingRows, mapUserRankingRows, type RankingTableRow } from "@/utils/statistics"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "Rank" })

/**
 * 排行榜（v11 demo data-screen="rank"，结构级）。
 *
 * 结构：用户/团队分段 tab + 卡内 .tbl.rkrow（前 3 名 .top3 2px 色条）；窄屏隐列由公共类负责
 * （≤1024 隐「组」、≤640 隐「提交数」）。
 * 数据：GET /core/statistic/ranking，pageSize 上限 50（后端会静默 clamp），必须按页循环拉全；
 *   行映射复用 utils/statistics 里已被单测覆盖的 mapUserRankingRows / mapTeamRankingRows。
 * 组名：ranking 用户模式只返回 groupId，用 API.user.group.listAll() 映射；失败 / 未分组兜底「—」/「未分组」。
 */
type RankMode = "user" | "team"

interface RankingFetchResult {
  ok: boolean
  message?: string
  rows: RankingTableRow[]
}

/** 后端 maxRankingPageSize = 50，超过会被静默截断；页数上限复用 MAX_PAGE_FETCH 防死循环 */
const RANKING_PAGE_SIZE = 50

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const mode = ref<RankMode>(route.query.mode === "team" ? "team" : "user")
const loading = ref(false)
const errorText = ref("")
const rows = ref<RankingTableRow[]>([])
const groupNames = ref<Record<number, string>>({})

/** 已加载模式缓存：切回不重复请求；换模式时按需重新拉 */
const cache = new Map<RankMode, RankingTableRow[]>()
let requestToken = 0

const isMe = (row: RankingTableRow): boolean =>
  mode.value === "user" && row.id === Number(userStore.userId)

const rowKey = (row: RankingTableRow): string => mode.value + "-" + String(row.id)

/** 第三列：用户模式显示组名（groupId=0「未分组」，映射失败「—」），团队模式显示成员数 */
const groupColumn = (row: RankingTableRow): string => {
  if (mode.value === "team") return String(row.members) + " 人"
  const groupId = Number(row.groupId || 0)
  if (!groupId) return "未分组"
  return groupNames.value[groupId] || "—"
}

const loadGroupNames = async () => {
  const response = await API.user.group.listAll()
  if (!response.success) return
  const map: Record<number, string> = {}
  for (const group of response.data?.list || []) {
    const id = Number(group.id)
    const name = String(group.name || "").trim()
    if (id > 0 && name) map[id] = name
  }
  groupNames.value = map
}

const fetchAllRanking = async (target: RankMode): Promise<RankingFetchResult> => {
  const totalResponse = await API.core.statistic.ranking({ mode: target, page: 1, pageSize: 1 })
  if (!totalResponse.success) {
    return { ok: false, message: totalResponse.message || "加载排行榜失败", rows: [] }
  }
  const total = Math.max(0, Math.floor(Number(totalResponse.data?.data?.total) || 0))
  if (total === 0) return { ok: true, rows: [] }

  const pageCount = Math.min(Math.ceil(total / RANKING_PAGE_SIZE), MAX_PAGE_FETCH)
  const list: RankingTableRow[] = []
  for (let page = 1; page <= pageCount; page += 1) {
    const response = await API.core.statistic.ranking({
      mode: target,
      page,
      pageSize: RANKING_PAGE_SIZE,
    })
    if (!response.success) {
      return { ok: false, message: response.message || "加载排行榜失败", rows: [] }
    }
    const pageList: CoreStatisticRankingItem[] = response.data?.data?.list || []
    if (pageList.length === 0) break
    const startRank = (page - 1) * RANKING_PAGE_SIZE + 1
    list.push(
      ...(target === "team"
        ? mapTeamRankingRows(pageList, startRank)
        : mapUserRankingRows(pageList, startRank)),
    )
    if (list.length >= total || pageList.length < RANKING_PAGE_SIZE) break
  }
  return { ok: true, rows: list }
}

const loadRanking = async (target: RankMode) => {
  const token = ++requestToken
  loading.value = true
  errorText.value = ""
  rows.value = []
  try {
    const result = await fetchAllRanking(target)
    if (token !== requestToken) return
    if (!result.ok) {
      errorText.value = result.message || "加载排行榜失败"
      return
    }
    cache.set(target, result.rows)
    if (mode.value === target) rows.value = result.rows
  } finally {
    if (token === requestToken) loading.value = false
  }
}

const switchMode = (next: RankMode) => {
  if (mode.value === next) return
  mode.value = next
  const cached = cache.get(next)
  if (cached) {
    errorText.value = ""
    rows.value = cached
    return
  }
  void loadRanking(next)
}

const retry = () => void loadRanking(mode.value)
const goTeam = () => router.push("/profile")

onMounted(() => {
  void loadGroupNames()
  void loadRanking(mode.value)
})

// PR7：KeepAlive 再次进入（距上次 >60s）刷新组名与当前模式的排行榜。
useActivationRefresh(() => {
  void loadGroupNames()
  void loadRanking(mode.value)
})
</script>

<style scoped>
/* 只补布局：组名 / 成员列过长时单行省略（数值列不省略） */
.group-cell {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
