/**
 * 成就墙 composable：持有后端 48 条进度与前端元数据的组合结果。
 *
 * 只发一次 GET /api/achievements；筛选/排序是页面上的纯函数，不重复请求。
 */
import { computed, ref } from "vue"
import { fetchAchievements } from "./api"
import { combineAchievements, type WallAchievement } from "./achievements"

export const useAchievements = () => {
  const loading = ref(true)
  const errorText = ref("")
  const items = ref<WallAchievement[]>([])
  const total = ref(0)

  const unlockedCount = computed(() => items.value.filter((item) => item.unlocked).length)

  const load = async () => {
    loading.value = true
    errorText.value = ""
    const result = await fetchAchievements()
    if (result.problem || !result.data) {
      errorText.value = result.problem?.detail ?? "成就加载失败，请稍后重试"
      items.value = []
      total.value = 0
    } else {
      items.value = combineAchievements(result.data)
      total.value = result.data.items.length
    }
    loading.value = false
  }

  return { loading, errorText, items, total, unlockedCount, load }
}
