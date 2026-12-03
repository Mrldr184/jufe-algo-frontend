/**
 * 同步时间格式化（BUG-03）。
 *
 * 后端 protobuf/JSON 编码会把 int64 时间戳序列化成字符串（例如未同步平台返回 "0"），
 * 前端不能直接用 `if (!timestamp)` 判断：字符串 "0" 在 JS 里是真值，
 * 会被 `new Date(0 * 1000)` 格式化成 1970-01-01 08:00。
 * 这里统一先转 Number，非正数/非法值一律回退到 fallback（默认「未同步」）。
 */

/** 秒级时间戳（number 或 protojson 的字符串）→ MM/DD HH:mm；未同步返回 fallback */
export const formatSyncTimestamp = (timestamp: unknown, fallback = "未同步"): string => {
  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback
  return new Date(seconds * 1000).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}
