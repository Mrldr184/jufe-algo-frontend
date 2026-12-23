import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { ROSTER_IMPORT, ROSTER_IMPORT_FAILED, problemResponse } from "@/test/msw/handlers"
import { useRosterImports } from "../useRosterImports"

const pageLinks = (path: string, next: string | null = null, prev: string | null = null) => ({
  self: path,
  first: "/api/roster-imports?limit=20",
  prev,
  next,
  last: "",
})

describe("名单导入日志状态（useRosterImports）", () => {
  it("首屏带 limit 与初始 status，返回 items", async () => {
    let url = ""
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        url = request.url
        return HttpResponse.json({
          items: [ROSTER_IMPORT],
          ...pageLinks("/api/roster-imports?limit=20&status=FAILED"),
        })
      }),
    )
    const state = useRosterImports({ status: "FAILED" })
    await state.refresh()
    expect(state.rows.value).toHaveLength(1)
    expect(state.rows.value[0]?.status).toBe("SUCCEEDED")
    expect(state.errorText.value).toBe("")
    const search = new URL(url).searchParams
    expect(search.get("limit")).toBe("20")
    expect(search.get("status")).toBe("FAILED")
  })

  it("翻页原样使用 next 游标；上一页回到第 1 页", async () => {
    const urls: string[] = []
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        const current = new URL(request.url)
        urls.push(current.search)
        if (current.searchParams.get("cursor") === "abc") {
          return HttpResponse.json({
            items: [ROSTER_IMPORT_FAILED],
            ...pageLinks(
              "/api/roster-imports?limit=20&cursor=abc",
              null,
              "/api/roster-imports?limit=20",
            ),
          })
        }
        return HttpResponse.json({
          items: [ROSTER_IMPORT],
          ...pageLinks("/api/roster-imports?limit=20", "/api/roster-imports?limit=20&cursor=abc"),
        })
      }),
    )
    const state = useRosterImports()
    await state.refresh()
    expect(state.hasNext.value).toBe(true)
    expect(state.hasPrev.value).toBe(false)

    await state.goNext()
    expect(state.rows.value[0]?.status).toBe("FAILED")
    expect(state.hasPrev.value).toBe(true)
    expect(urls.some((search) => search.includes("cursor=abc"))).toBe(true)

    await state.goPrev()
    expect(state.rows.value[0]?.status).toBe("SUCCEEDED")
    expect(state.depth.value).toBe(1)
  })

  it("换筛选回到第 1 页并合并 kind/status", async () => {
    const urls: string[] = []
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        urls.push(new URL(request.url).search)
        return HttpResponse.json({ items: [], ...pageLinks("/api/roster-imports?limit=20") })
      }),
    )
    const state = useRosterImports()
    await state.applyQuery({ kind: "ELECTIVE" })
    await state.applyQuery({ status: "FAILED" })
    const last = new URL("http://x" + urls[urls.length - 1])
    expect(last.searchParams.get("kind")).toBe("ELECTIVE")
    expect(last.searchParams.get("status")).toBe("FAILED")
    expect(state.rows.value).toEqual([])
  })

  it("403 PERMISSION_DENIED → forbidden，且清空列表", async () => {
    server.use(
      http.get("/api/roster-imports", () => problemResponse(403, "PERMISSION_DENIED", "无权限")),
    )
    const state = useRosterImports()
    await state.refresh()
    expect(state.forbidden.value).toBe(true)
    expect(state.errorText.value).toBe("")
    expect(state.rows.value).toEqual([])
  })

  it("403 CSRF_FAILED 不当作无权限，进错误文案", async () => {
    server.use(
      http.get("/api/roster-imports", () =>
        problemResponse(403, "CSRF_FAILED", "安全校验失败，请刷新页面重试。"),
      ),
    )
    const state = useRosterImports()
    await state.refresh()
    expect(state.forbidden.value).toBe(false)
    expect(state.errorText.value).toContain("安全校验失败")
  })
})
