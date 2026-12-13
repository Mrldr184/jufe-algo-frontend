/**
 * 系统健康快照的传输层（独立验证）：
 * - GET /api/admin/system/health 的 200 快照原样带回（五个字段不改名、不丢类型）；
 * - 403/401 按 problem 透传，不伪造「正常」；
 * - 网络层失败归一到 status=0 的 problem（页面据此显示「不可达」，与 4xx/5xx 的「异常」区分）。
 *
 * 期望来源：private.yaml 的 getAdminSystemHealth / AdminSystemHealth
 * （恒 200，降级写在 body 的 status=degraded / db=down / migration.ok=false 里）。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { getSystemHealth } from "../api"

const SNAPSHOT = {
  status: "ok",
  db: "ok",
  migration: { version: 20261201000000, ok: true },
  river: { queued: 3 },
  version: "v0.4.0",
}

describe("系统健康快照（GET /api/admin/system/health）", () => {
  it("200：五个字段原样返回，不做二次加工", async () => {
    let called = 0
    server.use(
      http.get("/api/admin/system/health", () => {
        called += 1
        return HttpResponse.json(SNAPSHOT)
      }),
    )
    const result = await getSystemHealth()

    expect(called).toBe(1)
    expect(result.problem).toBeNull()
    expect(result.data).toEqual(SNAPSHOT)
  })

  it("降级仍以 200 返回：db=down / migration.ok=false 不被当成失败", async () => {
    server.use(
      http.get("/api/admin/system/health", () =>
        HttpResponse.json({
          status: "degraded",
          db: "down",
          migration: { version: 20261201000000, ok: false },
          river: { queued: 12 },
          version: "v0.4.0",
        }),
      ),
    )
    const result = await getSystemHealth()

    expect(result.problem).toBeNull()
    expect(result.data?.status).toBe("degraded")
    expect(result.data?.db).toBe("down")
    expect(result.data?.migration.ok).toBe(false)
  })

  it("403：problem 原样透出（页面按无权查看展示），不伪造快照", async () => {
    server.use(
      http.get("/api/admin/system/health", () =>
        problemResponse(403, "PERMISSION_DENIED", "无权执行该操作。"),
      ),
    )
    const result = await getSystemHealth()

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(403)
    expect(result.problem?.code).toBe("PERMISSION_DENIED")
  })

  it("401：未登录同样是 problem，不返回空快照", async () => {
    server.use(
      http.get("/api/admin/system/health", () =>
        problemResponse(401, "UNAUTHENTICATED", "请先登录"),
      ),
    )
    const result = await getSystemHealth()

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(401)
  })

  it("网络失败：归一成 status=0 的 problem（不可达），不是 500", async () => {
    server.use(http.get("/api/admin/system/health", () => HttpResponse.error()))
    const result = await getSystemHealth()

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(0)
    expect(result.problem?.detail).toContain("无法连接服务")
  })
})
