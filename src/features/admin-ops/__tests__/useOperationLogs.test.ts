import { describe, expect, it } from "vitest"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { emptyOperationLogFilters, useOperationLogs } from "../useOperationLogs"

const page = {
  items: [],
  self: "/api/operation-logs?limit=20",
  first: "/api/operation-logs?limit=20",
  prev: null,
  next: null,
  last: "",
}

describe("操作日志筛选参数", () => {
  it("actor 支持姓名或用户名，旧 actor_id 仍可独立或交集提交，重置清空", async () => {
    const seen: URL[] = []
    server.use(
      http.get("/api/operation-logs", ({ request }) => {
        seen.push(new URL(request.url))
        return json(page)
      }),
    )
    const state = useOperationLogs()
    const actorName = "张三"
    await state.applyFilters({ ...emptyOperationLogFilters(), actor: "  " + actorName + "  " })
    expect(seen.at(-1)?.searchParams.get("actor")).toBe(actorName)
    expect(seen.at(-1)?.searchParams.get("actor_id")).toBeNull()

    const legacyId = "01930000-0000-7000-8000-000000000001"
    await state.applyFilters({ ...emptyOperationLogFilters(), actorId: legacyId })
    expect(seen.at(-1)?.searchParams.get("actor")).toBeNull()
    expect(seen.at(-1)?.searchParams.get("actor_id")).toBe(legacyId)

    await state.applyFilters({
      ...emptyOperationLogFilters(),
      actor: "zhangsan",
      actorId: legacyId,
    })
    expect(seen.at(-1)?.searchParams.get("actor")).toBe("zhangsan")
    expect(seen.at(-1)?.searchParams.get("actor_id")).toBe(legacyId)

    await state.resetFilters()
    expect(seen.at(-1)?.searchParams.get("actor")).toBeNull()
    expect(seen.at(-1)?.searchParams.get("actor_id")).toBeNull()
    expect(state.query.value).toEqual({ limit: 20 })
  })
})
