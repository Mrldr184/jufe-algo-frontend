/**
 * 力扣汇总条的数据编排：拉 /statistics/platforms，投影成展示模型。
 *
 * 汇总条是提交列表的补充信息：请求失败或没有展示条件时整条不出现，
 * 不阻断列表、也不把失败写成 0（契约里 null 与 0 是两件事）。
 */
import { ref } from "vue"
import { fetchUserPlatformStats } from "./api"
import { leetcodeSummaryOf, type LeetCodeSummary } from "./leetcodeSummary"

export const useLeetCodeSummary = (userId: () => string | null) => {
  const summary = ref<LeetCodeSummary | null>(null)

  const load = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      summary.value = null
      return
    }
    const result = await fetchUserPlatformStats(id)
    summary.value = result.problem ? null : leetcodeSummaryOf(result.data)
  }

  return { summary, load }
}
