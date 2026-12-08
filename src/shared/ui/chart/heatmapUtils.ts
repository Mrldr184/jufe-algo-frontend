/**
 * 贡献日历（热力图）纯函数工具：数据索引、日期换算与主题色阶。
 *
 * 说明：
 * - 渲染时先把 props.data 建成 Map，避免每个方块线性 find（BIZ-09）；
 * - 日期一律按本地时间换算，避免 toISOString 的 UTC 偏移；
 * - 色阶统一走主题变量 --heatmap-ac-color（BIZ-17），不再逐级硬编码 rgba。
 */

export interface HeatmapDatum {
  date: string
  count: number
}

/** 热力图数据转为 date -> count 的 Map，渲染时按日期 O(1) 查询。 */
export const buildCountMap = (
  data: readonly HeatmapDatum[] | null | undefined,
): Map<string, number> => {
  const map = new Map<string, number>()
  if (!data) return map
  for (const item of data) {
    if (!item || typeof item.date !== "string" || !item.date) continue
    const count = Number(item.count)
    map.set(item.date, Number.isFinite(count) && count > 0 ? count : 0)
  }
  return map
}

const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))

/** 按"年 + 一年中的第几天"生成本地日期 YYYY-MM-DD（不经过 UTC）。 */
export const dateFromYearDay = (year: number, day: number): string => {
  const date = new Date(year, 0, day)
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`
}

/** 色阶级别：0=无提交；1..5 依次加深（阈值与旧实现完全一致，保证外观不变）。 */
export const heatmapLevel = (count: number): number => {
  const value = Number(count)
  if (!Number.isFinite(value) || value <= 0) return 0
  if (value <= 1) return 1
  if (value <= 2) return 2
  if (value <= 6) return 3
  if (value <= 12) return 4
  return 5
}

/** 各级色阶对应的主题色强度（配合 color-mix 使用，0 级为透明）。 */
export const HEATMAP_LEVEL_PERCENT: readonly number[] = [0, 20, 40, 60, 80, 100]

/**
 * 根据提交次数返回日历方块背景色。
 * 统一使用组件根上声明的主题变量 --heatmap-ac-color：主题层可覆盖该变量整体换色，
 * 默认值保持原有绿色，因此默认四套主题下的外观与改造前一致。
 */
export const resolveHeatmapColor = (count: number): string => {
  const level = heatmapLevel(count)
  if (level === 0) return "transparent"
  const percent = HEATMAP_LEVEL_PERCENT[level] ?? 100
  return `color-mix(in srgb, var(--heatmap-ac-color) ${percent}%, transparent)`
}
