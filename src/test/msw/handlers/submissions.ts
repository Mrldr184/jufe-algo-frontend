// 提交记录 response fixture 与 builder。
import type { Submission, SubmissionAvailability, SubmissionsPage } from "@/features/stats"
import { pageLinks, type PageOptions } from "../builders"

/** 提交记录基准 fixture */
export const SUBMISSION_ROW: Submission = {
  id: "01930000-0000-7000-8000-000000001401",
  user_id: "01930000-0000-7000-8000-000000000001",
  platform: "CODEFORCES",
  problem_key: "1900A",
  problem_name: "测试题 A",
  external_submit_id: "10001",
  verdict: "AC",
  language: "C++17",
  submitted_at: "2026-12-08T02:00:00Z",
  created_at: "2026-12-08T02:00:01Z",
}

export const submissionRow = (overrides: Partial<Submission> = {}): Submission => ({
  ...SUBMISSION_ROW,
  ...overrides,
})

/** 首页最近提交条目：按序号生成题号/提交时间（不含可选字段 external_submit_id/created_at） */
export const recentSubmission = (
  index: number,
  verdict: Submission["verdict"],
  overrides: Partial<Submission> = {},
): Submission => ({
  id: "01930000-0000-7000-8000-000000001" + String(100 + index),
  user_id: "01930000-0000-7000-8000-000000000101",
  platform: "CODEFORCES",
  problem_key: "190" + String(index) + "A",
  problem_name: "测试题 " + String(index),
  verdict,
  language: "GNU C++17",
  submitted_at: "2026-12-08T0" + String(index) + ":00:00Z",
  ...overrides,
})

export interface SubmissionsPageOptions extends PageOptions {
  /** 路径覆盖（默认 /api/submissions；首页最近提交用 /api/submissions?limit=5） */
  path?: string
  availability?: SubmissionAvailability
}

/** 提交记录页：items + availability + 游标链接 */
export const submissionsPage = (
  items: Submission[],
  options: SubmissionsPageOptions = {},
): SubmissionsPage => {
  const path = options.path ?? "/api/submissions"
  return {
    items,
    availability: options.availability ?? {
      history_available: true,
      excluded_platforms: [],
      reason: null,
    },
    ...pageLinks(path, options),
  }
}
