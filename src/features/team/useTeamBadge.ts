/**
 * 团队红点状态（壳层侧栏与团队页共用）。
 *
 * - 教师恒 0（契约：教师无红点），不请求接口；
 * - 拉取失败不弹 Toast（红点是增强信息），保留上一次成功值；
 * - 页面写操作成功后 emitTeamBadgeUpdated()，壳层监听后调用 refresh()。
 */
import { computed } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { useRequest } from "@/shared/composables/useRequest"
import { getTeamBadgeCounts, type TeamBadgeCounts } from "./api"
import { teamBadgeTotal } from "./format"

export const useTeamBadge = () => {
  const auth = useAuthStore()
  const {
    data: counts,
    loading,
    errorText: error,
    run,
    fail,
  } = useRequest<TeamBadgeCounts>({
    clearOnError: false,
  })

  const total = computed(() => teamBadgeTotal(counts.value))

  const refresh = async (): Promise<void> => {
    if (!auth.isLogin || auth.isTeacher) {
      fail("")
      counts.value = { pending_applications: 0, application_updates: 0 }
      return
    }
    await run(() => getTeamBadgeCounts())
  }

  return { counts, total, loading, error, refresh }
}
