/**
 * 比赛记录筛选状态：关键词防抖、平台、时间预设与自定义起止日期。
 *
 * 只把可发送给后端的查询片段交给调用方；自定义日期未填完整或非法时不触发请求，
 * 已生效的时间筛选保持不变，并在界面提示补全起止日期。
 */
import { computed, onScopeDispose, ref } from "vue"
import {
  contestCustomRangeError,
  contestTimePresetRange,
  shanghaiContestDateRange,
  type ContestPlatformValue,
  type ContestQueryPatch,
  type ContestTimePreset,
} from "./filters"

export const CONTEST_SEARCH_DEBOUNCE_MS = 300

export const useContestFilters = (onApply: (patch: ContestQueryPatch) => void | Promise<void>) => {
  const keyword = ref("")
  const platform = ref<ContestPlatformValue | undefined>(undefined)
  const preset = ref<ContestTimePreset>("all")
  const customFrom = ref("")
  const customTo = ref("")

  const customError = computed(() => {
    const error = contestCustomRangeError(customFrom.value, customTo.value)
    if (error !== "") return error
    if (preset.value === "custom" && (!customFrom.value || !customTo.value)) {
      return "请选择开始和结束日期"
    }
    return ""
  })
  const hasActiveFilters = computed(
    () => keyword.value.trim() !== "" || platform.value !== undefined || preset.value !== "all",
  )

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let appliedKeyword = ""

  const clearTimer = (): void => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
  }

  const applyKeywordNow = (): void => {
    clearTimer()
    const next = keyword.value.trim()
    if (next === appliedKeyword) return
    appliedKeyword = next
    void onApply({ q: next || undefined })
  }

  const setKeyword = (value: string): void => {
    keyword.value = value
    clearTimer()
    debounceTimer = setTimeout(applyKeywordNow, CONTEST_SEARCH_DEBOUNCE_MS)
  }

  const clearKeyword = (): void => {
    keyword.value = ""
    applyKeywordNow()
  }

  const setPlatform = (value: ContestPlatformValue | undefined): void => {
    if (value === platform.value) return
    platform.value = value
    void onApply({ platform: value })
  }

  const applyCustomRange = (): void => {
    if (preset.value !== "custom" || customError.value !== "") return
    const range = shanghaiContestDateRange(customFrom.value, customTo.value)
    if (!range) return
    void onApply(range)
  }

  const setCustomFrom = (value: string): void => {
    customFrom.value = value
    applyCustomRange()
  }

  const setCustomTo = (value: string): void => {
    customTo.value = value
    applyCustomRange()
  }

  const setPreset = (value: ContestTimePreset): void => {
    if (value === preset.value) return
    preset.value = value
    if (value === "custom") {
      // 起止日期没填完时不发请求：上一次生效的时间范围继续保留，界面提示补全。
      const range = shanghaiContestDateRange(customFrom.value, customTo.value)
      if (range) void onApply(range)
      return
    }
    if (value === "all") {
      void onApply({ from: undefined, to: undefined })
      return
    }
    void onApply(contestTimePresetRange(value))
  }

  const reset = (): void => {
    clearTimer()
    keyword.value = ""
    platform.value = undefined
    preset.value = "all"
    customFrom.value = ""
    customTo.value = ""
    appliedKeyword = ""
    void onApply({ q: undefined, platform: undefined, from: undefined, to: undefined })
  }

  onScopeDispose(clearTimer)

  return {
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
  }
}
