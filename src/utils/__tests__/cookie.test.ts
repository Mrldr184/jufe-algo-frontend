import { describe, expect, it } from "vitest"

import { evaluateCookieAvailability, safeRedirectPath } from "../cookie"

describe("evaluateCookieAvailability", () => {
  it("正常 HTTPS 页面且 Cookie 可写时通过", () => {
    expect(
      evaluateCookieAvailability({
        protocol: "https:",
        cookieEnabled: true,
        testCookieWritable: true,
      }),
    ).toEqual({ ok: true, reason: "ok" })
  })

  it("HTTP 页面直接判定为 insecure", () => {
    expect(
      evaluateCookieAvailability({
        protocol: "http:",
        cookieEnabled: true,
        testCookieWritable: true,
      }),
    ).toEqual({ ok: false, reason: "insecure" })
  })

  it("浏览器禁用 Cookie 时判定为 disabled", () => {
    expect(
      evaluateCookieAvailability({
        protocol: "https:",
        cookieEnabled: false,
        testCookieWritable: true,
      }),
    ).toEqual({ ok: false, reason: "disabled" })
  })

  it("测试 Cookie 读不回来时判定为 blocked", () => {
    expect(
      evaluateCookieAvailability({
        protocol: "https:",
        cookieEnabled: true,
        testCookieWritable: false,
      }),
    ).toEqual({ ok: false, reason: "blocked" })
  })
})

describe("safeRedirectPath", () => {
  it("站内路径原样返回", () => {
    expect(safeRedirectPath("/contest?page=2")).toBe("/contest?page=2")
  })

  it("空值回退首页", () => {
    expect(safeRedirectPath(undefined)).toBe("/")
    expect(safeRedirectPath("   ")).toBe("/")
  })

  it("拒绝开放重定向", () => {
    expect(safeRedirectPath("//evil.example.com")).toBe("/")
    expect(safeRedirectPath("https://evil.example.com")).toBe("/")
    expect(safeRedirectPath("\\\\evil.example.com")).toBe("/")
  })
})
