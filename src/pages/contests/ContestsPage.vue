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

    <div class="ct-intro">
      <p class="ct-intro-text">
        这里汇总各平台的比赛记录与近期赛程，可按名称、平台或时间找到想看的比赛。
      </p>
      <div class="seg-tabs ct-view-tabs" role="tablist" aria-label="比赛视图">
        <button
          type="button"
          class="t"
          :class="{ on: view === 'records' }"
          role="tab"
          :aria-selected="view === 'records'"
          data-testid="tab-records"
          @click="setView('records')"
        >
          比赛记录
        </button>
        <button
          type="button"
          class="t"
          :class="{ on: view === 'calendar' }"
          role="tab"
          :aria-selected="view === 'calendar'"
          data-testid="tab-calendar"
          @click="setView('calendar')"
        >
          比赛日历
        </button>
      </div>
    </div>

    <ContestRecordsView
      v-if="view === 'records'"
      :rows="contestRows"
      :loading="contestLoading"
      :error-text="contestError"
      :has-prev="contestHasPrev"
      :has-next="contestHasNext"
      :depth="contestDepth"
      :joined="joined"
      :loaded="contestsLoaded"
      @query="onContestQuery"
      @update:joined="setJoined"
      @refresh="refreshContests"
      @prev="contestGoPrev"
      @next="contestGoNext"
      @go-calendar="setView('calendar')"
    />

    <ContestCalendarView
      v-else
      :rows="calendarRows"
      :loading="calendarLoading"
      :error-text="calendarError"
      :has-prev="calendarHasPrev"
      :has-next="calendarHasNext"
      :depth="calendarDepth"
      :loaded="calendarLoaded"
      @query="onCalendarQuery"
      @refresh="refreshCalendar"
      @prev="calendarGoPrev"
      @next="calendarGoNext"
      @go-records="setView('records')"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 比赛单页（/contests）：比赛记录 / 比赛日历。
 *
 * 记录默认 scope=ALL 看全站比赛，「我参加的」传 joined=true；筛选条件变化走游标 reload。
 * URL query 是分享入口：?tab=records|calendar&scope=joined；旧的 ?tab=all|joined|calendar
 * 仍落到对应视图，/contest-calendar 永久重定向带 tab=calendar。
 */
import { computed, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import {
  useContestCalendar,
  useContests,
  type CalendarQuery,
  type ContestQueryPatch,
} from "@/features/contest"
import AppButton from "@/shared/ui/AppButton.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import ContestCalendarView from "./components/ContestCalendarView.vue"
import ContestRecordsView from "./components/ContestRecordsView.vue"

type ContestView = "records" | "calendar"

const crumbs = [{ label: "比赛" }]

const firstQueryValue = (value: unknown): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" ? raw.trim().toLowerCase() : ""
}

const normalizeView = (rawTab: unknown): ContestView =>
  firstQueryValue(rawTab) === "calendar" ? "calendar" : "records"

const normalizeJoined = (rawTab: unknown, rawScope: unknown): boolean => {
  const tab = firstQueryValue(rawTab)
  const scope = firstQueryValue(rawScope)
  return tab === "joined" || scope === "joined"
}

const buildRouteQuery = (nextView: ContestView, nextJoined: boolean): Record<string, string> => {
  if (nextView === "calendar") return { tab: "calendar" }
  return nextJoined ? { tab: "records", scope: "joined" } : { tab: "records" }
}

const route = useRoute()
const router = useRouter()
const view = ref<ContestView>(normalizeView(route.query.tab))
const joined = ref<boolean>(normalizeJoined(route.query.tab, route.query.scope))

watch(
  () => [route.query.tab, route.query.scope] as const,
  ([tab, scope]) => {
    view.value = normalizeView(tab)
    joined.value = normalizeJoined(tab, scope)
  },
)

const {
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
} = useContests({ scope: "ALL", ...(joined.value ? { joined: true } : {}) })

const {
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
const contestsLoaded = ref(false)
const calendarLoaded = ref(false)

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
  calendarLoaded.value = true
}

watch(view, (next) => {
  if (next === "calendar") void ensureCalendar()
  else void ensureContests()
})

watch(joined, (next) => {
  if (view.value !== "records" || !contestsStarted.value) return
  void applyContestQuery({ joined: next ? true : undefined })
})

if (view.value === "calendar") void ensureCalendar()
else void ensureContests()

const setView = (next: ContestView): void => {
  if (next === view.value) return
  view.value = next
  void router.replace({
    path: "/contests",
    query: buildRouteQuery(next, next === "calendar" ? false : joined.value),
  })
}

const setJoined = (next: boolean): void => {
  if (next === joined.value) return
  joined.value = next
  void router.replace({ path: "/contests", query: buildRouteQuery("records", next) })
}

const onContestQuery = (patch: ContestQueryPatch): void => {
  void applyContestQuery({ ...patch, joined: joined.value ? true : undefined })
}

const onCalendarQuery = (patch: Partial<CalendarQuery>): void => {
  void applyCalendarQuery(patch)
}

const activeLoading = computed(() =>
  view.value === "calendar" ? calendarLoading.value : contestLoading.value,
)

const refreshActive = (): void => {
  if (view.value === "calendar") void refreshCalendar()
  else void refreshContests()
}

// 页面被 KeepAlive 缓存后，返回本页时后台刷新当前视图；首次激活不重复请求
useActivationRefresh(refreshActive)
</script>
