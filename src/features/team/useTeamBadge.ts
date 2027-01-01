/**
 * 团队红点状态（壳层侧栏与团队页共用）。
 *
 * - 教师恒 0（契约：教师无红点），不请求接口；
 * - 拉取失败不弹 Toast（红点是增强信息），保留上一次成功值；
 * - 页面写操作成功后 emitTeamBadgeUpdated()，壳层监听后调用 refresh()。
 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { useAuthStore } from "@/shared/stores/auth"
import { getTeamBadgeCounts, type TeamBadgeCounts } from "./api"
import { teamBadgeTotal } from "./format"

export const useTeamBadge = () => {
  const auth = useAuthStore()
  const counts = ref<TeamBadgeCounts | null>(null)
  const loading = ref(false)
  const error = ref("")
  let requestSeq = 0

  const total = computed(() => teamBadgeTotal(counts.value))

  const refresh = async (): Promise<void> => {
    if (!auth.isLogin || auth.isTeacher) {
      counts.value = { pending_applications: 0, application_updates: 0 }
      error.value = ""
      return
    }
    const seq = ++requestSeq
    loading.value = true
    const result = await getTeamBadgeCounts()
    if (seq !== requestSeq) return
    loading.value = false
    if (result.problem) {
      error.value = problemMessage(result.problem)
      return
    }
    error.value = ""
    counts.value = result.data
  }

  return { counts, total, loading, error, refresh }
}
