import { describe, expect, it } from "vitest"
import { checkRosterFile, formatFileSize, ROSTER_MAX_BYTES, ROSTER_ACCEPT } from "../rosterFile"

describe("名单文件前端早校验（W2-18 / 《班级与名单》）", () => {
  it("xlsx/csv 且 ≤5MiB 通过", () => {
    expect(checkRosterFile({ name: "a.xlsx", size: 1024 }).ok).toBe(true)
    expect(checkRosterFile({ name: "a.CSV", size: 1024 }).ok).toBe(true)
    expect(checkRosterFile({ name: "a.xlsx", size: ROSTER_MAX_BYTES }).ok).toBe(true)
    expect(ROSTER_ACCEPT).toBe(".xlsx,.csv")
  })

  it("超 5MiB / 扩展名不符 / 空文件 / 未选择都拒绝", () => {
    expect(checkRosterFile({ name: "a.xlsx", size: ROSTER_MAX_BYTES + 1 }).error).toBe(
      "文件超过 5 MiB 上限，请拆分后上传",
    )
    expect(checkRosterFile({ name: "a.xls", size: 1024 }).error).toBe("只支持 .xlsx 或 .csv 文件")
    expect(checkRosterFile({ name: "a.pdf", size: 1024 }).ok).toBe(false)
    expect(checkRosterFile({ name: "a.xlsx", size: 0 }).error).toBe("文件为空，请重新导出后上传")
    expect(checkRosterFile(null).error).toBe("请选择名单文件")
  })

  it("文件大小展示", () => {
    expect(formatFileSize(512)).toBe("512 B")
    expect(formatFileSize(2048)).toBe("2.0 KiB")
    expect(formatFileSize(3 * 1024 * 1024)).toBe("3.00 MiB")
    expect(formatFileSize(0)).toBe("—")
  })
})
