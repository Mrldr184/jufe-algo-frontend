/**
 * Toast 列表 key / 定时器标识解析（BIZ-13 跨作用域收口）。
 *
 * show-toast 事件由 src/utils/toast.ts 派发，detail 里已带单调自增 id（同毫秒不冲突）。
 * 这里优先消费该 id；老调用方/外部事件没有 id 时回退到时间戳，保证 key 仍可用、不抛错。
 */
export const resolveToastId = (id: unknown, now: number = Date.now()): number => {
  const parsed = Number(id)
  if (Number.isFinite(parsed) && parsed > 0) return parsed
  return now
}
