/**
 * 资料页团队归属状态：GET /api/users/{id}/team。
 * 无队（team:null）是正常空态；404/500 都进 errorText，由卡片重试。
 */
import { computed } from "vue"
import { useRequest } from "@/shared/composables/useRequest"
import { getUserTeam, type UserTeamResponse } from "./api"

export const useUserTeam = () => {
  // 首帧就是加载态：避免请求返回前把「还没有数据」误显示为「暂无团队」
  const { data, loading, errorText, run, fail } = useRequest<UserTeamResponse>({
    initialLoading: true,
  })
  const team = computed(() => data.value?.team ?? null)

  const load = async (userId: string | null | undefined): Promise<void> => {
    if (!userId) {
      fail("")
      return
    }
    await run(() => getUserTeam(userId))
  }

  return { team, loading, errorText, load }
}
