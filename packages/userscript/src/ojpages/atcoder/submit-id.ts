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
