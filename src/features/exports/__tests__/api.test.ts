/**
 * 导出传输层（Content-Disposition 文件名 / 幂等键格式 / 下载前置状态守卫）。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import {
  createIdempotencyKey,
  downloadExportJobFile,
  exportFilenameFromDisposition,
  fallbackExportFilename,
  type ExportJob,
} from "../api"

const JOB_SUCCEEDED: ExportJob = {
  id: "01930000-0000-7000-8000-00000000e001",
  target_type: "CLASS",
  target_id: "01930000-0000-7000-8000-000000000301",
  format: "CSV",
  package_format: "ZIP",
  status: "SUCCEEDED",
  rows: 128,
  students: 3,
  bytes: 2048,
  error_code: null,
  created_at: "2026-12-08T03:00:00Z",
  finished_at: "2026-12-08T03:00:10Z",
  expires_at: "2026-12-09T03:00:10Z",
  downloadable: true,
}

const JOB_RUNNING: ExportJob = {
  ...JOB_SUCCEEDED,
  status: "RUNNING",
  rows: 0,
  students: 0,
  bytes: 0,
  finished_at: null,
  expires_at: null,
  downloadable: false,
}

describe("导出文件名解析（RFC 6266 / RFC 5987）", () => {
  it("优先使用 filename* 并解码中文（ASCII filename 只是兜底）", () => {
    const header =
      "attachment; filename=\"2023000001-zhangsan.csv\"; filename*=UTF-8''2023000001-%E5%BC%A0%E4%B8%89.csv"
    expect(exportFilenameFromDisposition(header, "export-fallback.csv")).toBe("2023000001-张三.csv")
  })

  it("filename* 损坏时回落到 filename", () => {
    const header = "attachment; filename=\"fallback.csv\"; filename*=UTF-8''%E0%A4%A"
    expect(exportFilenameFromDisposition(header, "export-x.csv")).toBe("fallback.csv")
  })

  it("没有 Content-Disposition 或为空 → 兜底 export-<id>.zip / csv", () => {
    expect(exportFilenameFromDisposition(null, "export-x.zip")).toBe("export-x.zip")
    expect(exportFilenameFromDisposition("", "export-x.zip")).toBe("export-x.zip")
    expect(fallbackExportFilename("abc", "ZIP", "CSV")).toBe("export-abc.zip")
    expect(fallbackExportFilename("abc", "SINGLE_FILE", "CSV")).toBe("export-abc.csv")
    expect(fallbackExportFilename("abc", "SINGLE_FILE", "TXT")).toBe("export-abc.txt")
  })
})

describe("Idempotency-Key", () => {
  it("格式符合契约（8..128 个 A-Za-z0-9._:- 字符）", () => {
    const key = createIdempotencyKey()
    expect(key.startsWith("export-")).toBe(true)
    expect(key).toMatch(/^[A-Za-z0-9._:-]{8,128}$/)
    expect(createIdempotencyKey()).not.toBe(key)
  })
})

describe("下载守卫", () => {
  it("status 不是 SUCCEEDED 时直接跳过，不发行请求", async () => {
    let requests = 0
    server.use(
      http.get("/api/export-jobs/:id/file", () => {
        requests += 1
        return new HttpResponse(new Uint8Array([0x61]), {
          headers: { "content-type": "text/csv; charset=utf-8" },
        })
      }),
    )
    const result = await downloadExportJobFile(JOB_RUNNING)
    expect(result.skipped).toBe(true)
    expect(result.problem).toBeNull()
    expect(result.filename).toBe("export-" + JOB_RUNNING.id + ".zip")
    expect(requests).toBe(0)
  })

  it("SUCCEEDED：从响应头取中文文件名，返回解析结果", async () => {
    server.use(
      http.get(
        "/api/export-jobs/:id/file",
        () =>
          new HttpResponse(new Uint8Array([0x61, 0x62]), {
            headers: {
              "content-type": "text/csv; charset=utf-8",
              "content-disposition":
                "attachment; filename=\"2023000001-zhangsan.csv\"; filename*=UTF-8''2023000001-%E5%BC%A0%E4%B8%89.csv",
            },
          }),
      ),
    )
    const result = await downloadExportJobFile(JOB_SUCCEEDED)
    expect(result.problem).toBeNull()
    expect(result.skipped).toBe(false)
    expect(result.filename).toBe("2023000001-张三.csv")
  })
})
