/**
 * 同步 / 授权状态文案的唯一来源：授权是否可用只读服务端 effective_status，不按浏览器时钟推导。
 */
import { describe, expect, it } from "vitest"
import {
  authStatusText,
  authStatusTone,
  authorizationStatusKey,
  isSyncing,
  syncModeText,
  syncStatusText,
  syncStatusTone,
} from "../statusText"

describe("同步状态与渠道文案", () => {
  it("同步状态沿用五态口径；未知值原样返回，空值给「未知」", () => {
    expect(syncStatusText("IDLE")).toBe("空闲")
    expect(syncStatusText("QUEUED")).toBe("排队中")
    expect(syncStatusText("RUNNING")).toBe("同步中")
    expect(syncStatusText("SUCCEEDED")).toBe("同步成功")
    expect(syncStatusText("FAILED")).toBe("同步失败")
    expect(syncStatusText("WEIRD")).toBe("WEIRD")
    expect(syncStatusText(null)).toBe("未知")
  })

  it("同步状态色调：成功 ok / 排队与进行中 wait / 失败 bad / 其它 none", () => {
    expect(syncStatusTone("SUCCEEDED")).toBe("ok")
    expect(syncStatusTone("QUEUED")).toBe("wait")
    expect(syncStatusTone("RUNNING")).toBe("wait")
    expect(syncStatusTone("FAILED")).toBe("bad")
    expect(syncStatusTone("IDLE")).toBe("none")
    expect(syncStatusTone(undefined)).toBe("none")
    expect(isSyncing("QUEUED")).toBe(true)
    expect(isSyncing("RUNNING")).toBe(true)
    expect(isSyncing("IDLE")).toBe(false)
    expect(isSyncing("SUCCEEDED")).toBe(false)
    expect(isSyncing("FAILED")).toBe(false)
    expect(isSyncing(null)).toBe(false)
  })

  it("渠道文案：服务端抓取 / 插件同步", () => {
    expect(syncModeText("SERVER")).toBe("服务端抓取")
    expect(syncModeText("PLUGIN")).toBe("插件同步")
    expect(syncModeText("OTHER")).toBe("OTHER")
    expect(syncModeText(null)).toBe("未知")
  })
})

describe("插件授权状态（effective_status）", () => {
  it("生效 / 待领取 / 已过期 / 已撤销都有明确文案", () => {
    expect(authStatusText("ACTIVE")).toBe("已生效")
    expect(authStatusText("PENDING")).toBe("待领取")
    expect(authStatusText("EXPIRED")).toBe("已过期")
    expect(authStatusText("REVOKED")).toBe("已撤销")
    expect(authStatusText("")).toBe("未知")
    expect(authStatusText("OTHER")).toBe("OTHER")
  })

  it("过期与撤销都是失败色，待领取是等待色，生效是成功色", () => {
    expect(authStatusTone("ACTIVE")).toBe("ok")
    expect(authStatusTone("PENDING")).toBe("wait")
    expect(authStatusTone("EXPIRED")).toBe("bad")
    expect(authStatusTone("REVOKED")).toBe("bad")
    expect(authStatusTone("")).toBe("none")
  })

  it("authorizationStatusKey 优先服务端 effective_status：原始 status=ACTIVE 但已过期不能显示为已生效", () => {
    expect(authorizationStatusKey({ effective_status: "EXPIRED", status: "ACTIVE" })).toBe(
      "EXPIRED",
    )
    expect(authorizationStatusKey({ effective_status: "REVOKED", status: "ACTIVE" })).toBe(
      "REVOKED",
    )
    expect(authorizationStatusKey({ effective_status: "ACTIVE", status: "ACTIVE" })).toBe("ACTIVE")
    // 旧响应没有 effective_status 时才回退原始 status
    expect(authorizationStatusKey({ status: "PENDING" })).toBe("PENDING")
    expect(authorizationStatusKey({ effective_status: "", status: "ACTIVE" })).toBe("ACTIVE")
    expect(authorizationStatusKey({})).toBe("")
  })
})
