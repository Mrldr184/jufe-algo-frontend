import { beforeEach, describe, expect, it, vi } from "vitest"
import { apiCall, normalizeApiError } from "../api"

const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = String(value)
    },
    removeItem: (key: string) => {
      delete store[key]
    },
    clear: () => {
      store = {}
    },
  }
})()

vi.stubGlobal("localStorage", localStorageMock)

describe("normalizeApiError", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("uses non-empty plain string response bodies first", () => {
    expect(normalizeApiError({ response: { data: "  邀请码无效  " } }, "操作失败")).toBe(
      "邀请码无效",
    )
  })

  it("prefers backend error fields before generic axios messages", () => {
    const error = {
      message: "Request failed with status code 403",
      response: {
        data: {
          message: "",
          error: "不能修改管理员账号",
          reason: "权限不足",
          code: "FORBIDDEN",
        },
      },
    }

    expect(normalizeApiError(error, "修改失败")).toBe("不能修改管理员账号")
  })

  it("falls back through reason and code fields", () => {
    expect(normalizeApiError({ response: { data: { reason: "团队不存在" } } }, "获取失败")).toBe(
      "团队不存在",
    )
    expect(
      normalizeApiError({ response: { data: { code: "TEAM_INVITE_EXPIRED" } } }, "处理失败"),
    ).toBe("TEAM_INVITE_EXPIRED")
  })

  it("maps common HTTP statuses to readable messages", () => {
    expect(normalizeApiError({ response: { status: 401 } }, "请求失败")).toBe(
      "登录状态已失效，请重新登录",
    )
    expect(normalizeApiError({ response: { status: 403 } }, "请求失败")).toBe(
      "权限不足，无法完成操作",
    )
    expect(normalizeApiError({ response: { status: 404 } }, "请求失败")).toBe("请求资源不存在")
    expect(normalizeApiError({ response: { status: 500 } }, "请求失败")).toBe(
      "服务器开小差了，请稍后再试",
    )
  })

  it("uses fallback when no useful error details exist", () => {
    expect(normalizeApiError({}, "保存失败")).toBe("保存失败")
  })
})

describe("apiCall 业务码判定（FE-02）", () => {
  const okResponse = (data: unknown) => ({ status: 200, data })

  it("code: 0 视为业务成功", async () => {
    const response = await apiCall<{ value: number }>(
      async () => okResponse({ code: 0, data: { value: 7 } }),
      (res) => ({ data: res.data.data }),
      "获取失败",
      { value: 0 },
    )
    expect(response.success).toBe(true)
    expect(response.data.value).toBe(7)
  })

  it("HTTP 2xx 但 code 非 0 时判失败并透传后端 message", async () => {
    const response = await apiCall(
      async () => okResponse({ code: 403, message: "不能修改管理员账号" }),
      () => ({ message: "调用方兜底文案" }),
      "更新失败",
      null,
    )
    expect(response.success).toBe(false)
    expect(response.message).toBe("不能修改管理员账号")
  })

  it("success: false 时判失败并透传后端 message", async () => {
    const response = await apiCall(
      async () => okResponse({ success: false, message: "邀请码无效" }),
      () => ({ message: "注册失败" }),
      "注册失败",
      null,
    )
    expect(response.success).toBe(false)
    expect(response.message).toBe("邀请码无效")
  })

  it('字符串 "0" 与空串 code 视为成功（历史接口兼容）', async () => {
    const stringZero = await apiCall(
      async () => okResponse({ code: "0", data: { ok: true } }),
      (res) => ({ data: res.data }),
      "失败",
      null,
    )
    expect(stringZero.success).toBe(true)

    const emptyCode = await apiCall(
      async () => okResponse({ code: "", data: { ok: true } }),
      (res) => ({ data: res.data }),
      "失败",
      null,
    )
    expect(emptyCode.success).toBe(true)
  })

  it("业务失败时回调解析异常不会覆盖后端 message", async () => {
    const response = await apiCall(
      async () => okResponse({ code: 1, msg: "稍等，AI 总结生成中" }),
      () => {
        throw new Error("JSON.parse failed")
      },
      "获取失败",
      null,
    )
    expect(response.success).toBe(false)
    expect(response.message).toBe("稍等，AI 总结生成中")
  })

  it("无 code 的普通成功响应保持成功，并保留回调 message", async () => {
    const response = await apiCall(
      async () => okResponse({ userId: 1, name: "alice" }),
      (res) => ({ data: res.data, message: "获取用户信息成功" }),
      "获取失败",
      null,
    )
    expect(response.success).toBe(true)
    expect(response.message).toBe("获取用户信息成功")
  })

  it("HTTP 异常沿用 normalizeApiError 的友好提示", async () => {
    const response = await apiCall(
      async () => {
        throw { response: { status: 403 } }
      },
      () => ({ message: "" }),
      "请求失败",
      null,
    )
    expect(response.success).toBe(false)
    expect(response.message).toBe("权限不足，无法完成操作")
  })
})
