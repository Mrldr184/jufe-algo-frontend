/**
 * 同步失败原因的人话口径：机器码转中文、去掉 HTTP 码与轮询/自动重试等机制说明。
 */
import { describe, expect, it } from "vitest"
import { shortUuid } from "../shortUuid"
import { syncFailureReason, syncFailureText } from "../failureText"

describe("同步失败原因（人话）", () => {
  it("插件同步/作业的机器码转成中文", () => {
    expect(syncFailureText("page_limit")).toContain("页数超过上限")
    expect(syncFailureText("record_limit")).toContain("记录数超过上限")
    expect(syncFailureText("expired")).toContain("超时")
    expect(syncFailureText("EXPIRED")).toContain("超时")
    expect(syncFailureText("FETCH_RATE_LIMITED")).toContain("限流")
  })

  it("去掉 HTTP 码，保留可读的失败原因", () => {
    const text = syncFailureText("平台返回 HTTP 502，请稍后重试。")
    expect(text).toBe("请稍后重试。")
    expect(text).not.toContain("HTTP")
    expect(text).not.toContain("502")
  })

  it("去掉「自动重试 / 轮询 / 页面不可见」这类机制说明", () => {
    const text = syncFailureText("平台返回人机验证，已停止自动重试。")
    expect(text).toContain("人机验证")
    expect(text).not.toContain("自动重试")
    expect(syncFailureText("轮询失败")).toBe("同步失败，请稍后重试。")
  })

  it("空值与无有效内容给空串或兜底人话", () => {
    expect(syncFailureText(null)).toBe("")
    expect(syncFailureText("   ")).toBe("")
    expect(syncFailureText("HTTP 500")).toBe("同步失败，请稍后重试。")
  })

  it("契约新增的失败码都有中文原因，不被吞成通用兜底", () => {
    expect(syncFailureText("SOURCE_STALE")).toContain("停更")
    expect(syncFailureText("FETCH_HANDLE_INVALID")).toContain("用户名")
    expect(syncFailureText("FETCH_DATA_UNAVAILABLE")).toContain("可用数据")
    expect(syncFailureText("FETCH_NETWORK")).toContain("网络")
    expect(syncFailureText("FETCH_HANDLE_INVALID")).not.toBe("同步失败，请稍后重试。")
    // 插件同步的另外两个完成原因：中断放弃、授权撤销
    expect(syncFailureText("abandoned")).toContain("重新发起同步")
    expect(syncFailureText("revoked")).toContain("重新授权")
    expect(syncFailureReason("revoked").text).toContain("重新授权")
    expect(syncFailureText("FE_unknown_code")).toContain("未知错误码")
    expect(syncFailureText("FE_unknown_code")).toContain("FE_unknown_code")
  })

  it("作业失败原因同时保留中文与原始机器码：已知码查字典、未知码配 error_message", () => {
    const stale = syncFailureReason("SOURCE_STALE", "上游已停更")
    expect(stale.text).toContain("停更")
    expect(stale.code).toBe("SOURCE_STALE")

    const platform = syncFailureReason("PLATFORM_ERROR", "平台返回人机验证，已停止自动重试。")
    expect(platform.text).toContain("平台返回人机验证")
    expect(platform.text).not.toContain("自动重试")
    expect(platform.text).not.toContain("PLATFORM_ERROR")
    expect(platform.code).toBe("PLATFORM_ERROR")

    const unknownOnly = syncFailureReason("FE_unknown_code")
    expect(unknownOnly.text).toContain("未知错误码")
    expect(unknownOnly.text).toContain("FE_unknown_code")
    expect(unknownOnly.code).toBe("FE_unknown_code")

    const messageOnly = syncFailureReason(null, "平台返回人机验证，已停止自动重试。")
    expect(messageOnly.text).toContain("平台返回人机验证")
    expect(messageOnly.code).toBe("")

    expect(syncFailureReason(null, null)).toEqual({ text: "", code: "" })
  })

  it("短 UUID：只截断合法 UUID，保留前 8 位；业务键与空值原样", () => {
    expect(shortUuid("01930000-0000-7000-8000-000000000001")).toBe("01930000…")
    expect(shortUuid("biz-key-42")).toBe("biz-key-42")
    expect(shortUuid("")).toBe("")
    expect(shortUuid(null)).toBe("")
  })
})
