<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton
        size="sm"
        :disabled="activeLoading"
        data-testid="contest-refresh"
        @click="refreshActive"
        >刷新</AppButton
      >
    </PageHeader>

    <div class="card">
      <div class="card-b toolbar">
        <div class="seg-tabs" role="tablist" aria-label="比赛视图">
          <button
            v-for="item in TABS"
            :key="item.value"
            class="t"
            :class="{ on: tab === item.value }"
            type="button"
            role="tab"
            :aria-selected="tab === item.value"
            :data-testid="'tab-' + item.value"
            @click="setTab(item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <template v-if="tab === 'calendar'">
          <label class="fld">
            <span>平台</span>
            <select
              :value="calendarQuery.platform ?? ''"
              data-testid="calendar-platform"
              @change="onCalendarPlatform"
            >
              <option value="">全部平台</option>
              <option value="CODEFORCES">CodeForces</option>
              <option value="ATCODER">AtCoder</option>
              <option value="NOWCODER">牛客</option>
              <option value="LUOGU">洛谷</option>
              <option value="QOJ">QOJ</option>
              <option value="LEETCODE">力扣</option>
            </select>
          </label>
          <label class="fld">
            <span>阶段</span>
            <select
              :value="calendarQuery.phase ?? ''"
              data-testid="calendar-phase"
              @change="onCalendarPhase"
            >
              <option value="">全部</option>
              <option value="UPCOMING">未开始</option>
              <option value="RUNNING">进行中</option>
              <option value="FINISHED">已结束</option>
            </select>
          </label>
        </template>

        <template v-else>
          <label class="fld">
            <span>阶段</span>
            <select :value="contestQuery.phase ?? ''" data-testid="contest-phase" @change="onPhase">
              <option value="">全部</option>
              <option value="UPCOMING">未开始</option>
              <option value="RUNNING">进行中</option>
              <option value="FINISHED">已结束</option>
            </select>
          </label>
          <label class="fld">
            <span>平台</span>
            <select
              :value="contestQuery.platform ?? ''"
              data-testid="contest-platform"
              @change="onPlatform"
            >
              <option value="">全部</option>
              <option value="CODEFORCES">CodeForces</option>
              <option value="ATCODER">AtCoder</option>
              <option value="NOWCODER">牛客</option>
              <option value="LUOGU">洛谷</option>
              <option value="QOJ">QOJ</option>
              <option value="LEETCODE">力扣</option>
            </select>
          </label>
        </template>
      </div>
    </div>

    <template v-if="tab === 'calendar'">
      <div class="card">
        <div class="card-b">
          <ContestCalendarTable
            :rows="calendarRows as unknown as Record<string, unknown>[]"
            :loading="calendarLoading"
            :error-text="calendarError"
            @refresh="refreshCalendar"
          />
          <CursorPager
            :has-prev="calendarHasPrev"
            :has-next="calendarHasNext"
            :depth="calendarDepth"
            :disabled="calendarLoading"
            @prev="calendarGoPrev"
            @next="calendarGoNext"
          />
        </div>
      </div>
    </template>

    <template v-else>
      <div class="card">
        <div class="card-b">
          <ContestTable
            v-if="!contestEmpty"
            :rows="visibleRows as unknown as Record<string, unknown>[]"
            :loading="contestLoading"
            :error-text="contestError"
            @refresh="refreshContests"
          />
          <EmptyState
            v-else
            :title="emptyTitle"
            :description="emptyDescription"
            icon="trophy"
            data-testid="contest-empty"
          >
            <AppButton
              size="sm"
              variant="primary"
              data-testid="contest-empty-calendar"
              @click="setTab('calendar')"
              >查看赛历</AppButton
            >
          </EmptyState>
          <CursorPager
            :has-prev="contestHasPrev"
            :has-next="contestHasNext"
            :depth="contestDepth"
            :disabled="contestLoading"
            @prev="contestGoPrev"
            @next="contestGoNext"
          />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 比赛单页（P20 /contests）：我参加过的 / 全部比赛 / 赛历 三个 tab。
 *
 * - 前两个 tab 共用同一份比赛列表请求（全站比赛行 + 我的 rank/ac_count）；
 *   「我参加过的」只是把 rank 为空的行筛掉（筛选展示，不是另一套口径）；
 * - 赛历 tab 复用赛历列表组件与游标：近 7 天到未来 30 天；
 * - tab 状态放 URL query（?tab=joined|all|calendar），刷新 / 分享不丢；
 *   /contest-calendar 由路由永久重定向到这里并带上 tab=calendar。
 */
