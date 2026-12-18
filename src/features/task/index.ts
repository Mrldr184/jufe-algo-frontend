/**
 * features/task 桶：页面只从这里 import（ESLint 禁止 pages 深挖 feature 内部）。
 * 传输层 api + 领域工具 + composable + components 一并导出。
 */
export * from "./api"
export * from "./constants"
export * from "./datetime"
export * from "./progress"
export * from "./validation"
export * from "./paste"
export * from "./badge"
export * from "./useTasks"
export * from "./useTaskDetail"
export * from "./useTaskTargets"

export { default as TaskTable } from "./components/TaskTable.vue"
export { default as TaskTargetPicker } from "./components/TaskTargetPicker.vue"
export { default as TaskItemEditor } from "./components/TaskItemEditor.vue"
export { default as TaskPasteResolver } from "./components/TaskPasteResolver.vue"
export { default as TaskStatisticsCard } from "./components/TaskStatisticsCard.vue"
export { default as TaskProgressTable } from "./components/TaskProgressTable.vue"
export { default as TaskDeleteDialog } from "./components/TaskDeleteDialog.vue"
export { default as MyTasksCard } from "./components/MyTasksCard.vue"
