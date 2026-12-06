import { describe, expect, it } from "vitest"
import {
  buildExportParams,
  EXPORT_PLATFORMS,
  exportTimeRangeSeconds,
  fallbackFilename,
  formatBytes,
  formatExportStatus,
  normalizeExportPlatforms,
  toEpochSeconds,
  validateExportQuery,
  type ExportQuery,
} from "../exportQuery"

const NOW = Date.UTC(2026, 5, 1, 0, 0) / 1000 // 2026-06-01 08:00 北京时间

const baseQuery = (): ExportQuery => ({
  scope: "self",
  platforms: [...EXPORT_PLATFORMS],
  format: "csv",
})

describe("导出参数构造（03 §6.2 / §9.5）", () => {
  it("默认全部历史 + 全平台：只传 scope/format，不传 from/to/platforms/onlyAc", () => {
    const params = buildExportParams(baseQuery())
    expect(params).toEqual({ scope: "self", format: "csv" })
  })

  it("user 范围带 userId；class/team 范围不传 userId", () => {
    const userParams = buildExportParams({ ...baseQuery(), scope: "user", userId: 42 })
    expect(userParams.scope).toBe("user")
    expect(userParams.userId).toBe(42)
    const classParams = buildExportParams({
      ...baseQuery(),
      scope: "class",
      targetId: 7,
      userId: 42,
    })
    expect(classParams.userId).toBeUndefined()
    expect(classParams.targetId).toBeUndefined()
  })

  it("时间窗与仅 AC：from/to 原样传 unix 秒，onlyAc 传 'true'", () => {
    const params = buildExportParams({
      ...baseQuery(),
      from: 1700000000,
      to: 1760000000,
      onlyAc: true,
    })
    expect(params.from).toBe(1700000000)
    expect(params.to).toBe(1760000000)
    expect(params.onlyAc).toBe("true")
  })

  it("平台多选：部分选中传 CSV 且按固定顺序去重；非法值被剔除", () => {
    const params = buildExportParams({
      ...baseQuery(),
      platforms: ["LuoGu", "AtCoder", "LuoGu", "NotAPlatform", " QOJ "],
    })
    expect(params.platforms).toBe("AtCoder,LuoGu,QOJ")
  })

  it("格式只认 csv/txt，其余回落 csv", () => {
    expect(buildExportParams({ ...baseQuery(), format: "txt" }).format).toBe("txt")
    expect(buildExportParams({ ...baseQuery(), format: "xlsx" as unknown as "csv" }).format).toBe(
      "csv",
    )
  })
})

describe("导出参数校验（03 §9.3）", () => {
  it("默认查询通过校验", () => {
    expect(validateExportQuery(baseQuery(), NOW)).toEqual({ ok: true, message: "" })
  })

  it("范围与目标：user 缺 userId、class/team 缺 targetId、未知 scope 都拒绝", () => {
    expect(validateExportQuery({ ...baseQuery(), scope: "user" }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), scope: "class" }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), scope: "team" }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), scope: "all" as unknown as "self" }, NOW).ok).toBe(
      false,
    )
    expect(validateExportQuery({ ...baseQuery(), scope: "user", userId: 3 }, NOW).ok).toBe(true)
  })

  it("平台：空选拒绝；非法平台拒绝", () => {
    expect(validateExportQuery({ ...baseQuery(), platforms: [] }, NOW).ok).toBe(false)
    const invalid = validateExportQuery({ ...baseQuery(), platforms: ["LuoGu", "BZOJ"] }, NOW)
    expect(invalid.ok).toBe(false)
    expect(invalid.message).toContain("BZOJ")
  })

  it("时间窗：from>=to、to 超过 now+60s、from 在未来、负数都拒绝", () => {
    expect(validateExportQuery({ ...baseQuery(), from: 100, to: 100 }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), from: 200, to: 100 }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), to: NOW + 120 }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), from: NOW + 120 }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), from: -1 }, NOW).ok).toBe(false)
    expect(validateExportQuery({ ...baseQuery(), from: 100, to: 200 }, NOW).ok).toBe(true)
  })

  it("格式非法拒绝", () => {
    expect(validateExportQuery({ ...baseQuery(), format: "zip" as unknown as "csv" }, NOW).ok).toBe(
      false,
    )
  })
})