import { computed, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import {
  ContestCalendarTable,
  ContestTable,
  useContestCalendar,
  useContests,
  type Contest,
} from "@/features/contest"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"

type ContestTab = "joined" | "all" | "calendar"

const TABS: { value: ContestTab; label: string }[] = [
  { value: "joined", label: "我参加过的" },
  { value: "all", label: "全部比赛" },
  { value: "calendar", label: "赛历" },
]

/** URL 上没有合法 tab 时落到第一个（我参加过的） */
const normalizeTab = (raw: unknown): ContestTab =>
  raw === "all" || raw === "calendar" ? raw : "joined"

const crumbs = [{ label: "比赛" }]

const route = useRoute()
const router = useRouter()
const tab = ref<ContestTab>(normalizeTab(route.query.tab))
watch(
  () => route.query.tab,
  (raw) => {
    tab.value = normalizeTab(raw)
  },
)

const setTab = (next: ContestTab): void => {
  if (next === tab.value) return
  tab.value = next
  void router.replace({ path: "/contests", query: { tab: next } })
}

const {
  query: contestQuery,
  rows: contestRows,
  loading: contestLoading,
  errorText: contestError,
  hasNext: contestHasNext,
  hasPrev: contestHasPrev,
  depth: contestDepth,
  load: loadContests,
  refresh: refreshContests,
  applyQuery: applyContestQuery,
  goNext: contestGoNext,
  goPrev: contestGoPrev,
} = useContests()

const {
  query: calendarQuery,
  rows: calendarRows,
  loading: calendarLoading,
  errorText: calendarError,
  hasNext: calendarHasNext,
  hasPrev: calendarHasPrev,
  depth: calendarDepth,
  load: loadCalendar,
  refresh: refreshCalendar,
  applyQuery: applyCalendarQuery,
  goNext: calendarGoNext,
  goPrev: calendarGoPrev,
} = useContestCalendar()

const contestsStarted = ref(false)
const calendarStarted = ref(false)
/** 首次列表请求落地前不显示空态，避免「没数据」闪一下 */
const contestsLoaded = ref(false)

const ensureContests = async (): Promise<void> => {
  if (contestsStarted.value) return
  contestsStarted.value = true
  await loadContests()
  contestsLoaded.value = true
}

const ensureCalendar = async (): Promise<void> => {
  if (calendarStarted.value) return
  calendarStarted.value = true
  await loadCalendar()
}

watch(tab, (next) => {
  if (next === "calendar") void ensureCalendar()
  else void ensureContests()
})

if (tab.value === "calendar") void ensureCalendar()
else void ensureContests()

/** 我参加过的 = 我的 rank 有值的行（只是筛选展示） */
const joinedRows = computed<Contest[]>(() =>
  contestRows.value.filter((row) => row.rank !== null && row.rank !== undefined),
)

const visibleRows = computed<Contest[]>(() =>
  tab.value === "joined" ? joinedRows.value : contestRows.value,
)

const contestEmpty = computed(
  () =>
    contestsLoaded.value &&
    !contestLoading.value &&
    !contestError.value &&
    visibleRows.value.length === 0,
)

const emptyTitle = computed(() =>
  tab.value === "joined" ? "还没有参加过的比赛" : "还没有比赛记录",
)
const emptyDescription = computed(() =>
  tab.value === "joined"
    ? "参加过比赛后，这里会列出你的比赛记录。"
    : "全站比赛会随平台赛历同步出现在这里。",
)

const activeLoading = computed(() =>
  tab.value === "calendar" ? calendarLoading.value : contestLoading.value,
)

const refreshActive = (): void => {
  if (tab.value === "calendar") void refreshCalendar()
  else void refreshContests()
}

// 页面被 KeepAlive 缓存后，返回本页时后台刷新当前 tab；首次激活不重复请求
useActivationRefresh(refreshActive)

const onPhase = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  void applyContestQuery({ phase: (value || undefined) as never })
}

const onPlatform = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  void applyContestQuery({ platform: (value || undefined) as never })
}

const onCalendarPlatform = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  void applyCalendarQuery({ platform: (value || undefined) as never })
}

const onCalendarPhase = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  void applyCalendarQuery({ phase: (value || undefined) as never })
}
</script>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px 16px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 150px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
</style>
