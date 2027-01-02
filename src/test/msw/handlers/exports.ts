// 导出作业 response fixture 与 builder。
import type { ExportJob, ExportJobsPage } from "@/features/exports"
import { pageOf, type PageOptions } from "../builders"

/** 导出作业基准 fixture：USER 本人 CSV 单文件，排队中 */
export const EXPORT_JOB: ExportJob = {
  id: "01930000-0000-7000-8000-0000000e0009",
  target_type: "USER",
  target_id: null,
  format: "CSV",
  package_format: "SINGLE_FILE",
  status: "QUEUED",
  rows: 0,
  students: 0,
  bytes: 0,
  error_code: null,
  created_at: "2026-12-08T03:00:00Z",
  finished_at: null,
  // 契约保留的 deprecated 只读兼容字段（required nullable）；业务与断言不读取。
  expires_at: null,
  downloadable: false,
}

export const exportJob = (overrides: Partial<ExportJob> = {}): ExportJob => ({
  ...EXPORT_JOB,
  ...overrides,
})

/** 我的导出列表页（默认路径 /api/export-jobs?limit=20） */
export const exportJobsPage = (
  items: ExportJob[] = [EXPORT_JOB],
  options: PageOptions = {},
): ExportJobsPage => pageOf(items, "/api/export-jobs?limit=20", options)
