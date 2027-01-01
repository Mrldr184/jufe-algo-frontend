/**
 * 成就墙 composable：持有后端 48 条进度与前端元数据的组合结果。
 *
 * 只发一次 GET /api/achievements；筛选/排序是页面上的纯函数，不重复请求。
 */
import { computed } from "vue"
import { useRequest } from "@/shared/composables/useRequest"
import { fetchAchievements, type AchievementsResponse } from "./api"
import { combineAchievements, type WallAchievement } from "./achievements"

export const useAchievements = () => {
  const { data, loading, errorText, run } = useRequest<AchievementsResponse>({
    initialLoading: true,
    errorTextOf: (problem) => problem.detail ?? "成就加载失败，请稍后重试",
  })

  const items = computed<WallAchievement[]>(() =>
    data.value ? combineAchievements(data.value) : [],
  )
  const total = computed(() => data.value?.items.length ?? 0)
  const unlockedCount = computed(() => items.value.filter((item) => item.unlocked).length)

  const load = async (): Promise<void> => {
    await run(() => fetchAchievements())
  }

  return { loading, errorText, items, total, unlockedCount, load }
}
