/**
 * features/stats 公共出口（pages 只允许 import 本文件）。
 * 纯展示组件留在本域；无域逻辑的热力图/日期/verdict 纯函数已迁 shared/utils。
 */
export { default as HeatmapCard } from "./components/HeatmapCard.vue"
export { default as PlatformRows } from "./components/PlatformRows.vue"
