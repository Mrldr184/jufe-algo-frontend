/**
 * 名单导入日志状态（独立验证）：只锁数据语义与请求行为。
 *
 * 覆盖：错误清空旧数据、无 next 不翻页、换筛选重置游标、初始筛选进首屏、
 * 403 无权限清空数据、失败日志行保留失败原因与 0 计数、items 缺失按空列表处理。
 *
 * 期望来源：private.yaml 的 getRosterImports（kind/status/cursor/limit + Page 链接）
 * 与 t6 任务卡（日志分页/kind 过滤/失败原因）。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { ROSTER_IMPORT, ROSTER_IMPORT_FAILED, problemResponse } from "@/test/msw/handlers"
import { useRosterImports } from "../useRosterImports"

const pageOf = (items: unknown[], links: { next?: string | null; prev?: string | null } = {}) => ({
  items,
  self: "/api/roster-imports?limit=20",
  first: "/api/roster-imports?limit=20",
  prev: links.prev ?? null,
  next: links.next ?? null,
  last: "",
})

describe("useRosterImports 数据语义", () => {
  it("列表出错时清掉上一页数据，不把旧行留在屏幕上", async () => {
    let failing = false
    server.use(
      http.get("/api/roster-imports", () =>
        failing
          ? problemResponse(500, "INTERNAL", "日志服务暂时不可用")
          : HttpResponse.json(pageOf([ROSTER_IMPORT])),
      ),
    )
    const state = useRosterImports()
    await state.refresh()
    expect(state.rows.value.map((row) => row.id)).toEqual([ROSTER_IMPORT.id])

    failing = true
    await state.refresh()
    expect(state.rows.value).toEqual([])
    expect(state.errorText.value).toContain("日志服务暂时不可用")
    expect(state.forbidden.value).toBe(false)
  })

  it("没有 next 链接时 goNext 不发请求（不自行造游标）", async () => {
    let gets = 0
    server.use(
      http.get("/api/roster-imports", () => {
        gets += 1
        return HttpResponse.json(pageOf([ROSTER_IMPORT]))
      }),
    )
    const state = useRosterImports()
    await state.refresh()
    await state.goNext()

    expect(gets).toBe(1)
    expect(state.depth.value).toBe(1)
    expect(state.hasNext.value).toBe(false)
  })

  it("换 kind 筛选回到第 1 页：请求不带 cursor，旧游览位置清空", async () => {
    const searches: string[] = []
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        const url = new URL(request.url)
        searches.push(url.search)
        if (url.searchParams.get("cursor") === "page2") {
          return HttpResponse.json(
            pageOf([ROSTER_IMPORT_FAILED], { prev: "/api/roster-imports?limit=20" }),
          )
        }
        return HttpResponse.json(
          pageOf([ROSTER_IMPORT], { next: "/api/roster-imports?limit=20&cursor=page2" }),
        )
      }),
    )
    const state = useRosterImports()
    await state.refresh()
    await state.goNext()
    expect(new URL("http://x" + searches[1]).searchParams.get("cursor")).toBe("page2")

    await state.applyQuery({ kind: "ELECTIVE" })
    const last = new URL("http://x" + searches[searches.length - 1])
    expect(last.searchParams.get("kind")).toBe("ELECTIVE")
    expect(last.searchParams.get("cursor")).toBeNull()
    expect(state.depth.value).toBe(1)
  })

  it("初始筛选（kind/status）进首屏请求", async () => {
    let captured = ""
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        captured = request.url
        return HttpResponse.json(pageOf([]))
      }),
    )
    const state = useRosterImports({ kind: "ADMIN", status: "FAILED" })
    await state.refresh()

    const params = new URL(captured).searchParams
    expect(params.get("kind")).toBe("ADMIN")
    expect(params.get("status")).toBe("FAILED")
    expect(state.rows.value).toEqual([])
  })

  it("列表 403：清空已有数据并标记无权限（不混成普通错误）", async () => {
    let denied = false
    server.use(
      http.get("/api/roster-imports", () =>
        denied
          ? problemResponse(403, "PERMISSION_DENIED", "无权执行该操作。")
          : HttpResponse.json(pageOf([ROSTER_IMPORT])),
      ),
    )
    const state = useRosterImports()
    await state.refresh()
    expect(state.rows.value).toHaveLength(1)

    denied = true
    await state.refresh()
    expect(state.forbidden.value).toBe(true)
    expect(state.rows.value).toEqual([])
    expect(state.errorText.value).toBe("")
  })

  it("失败日志行：保留失败原因与 0 计数（0 不是缺失）", async () => {
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(pageOf([ROSTER_IMPORT_FAILED]))),
    )
    const state = useRosterImports()
    await state.refresh()

    const row = state.rows.value[0]
    expect(row?.status).toBe("FAILED")
    expect(row?.error_message).toBe(ROSTER_IMPORT_FAILED.error_message)
    expect(row?.inserted_rows).toBe(0)
    expect(row?.updated_rows).toBe(0)
    expect(row?.unchanged_rows).toBe(0)
    expect(row?.total_rows).toBe(3)
  })

  it("items 缺失（契约可选）按空列表处理，不当成错误", async () => {
    server.use(
      http.get("/api/roster-imports", () =>
        HttpResponse.json({
          self: "/api/roster-imports?limit=20",
          first: "/api/roster-imports?limit=20",
          prev: null,
          next: null,
          last: "",
        }),
      ),
    )
    const state = useRosterImports()
    await state.refresh()

    expect(state.rows.value).toEqual([])
    expect(state.errorText.value).toBe("")
    expect(state.hasPrev.value).toBe(false)
    expect(state.hasNext.value).toBe(false)
  })
})
