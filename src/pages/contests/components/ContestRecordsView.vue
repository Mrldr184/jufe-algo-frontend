<template>
  <div class="ct-view">
    <div class="ct-section-head">
      <div class="ct-section-copy">
        <h2 class="ct-section-title">全部比赛</h2>
        <p class="ct-section-desc">汇总各平台比赛记录，时间均为北京时间。</p>
      </div>
      <div class="seg-tabs ct-scope-tabs" role="tablist" aria-label="比赛范围">
        <button
          type="button"
          class="t"
          :class="{ on: !joined }"
          role="tab"
          :aria-selected="!joined"
          data-testid="scope-all"
          @click="emit('update:joined', false)"
        >
          全部比赛
        </button>
        <button
          type="button"
          class="t"
          :class="{ on: joined }"
          role="tab"
          :aria-selected="joined"
          data-testid="scope-joined"
          @click="emit('update:joined', true)"
        >
          我参加的
        </button>
      </div>
    </div>

    <ContestFilterBar
      :keyword="keyword"
      :platform="platform"
      :preset="preset"
      :custom-from="customFrom"
      :custom-to="customTo"
      :custom-error="customError"
      @update:keyword="setKeyword"
      @update:platform="setPlatform"
      @update:preset="setPreset"
      @update:custom-from="setCustomFrom"
      @update:custom-to="setCustomTo"
      @search="applyKeywordNow"
      @clear-search="clearKeyword"
      @reset="reset"
    />

    <div v-if="errorText" class="card ct-state-card">
      <div class="card-b">
        <ErrorState title="比赛加载失败" :message="errorText" @retry="emit('refresh')" />
      </div>
    </div>
    <LoadingState
      v-else-if="loading && rows.length === 0"
      title="正在读取比赛"
      subtitle=""
      :height="120"
    />
    <div v-else-if="isEmpty" class="card ct-state-card">
      <div class="card-b">
        <EmptyState
          :title="emptyTitle"
          :description="emptyDescription"
          icon="trophy"
          data-testid="contest-empty"
        >
          <template v-if="emptyKind === 'filtered'">
            <AppButton size="sm" variant="primary" data-testid="contest-empty-reset" @click="reset">
              重置筛选
            </AppButton>
            <AppButton
              v-if="joined"
              size="sm"
              data-testid="contest-empty-all"
              @click="emit('update:joined', false)"
            >
              查看全部比赛
            </AppButton>
          </template>
          <AppButton
            v-else-if="emptyKind === 'joined'"
            size="sm"
            variant="primary"
            data-testid="contest-empty-all"
            @click="emit('update:joined', false)"
          >
            查看全部比赛
          </AppButton>
          <AppButton
            size="sm"
            :variant="emptyKind === 'none' ? 'primary' : 'default'"
            data-testid="contest-empty-calendar"
            @click="emit('go-calendar')"
          >
            查看日历
          </AppButton>
        </EmptyState>
      </div>
    </div>
    <ContestCardList v-else :rows="rows" :loading="loading" />

    <CursorPager
      :has-prev="hasPrev"
      :has-next="hasNext"
      :depth="depth"
      :disabled="loading"
      @prev="emit('prev')"
      @next="emit('next')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue"
import {
  ContestCardList,
  ContestFilterBar,
  useContestFilters,
  type Contest,
  type ContestQueryPatch,
} from "@/features/contest"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"

const props = withDefaults(
  defineProps<{
    rows: Contest[]
    loading?: boolean
    errorText?: string
    hasPrev: boolean
    hasNext: boolean
    depth: number
    joined: boolean
    loaded: boolean
  }>(),
  { loading: false, errorText: "" },
)

const emit = defineEmits<{
  query: [patch: ContestQueryPatch]
  "update:joined": [value: boolean]
  refresh: []
  prev: []
  next: []
  "go-calendar": []
}>()

const {
  keyword,
  platform,
  preset,
  customFrom,
  customTo,
  customError,
  hasActiveFilters,
  setKeyword,
  applyKeywordNow,
  clearKeyword,
  setPlatform,
  setPreset,
  setCustomFrom,
  setCustomTo,
  reset,
} = useContestFilters((patch) => emit("query", patch))

const isEmpty = computed(
  () => props.loaded && !props.loading && !props.errorText && props.rows.length === 0,
)

const emptyKind = computed<"none" | "joined" | "filtered">(() => {
  if (hasActiveFilters.value) return "filtered"
  if (props.joined) return "joined"
  return "none"
})

const emptyTitle = computed(() => {
  if (emptyKind.value === "filtered") return "没有符合条件的比赛"
  if (emptyKind.value === "joined") return "还没有参加过的比赛"
  return "还没有比赛记录"
})

const emptyDescription = computed(() => {
  if (emptyKind.value === "filtered") return "换个关键词、平台或时间范围试试。"
  if (emptyKind.value === "joined") return "参加过比赛后，这里会列出你的比赛记录。"
  return "全站比赛会随平台赛历同步出现在这里。"
})
</script>
