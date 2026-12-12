/**
 * 名单导入传输层（独立验证）：
 * - 上传 multipart 只认契约字段 kind/source/file（缺省 TEMPLATE 由后端处理）；
 * - 201 的计数原样带回（0 不丢、不改名），错误按 problem 透传（422/413/415/500）；
 * - 日志列表的 kind/status/cursor 查询参数与分页对象原样返回；
 * - 模板下载带 kind。
 *
 * 期望来源：private.yaml 的 postRosterImport / getRosterImports / getRosterTemplate，
 * 不读实现反推；断言只锁请求与数据语义（非 DOM / 文案措辞）。
 */
import { describe, expect, it, vi } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { delay } from "msw"
import { ROSTER_IMPORT, problemResponse, rosterImportsPage } from "@/test/msw/handlers"
import {
  createRosterStudent,
  downloadRosterTemplate,
  listRosterImports,
  uploadRoster,
} from "../api"

/** 下载落盘在单测里没有意义（happy-dom 会把文档导航到 blob 地址），只验证文件名与接口调用 */
const saveBlobMock = vi.hoisted(() => vi.fn(() => true))
vi.mock("@/shared/utils/download", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/utils/download")>()
  return { ...actual, saveBlob: saveBlobMock }
})

const makeFile = (name = "roster.xlsx", size = 4096): File => {
  const file = new File(["x"], name, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  Object.defineProperty(file, "size", { value: size })
  return file
}

describe("名单导入上传（POST /api/roster-imports）", () => {
  it("ADMIN + 平台模板：multipart 带 kind/source/file，201 计数原样带回", async () => {
    let form: FormData | null = null
    server.use(
      http.post("/api/roster-imports", async ({ request }) => {
        form = await request.formData()
        return HttpResponse.json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const result = await uploadRoster("ADMIN", "TEMPLATE", makeFile("2202-roster.xlsx"))

    expect(result.problem).toBeNull()
    expect(result.data?.id).toBe(ROSTER_IMPORT.id)
    expect(form?.get("kind")).toBe("ADMIN")
    expect(form?.get("source")).toBe("TEMPLATE")
    expect((form?.get("file") as File).name).toBe("2202-roster.xlsx")
  })

  it("ELECTIVE + 教务处来源：source 原样提交；422 的 detail 原样返回，不伪造成功", async () => {
    let source = ""
    server.use(
      http.post("/api/roster-imports", async ({ request }) => {
        const form = await request.formData()
        source = String(form.get("source"))
        return problemResponse(422, "UNPROCESSABLE", "教务处名单解析暂未支持")
      }),
    )
    const result = await uploadRoster("ELECTIVE", "JWC", makeFile())

    expect(source).toBe("JWC")
    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(422)
    expect(result.problem?.code).toBe("UNPROCESSABLE")
    expect(result.problem?.detail).toBe("教务处名单解析暂未支持")
  })

  it("无变化导入：计数 0 保持 0，不被当成缺失", async () => {
    const unchangedOnly = {
      ...ROSTER_IMPORT,
      total_rows: 2,
      inserted_rows: 0,
      updated_rows: 0,
      unchanged_rows: 2,
    }
    server.use(
      http.post("/api/roster-imports", () => HttpResponse.json(unchangedOnly, { status: 201 })),
    )
    const result = await uploadRoster("ADMIN", "TEMPLATE", makeFile())

    expect(result.problem).toBeNull()
    expect(result.data?.inserted_rows).toBe(0)
    expect(result.data?.updated_rows).toBe(0)
    expect(result.data?.unchanged_rows).toBe(2)
    expect(result.data?.total_rows).toBe(2)
  })

  it("413 / 415：problem 的 status 与 code 原样透出", async () => {
    const cases = [
      { status: 413, code: "PAYLOAD_TOO_LARGE", detail: "名单文件不得超过 5MB。" },
      { status: 415, code: "UNSUPPORTED_MEDIA_TYPE", detail: "名单文件必须是 xlsx 或 csv。" },
    ] as const
    for (const item of cases) {
      server.use(
        http.post("/api/roster-imports", () =>
          problemResponse(item.status, item.code, item.detail),
        ),
      )
      const result = await uploadRoster("ADMIN", "TEMPLATE", makeFile())
      expect(result.data).toBeNull()
      expect(result.problem?.status).toBe(item.status)
      expect(result.problem?.code).toBe(item.code)
      expect(result.problem?.detail).toBe(item.detail)
    }
  })

  it("取消（AbortSignal）：归一成 aborted，不当成业务错误", async () => {
    server.use(
      http.post("/api/roster-imports", async () => {
        await delay(2000)
        return HttpResponse.json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const controller = new AbortController()
    const pending = uploadRoster("ADMIN", "TEMPLATE", makeFile(), controller.signal)
    controller.abort()
    const result = await pending

    expect(result.aborted).toBe(true)
    expect(result.data).toBeNull()
    expect(result.problem).toBeNull()
  })

  it("非 problem 的 500：归一为可读错误，不抛异常", async () => {
    server.use(
      http.post(
        "/api/roster-imports",
        () =>
          new HttpResponse("<html>gateway down</html>", {
            status: 500,
            headers: { "content-type": "text/html" },
          }),
      ),
    )
    const result = await uploadRoster("ADMIN", "TEMPLATE", makeFile())

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(500)
    expect(result.problem?.code).toBe("INTERNAL")
  })
})

describe("新增名单学生（POST /api/roster-students）", () => {
  const CREATED = {
    student_id: "2205910003",
    name: "丙三",
    college: "信息管理学院",
    major: "计算机科学与技术",
    admin_class: { id: "01930000-0000-7000-8000-000000000301", name: "2202 班" },
    elective_class: null,
    claimed: false,
    account: null,
    created_at: "2026-12-12T00:00:00Z",
    updated_at: "2026-12-12T00:00:00Z",
  }

  it("POST 带 CSRF 头，请求体只发契约字段，201 原样返回", async () => {
    let captured: { csrf: string | null; body: unknown } = { csrf: null, body: null }
    server.use(
      http.post("/api/roster-students", async ({ request }) => {
        captured = { csrf: request.headers.get("x-csrf-token"), body: await request.json() }
        return HttpResponse.json(CREATED, { status: 201 })
      }),
    )
    const body = {
      student_id: "2205910003",
      name: "丙三",
      college: "",
      major: "",
      admin_class_id: "01930000-0000-7000-8000-000000000301",
      elective_class_id: null,
    }
    const result = await createRosterStudent(body)

    expect(result.problem).toBeNull()
    expect(result.data?.student_id).toBe("2205910003")
    expect(result.data?.claimed).toBe(false)
    expect(captured.body).toEqual(body)
    // CSRF 双提交：契约把 X-CSRF-Token 声明成必填 header
    expect(captured.csrf).not.toBeNull()
  })

  it("409 与 422：problem 的 status/code/detail 原样透传，不伪造成功", async () => {
    const cases = [
      { status: 409, code: "ALREADY_EXISTS", detail: "名单中已有学号 2205910003 的记录" },
      { status: 422, code: "UNPROCESSABLE", detail: "行政班与选课班不能同时为空" },
      { status: 400, code: "INVALID_ARGUMENT", detail: "学号必须是 10 位数字" },
    ] as const
    for (const item of cases) {
      server.use(
        http.post("/api/roster-students", () =>
          problemResponse(item.status, item.code, item.detail),
        ),
      )
      const result = await createRosterStudent({
        student_id: "2205910003",
        name: "丙三",
        college: "",
        major: "",
        admin_class_id: null,
        elective_class_id: null,
      })
      expect(result.data).toBeNull()
      expect(result.problem?.status).toBe(item.status)
      expect(result.problem?.code).toBe(item.code)
      expect(result.problem?.detail).toBe(item.detail)
    }
  })
})

describe("导入日志列表（GET /api/roster-imports）", () => {
  it("kind/status/cursor/limit 都进查询参数；分页对象原样返回", async () => {
    let captured = ""
    const page = {
      ...rosterImportsPage([ROSTER_IMPORT]),
      prev: "/api/roster-imports?limit=20&cursor=prev",
      next: "/api/roster-imports?limit=20&cursor=next",
    }
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        captured = request.url
        return HttpResponse.json(page)
      }),
    )
    const result = await listRosterImports({
      limit: 20,
      kind: "ELECTIVE",
      status: "FAILED",
      cursor: "abc",
    })

    const params = new URL(captured).searchParams
    expect(params.get("limit")).toBe("20")
    expect(params.get("kind")).toBe("ELECTIVE")
    expect(params.get("status")).toBe("FAILED")
    expect(params.get("cursor")).toBe("abc")
    expect(result.problem).toBeNull()
    expect(result.data?.items).toHaveLength(1)
    expect(result.data?.next).toBe(page.next)
    expect(result.data?.prev).toBe(page.prev)
  })

  it("列表 403：permission 错误不被吞掉", async () => {
    server.use(
      http.get("/api/roster-imports", () =>
        problemResponse(403, "PERMISSION_DENIED", "无权执行该操作。"),
      ),
    )
    const result = await listRosterImports({ limit: 20 })

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(403)
    expect(result.problem?.code).toBe("PERMISSION_DENIED")
  })
})

describe("模板下载（GET /api/roster-templates）", () => {
  it("按 kind 取模板；附件响应视为成功", async () => {
    let captured = ""
    server.use(
      http.get("/api/roster-templates", ({ request }) => {
        captured = request.url
        return new HttpResponse(new Uint8Array([0x50, 0x4b]), {
          status: 200,
          headers: {
            "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "content-disposition":
              "attachment; filename=\"roster-admin.xlsx\"; filename*=UTF-8''%E5%90%8D%E5%8D%95.xlsx",
          },
        })
      }),
    )
    const result = await downloadRosterTemplate("ELECTIVE")

    expect(new URL(captured).searchParams.get("kind")).toBe("ELECTIVE")
    expect(result.problem).toBeNull()
    expect(result.data).toBe(true)
    // 中文附件名走 filename*，按 RFC 5987 解码后交给下载落盘
    expect(saveBlobMock).toHaveBeenCalledTimes(1)
    expect(saveBlobMock.mock.calls[0]?.[1]).toBe("名单.xlsx")
  })

  it("模板接口 500：返回 problem，不假装已下载", async () => {
    server.use(
      http.get("/api/roster-templates", () =>
        problemResponse(500, "INTERNAL", "模板服务暂时不可用。"),
      ),
    )
    const result = await downloadRosterTemplate("ADMIN")

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(500)
    expect(result.problem?.code).toBe("INTERNAL")
  })
})
