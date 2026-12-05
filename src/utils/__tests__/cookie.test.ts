import { describe, expect, it } from "vitest"

import {
  evaluateCookieAvailability,
  isLocalHostname,
  safeRedirectPath,
  shouldRedirectToSecurePage,
} from "../cookie"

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

describe("isLocalHostname", () => {
  it("识别 localhost / 127.0.0.1 / IPv6 回环", () => {
    expect(isLocalHostname("localhost")).toBe(true)
    expect(isLocalHostname("LOCALHOST")).toBe(true)
    expect(isLocalHostname("127.0.0.1")).toBe(true)
    expect(isLocalHostname("[::1]")).toBe(true)
    expect(isLocalHostname("::1")).toBe(true)
  })

  it("公网主机不算本地", () => {
    expect(isLocalHostname("47.98.117.254")).toBe(false)
    expect(isLocalHostname("example.com")).toBe(false)
    expect(isLocalHostname("127.0.0.2")).toBe(false)
    expect(isLocalHostname("")).toBe(false)
  })
})

describe("shouldRedirectToSecurePage", () => {
  it("开发模式一律不跳（本地 npm run dev 不会被跳到没有证书的 https）", () => {
    expect(
      shouldRedirectToSecurePage({ protocol: "http:", hostname: "127.0.0.1", dev: true }),
    ).toBe(false)
    expect(
      shouldRedirectToSecurePage({ protocol: "http:", hostname: "example.com", dev: true }),
    ).toBe(false)
  })

  it("本地主机（localhost / 127.0.0.1 / ::1）不跳", () => {
    for (const hostname of ["localhost", "127.0.0.1", "[::1]"]) {
      expect(shouldRedirectToSecurePage({ protocol: "http:", hostname, dev: false })).toBe(false)
    }
  })

  it("线上已是 HTTPS 不跳", () => {
    expect(
      shouldRedirectToSecurePage({ protocol: "https:", hostname: "47.98.117.254", dev: false }),
    ).toBe(false)
  })

  it("非本地 HTTP 页面仍整页跳 HTTPS（线上行为不变）", () => {
    expect(
      shouldRedirectToSecurePage({ protocol: "http:", hostname: "47.98.117.254", dev: false }),
    ).toBe(true)
    expect(
      shouldRedirectToSecurePage({ protocol: "http:", hostname: "example.com", dev: false }),
    ).toBe(true)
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
