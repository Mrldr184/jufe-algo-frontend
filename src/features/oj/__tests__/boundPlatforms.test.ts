/**
 * 08 §2.6-5 联合绑定口径：服务端绑定 ∪ 生效中的插件授权，按平台去重。
 * 插件授权「生效中」必须与后端 PluginAuthorization.Syncable 同口径（ACTIVE、未撤销、未过期）。
 */
import { describe, expect, it } from "vitest"
import type { PluginAuthorization } from "../api"
import { boundPlatformCount, isSyncableAuthorization } from "../boundPlatforms"

const NOW = new Date("2026-12-11T00:00:00Z")

type Authorization = Pick<PluginAuthorization, "platform" | "status" | "revoked_at" | "expires_at">

const auth = (patch: Partial<Authorization> = {}): Authorization => ({
  platform: "LUOGU",
  status: "ACTIVE",
  revoked_at: null,
  expires_at: "2026-12-20T00:00:00Z",
  ...patch,
})

describe("绑定联合口径（08 §2.6-5）", () => {
  it("服务端绑定与生效中的插件授权取并集，同一平台只算一次", () => {
    expect(boundPlatformCount([{ platform: "CODEFORCES" }], [], NOW)).toBe(1)
    expect(boundPlatformCount([], [auth()], NOW)).toBe(1)
    expect(boundPlatformCount([{ platform: "LUOGU" }], [auth()], NOW)).toBe(1)
    expect(boundPlatformCount([{ platform: "CODEFORCES" }], [auth()], NOW)).toBe(2)
  })

  it("PENDING / REVOKED / 已撤销 / 已过期 / 无到期时间都不算已绑定", () => {
    expect(boundPlatformCount([], [auth({ status: "PENDING" })], NOW)).toBe(0)
    expect(boundPlatformCount([], [auth({ status: "REVOKED" })], NOW)).toBe(0)
    expect(boundPlatformCount([], [auth({ revoked_at: "2026-12-01T00:00:00Z" })], NOW)).toBe(0)
    expect(boundPlatformCount([], [auth({ expires_at: "2026-12-01T00:00:00Z" })], NOW)).toBe(0)
    expect(boundPlatformCount([], [auth({ expires_at: null })], NOW)).toBe(0)
  })

  it("isSyncableAuthorization 与后端 Syncable 同口径", () => {
    expect(isSyncableAuthorization(auth(), NOW)).toBe(true)
    expect(isSyncableAuthorization(auth({ status: "PENDING" }), NOW)).toBe(false)
    expect(isSyncableAuthorization(auth({ revoked_at: "2026-12-01T00:00:00Z" }), NOW)).toBe(false)
    expect(isSyncableAuthorization(auth({ expires_at: "2026-12-11T00:00:00Z" }), NOW)).toBe(false)
  })
})
