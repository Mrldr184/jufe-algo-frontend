/**
 * 比赛列表 + 站内榜状态（W3e-05）：keyset 游标翻页 + 五态。
 */
import { ref } from "vue"
import { fetchContestMatrix, fetchContests, type ContestMatrix, type ContestsQuery } from "./api"
import { problemMessage } from "@/shared/api/problem"
import { useCursorList } from "@/shared/composables/useCursorList"

export const useContests = (initial: Partial<ContestsQuery> = {}) => {
  const query = ref<ContestsQuery>({ limit: 20, ...initial })
  const list = useCursorList({
    fetchPage: (cursor) => fetchContests({ ...query.value, ...(cursor ? { cursor } : {}) }),
  })

  const applyQuery = async (next: Partial<ContestsQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    await list.reload()
  }

  /** 站内榜（官方名次可能不可得：official_rank 为 null） */
  const loadMatrix = async (
    id: string,
  ): Promise<{ matrix: ContestMatrix | null; error: string }> => {
    const result = await fetchContestMatrix(id)
    if (result.problem) return { matrix: null, error: problemMessage(result.problem) }
    return { matrix: result.data, error: "" }
  }

  return { query, ...list, applyQuery, loadMatrix }
}
