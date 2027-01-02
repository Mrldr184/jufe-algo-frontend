// =============================================================================
// packages/userscript/src/ojpages/atcoder/submit-id.ts — 无数字提交号时的稳定回退 id
//
// 职责：FNV-1a 32 位哈希与 contest+task+时间+页内同元组序号生成稳定提交号。
// 不负责：页面抓取/解析、记录上报。
// 依赖：无（纯函数）。
// 约束：同一页重放得到同一 id；结果 ≤64 字符；超过长度时截断加短哈希，保证幂等。
// =============================================================================
// 无数字提交号时的稳定回退 id。

export function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, "0")
}

/** 行内没有数字提交号时的稳定 id：contest+task+提交时间+页内同元组序号；超长用短哈希。 */
export function atCoderFallbackSubmitId(
  contest: string,
  taskId: string,
  submittedAt: string,
  occurrence: number,
): string {
  const base = contest + ":" + taskId + ":" + submittedAt + ":" + String(occurrence)
  const readable =
    "atc:" +
    contest +
    ":" +
    taskId +
    ":" +
    String(Math.floor(Date.parse(submittedAt) / 1000)) +
    ":" +
    String(occurrence)
  if (readable.length <= 64) return readable
  return "atc:" + fnv1a32Hex(base + "#0") + ":" + fnv1a32Hex(base + "#1") + ":" + String(occurrence)
}
