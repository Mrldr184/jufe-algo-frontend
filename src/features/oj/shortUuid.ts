/** UUID 缩略：前 8 位 + 省略号；非 UUID（含空）原样返回 */
export const shortUuid = (value?: string | null): string => {
  const text = typeof value === "string" ? value.trim() : ""
  if (!text) return ""
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)
    ? `${text.slice(0, 8)}…`
    : text
}
