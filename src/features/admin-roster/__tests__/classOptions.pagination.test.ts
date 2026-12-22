import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { ADMIN_CLASS } from "@/test/msw/handlers"
import { listRosterClasses } from "../api"

const classPage = (items: unknown[], next: string | null) => ({
  items,
  self: "/api/classes?limit=100&status=ACTIVE",
  first: "/api/classes?limit=100&status=ACTIVE",
  prev: null,
  next,
  last: null,
})

describe("名单班级下拉分页", () => {
  it("沿 next 收集全部页并保留 ACTIVE/limit=100", async () => {
    const second = {
      ...ADMIN_CLASS,
      id: "01930000-0000-7000-8000-000000000398",
      name: "名单第二页班",
    }
    const seen: URL[] = []
    server.use(
      http.get("/api/classes", ({ request }) => {
        const url = new URL(request.url)
        seen.push(url)
        if (url.searchParams.get("cursor") === "roster-p2") {
          return HttpResponse.json(classPage([second], null))
        }
        return HttpResponse.json(
          classPage([ADMIN_CLASS], "/api/classes?limit=100&status=ACTIVE&cursor=roster-p2"),
        )
      }),
    )
    const result = await listRosterClasses()
    expect(result.problem).toBeNull()
    expect(result.data?.map((item) => item.id)).toEqual([ADMIN_CLASS.id, second.id])
    expect(seen.map((url) => url.searchParams.get("cursor"))).toEqual([null, "roster-p2"])
    expect(seen.every((url) => url.searchParams.get("limit") === "100")).toBe(true)
    expect(seen.every((url) => url.searchParams.get("status") === "ACTIVE")).toBe(true)
  })

  it("超过 5 页仍未取完时明确报错，不静默漏掉后续班级", async () => {
    let calls = 0
    server.use(
      http.get("/api/classes", () => {
        calls += 1
        return HttpResponse.json(
          classPage([ADMIN_CLASS], "/api/classes?limit=100&cursor=page-" + (calls + 1)),
        )
      }),
    )
    const result = await listRosterClasses()
    expect(calls).toBe(5)
    expect(result.data).toBeNull()
    expect(result.problem?.detail).toContain("超过")
  })
})
