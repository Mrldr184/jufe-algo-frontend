/**
 * F02 任务文本里的路径入口（src/api/client.ts）。
 *
 * 真实实现在 src/shared/api/client.ts（ADR-013 四层：shared/api 是传输层唯一出口），
 * 这里只做再导出，避免两处实现漂移；新代码请直接从 @/shared/api/client 引入。
 */
export * from "@/shared/api/client"