describe("时间快捷范围", () => {
  it("全部历史 = 0/0；30/90/365 天只给 from（to=0 由后端补 now）", () => {
    expect(exportTimeRangeSeconds("all", NOW)).toEqual({ from: 0, to: 0 })
    expect(exportTimeRangeSeconds("custom", NOW)).toEqual({ from: 0, to: 0 })
    expect(exportTimeRangeSeconds("30d", NOW)).toEqual({ from: NOW - 30 * 86400, to: 0 })
    expect(exportTimeRangeSeconds("90d", NOW)).toEqual({ from: NOW - 90 * 86400, to: 0 })
    expect(exportTimeRangeSeconds("1y", NOW)).toEqual({ from: NOW - 365 * 86400, to: 0 })
  })
})

describe("文件名兜底（03 §3.1 / §3.2）", () => {
  it("单人导出按北京时间出 CSV/TXT；班级/队伍出 ZIP", () => {
    const day = new Date(Date.UTC(2026, 0, 2, 16, 30)) // 北京时间 2026-01-03 00:30
    expect(fallbackFilename("self", "csv", day)).toBe("做题记录-20260103.csv")
    expect(fallbackFilename("user", "txt", day)).toBe("做题记录-20260103.txt")
    expect(fallbackFilename("class", "csv", day)).toBe("历史做题记录-20260103.zip")
    expect(fallbackFilename("team", "txt", day)).toBe("历史做题记录-20260103.zip")
  })
})

describe("状态文案（03 §9.4）", () => {
  it("排队中/生成中/已完成/失败 + 过期优先", () => {
    expect(formatExportStatus("queued")).toEqual({ label: "排队中", tone: "wait" })
    expect(formatExportStatus("running")).toEqual({ label: "生成中", tone: "wait" })
    expect(formatExportStatus("success")).toEqual({ label: "已完成", tone: "ok" })
    expect(formatExportStatus("failed")).toEqual({ label: "失败", tone: "bad" })
    expect(formatExportStatus("success", true)).toEqual({ label: "已过期", tone: "none" })
    expect(formatExportStatus("unknown-status")).toEqual({ label: "未知", tone: "none" })
  })
})

describe("字节格式化", () => {
  it("0 / 非法值给「—」，其余按 B/KB/MB/GB 进位", () => {
    expect(formatBytes(0)).toBe("—")
    expect(formatBytes(-1)).toBe("—")
    expect(formatBytes("abc")).toBe("—")
    expect(formatBytes(512)).toBe("512 B")
    expect(formatBytes(1024)).toBe("1 KB")
    expect(formatBytes(1536)).toBe("1.5 KB")
    expect(formatBytes(1048576)).toBe("1 MB")
    expect(formatBytes(2.5 * 1024 * 1024 * 1024)).toBe("2.5 GB")
  })
})

describe("平台归一与时间字段兼容", () => {
  it("平台去重排序并剔除非法值", () => {
    expect(normalizeExportPlatforms(["QOJ", "AtCoder", "QOJ", "", "x"])).toEqual(["AtCoder", "QOJ"])
    expect(normalizeExportPlatforms(undefined)).toEqual([])
  })

  it("时间字段兼容 unix 秒 / 数字字符串 / RFC3339；非法值返回 0", () => {
    expect(toEpochSeconds(1700000000)).toBe(1700000000)
    expect(toEpochSeconds("1700000000")).toBe(1700000000)
    expect(toEpochSeconds("2026-01-02T00:30:00Z")).toBe(Date.UTC(2026, 0, 2, 0, 30) / 1000)
    expect(toEpochSeconds("")).toBe(0)
    expect(toEpochSeconds("bad")).toBe(0)
    expect(toEpochSeconds(null)).toBe(0)
  })
})
