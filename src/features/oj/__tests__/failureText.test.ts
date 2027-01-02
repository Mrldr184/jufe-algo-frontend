/**
 * 同步失败原因的人话口径：机器码转中文、去掉 HTTP 码与轮询/自动重试等机制说明。
 */
import { describe, expect, it } from "vitest"
import { shortUuid } from "../shortUuid"
import { syncFailureReason, syncFailureText } from "../failureText"

describe("同步失败原因（人话）", () => {
  it("插件同步/作业的机器码转成中文", () => {
    const dataLimit = "同步数据量超过单次上限，已保留已上传的数据；请稍后重试或联系管理员。"
    const expected: Array<[string, string]> = [
      ["page_limit", dataLimit],
      ["record_limit", dataLimit],
      [
        "restart_exceeded",
        "页面变化过于频繁，本轮同步已停止；请稍后重试，或在插件面板点「同步」重试。",
      ],
      ["expired", "上次同步未完成（离开页面或会话超时），不影响授权。"],
      ["EXPIRED", "上次同步未完成（离开页面或会话超时），不影响授权。"],
      ["abandoned", "上次同步未完成（离开页面或会话超时），不影响授权。"],
      ["revoked", "授权已撤销，同步已停止；已同步的数据仍保留。"],
      ["FETCH_RATE_LIMITED", "平台限流，请稍后重试。"],
    ]
    for (const [code, text] of expected) expect(syncFailureText(code)).toBe(text)
  })

  it("去掉 HTTP 码，保留可读的失败原因", () => {
    const text = syncFailureText("平台返回 HTTP 502，请稍后重试。")
    expect(text).toBe("请稍后重试。")
    expect(text).not.toContain("HTTP")
    expect(text).not.toContain("502")
  })

  it("去掉「自动重试 / 轮询 / 页面不可见」这类机制说明", () => {
    expect(syncFailureText("平台返回人机验证，已停止自动重试。")).toBe("平台返回人机验证。")
    expect(syncFailureText("轮询失败")).toBe("同步失败，请稍后重试。")
  })

  it("空值与无有效内容给空串或兜底人话", () => {
    expect(syncFailureText(null)).toBe("")
    expect(syncFailureText("   ")).toBe("")
    expect(syncFailureText("HTTP 500")).toBe("同步失败，请稍后重试。")
  })

  it("契约新增的失败码都有中文原因，不被吞成通用兜底", () => {
    const expected: Array<[string, string]> = [
      ["SOURCE_STALE", "上游数据源已停更，该平台暂停同步。"],
      ["FETCH_HANDLE_INVALID", "绑定的用户名格式无效，请换绑正确的用户名。"],
      ["FETCH_DATA_UNAVAILABLE", "平台暂时没有返回可用数据，请稍后重试。"],
      ["FETCH_NETWORK", "网络连接失败，请稍后重试。"],
      ["abandoned", "上次同步未完成（离开页面或会话超时），不影响授权。"],
      ["revoked", "授权已撤销，同步已停止；已同步的数据仍保留。"],
      ["FE_unknown_code", "同步失败（未知错误码 FE_unknown_code），请稍后重试。"],
    ]
    for (const [code, text] of expected) expect(syncFailureText(code)).toBe(text)
    expect(syncFailureReason("revoked").text).toBe("授权已撤销，同步已停止；已同步的数据仍保留。")
  })

  it("作业失败原因同时保留中文与原始机器码：已知码查字典、未知码配 error_message", () => {
    const stale = syncFailureReason("SOURCE_STALE", "上游已停更")
    expect(stale).toEqual({ text: "上游数据源已停更，该平台暂停同步。", code: "SOURCE_STALE" })

    const platform = syncFailureReason("PLATFORM_ERROR", "平台返回人机验证，已停止自动重试。")
    expect(platform).toEqual({ text: "平台返回人机验证。", code: "PLATFORM_ERROR" })
    expect(platform.text).not.toContain("PLATFORM_ERROR")

    const unknownOnly = syncFailureReason("FE_unknown_code")
    expect(unknownOnly).toEqual({
      text: "同步失败（未知错误码 FE_unknown_code），请稍后重试。",
      code: "FE_unknown_code",
    })

    const messageOnly = syncFailureReason(null, "平台返回人机验证，已停止自动重试。")
    expect(messageOnly).toEqual({ text: "平台返回人机验证。", code: "" })

    expect(syncFailureReason(null, null)).toEqual({ text: "", code: "" })
  })

  it("短 UUID：只截断合法 UUID，保留前 8 位；业务键与空值原样", () => {
    expect(shortUuid("01930000-0000-7000-8000-000000000001")).toBe("01930000…")
    expect(shortUuid("biz-key-42")).toBe("biz-key-42")
    expect(shortUuid("")).toBe("")
    expect(shortUuid(null)).toBe("")
  })
})
