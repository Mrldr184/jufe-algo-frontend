/**
 * 名单导入页（即时导入）：日志四态、kind/status 过滤、游标分页、上传成功计数、失败刷新、403。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminRosterPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"
import {
  ROSTER_IMPORT,
  ROSTER_IMPORT_FAILED,
  problemResponse,
  rosterImportsPage,
} from "@/test/msw/handlers"

/** 模板下载的落盘副作用在单测里无意义（happy-dom 会把文档导航到 blob 地址，之后相对 URL 全挂） */
const saveBlobMock = vi.hoisted(() => vi.fn(() => true))
vi.mock("@/shared/utils/download", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/utils/download")>()
  return { ...actual, saveBlob: saveBlobMock }
})

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  query: {} as Record<string, string>,
  params: {} as Record<string, string>,
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: routerState.push,
      replace: routerState.replace,
      currentRoute: { value: { name: "AdminRoster", params: routerState.params } },
    }),
    useRoute: () => ({ params: routerState.params, query: routerState.query }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = (extraStubs: Record<string, unknown> = {}) =>
  mount(AdminRosterPage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: {
          template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
        },
        RouterLink: { template: "<a><slot /></a>" },
        ...extraStubs,
      },
    },
  })

const makeFile = (name = "roster.xlsx", size = 4096): File => {
  const file = new File(["x"], name, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  Object.defineProperty(file, "size", { value: size })
  return file
}

const pickFile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  const input = wrapper.find("[data-testid='roster-file']")
  Object.defineProperty(input.element, "files", { value: [makeFile()], configurable: true })
  await input.trigger("change")
}

const pageLinks = (path: string, next: string | null = null, prev: string | null = null) => ({
  self: path,
  first: "/api/roster-imports?limit=20",
  prev,
  next,
  last: "/api/roster-imports?limit=20",
})

describe("名单导入页（即时导入）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.query = { tab: "import" }
  })

  it("日志成功：时间/类型/文件/计数/状态/失败原因齐备，没有旧详情操作", async () => {
    server.use(
      http.get("/api/roster-imports", () =>
        HttpResponse.json({
          items: [ROSTER_IMPORT, ROSTER_IMPORT_FAILED],
          ...pageLinks("/api/roster-imports?limit=20"),
        }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ROSTER_IMPORT.file_name))
    const rows = wrapper.findAll("[data-testid='data-row']")
    expect(rows).toHaveLength(2)
    // 类型/状态标签属规则性文字；状态用列表自己的状态钩子断言，不依赖整页文本
    expect(wrapper.text()).toContain("行政班名单")
    expect(wrapper.findAll("[data-testid='roster-log-status']").map((node) => node.text())).toEqual(
      ["成功", "失败"],
    )
    expect(rows[1]?.text()).toContain(ROSTER_IMPORT_FAILED.error_message)
    // 计数列是数据：只校验总数/新增/更新/未变四个数字的顺序，不锁标签与分隔符
    expect(rows[0]?.text()).toMatch(/3\D{1,8}2\D{1,8}1\D{1,8}0/)
    wrapper.unmount()
  })

  it("?status=FAILED 作为初始筛选；kind 切换保留 status", async () => {
    routerState.query = { tab: "import", status: "FAILED" }
    const urls: string[] = []
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        urls.push(new URL(request.url).search)
        return HttpResponse.json(pageLinks("/api/roster-imports?limit=20"))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(urls.length).toBe(1))
    expect(new URL("http://x" + urls[0]).searchParams.get("status")).toBe("FAILED")

    await wrapper.find("[data-testid='roster-kind-filter']").setValue("ELECTIVE")
    await vi.waitFor(() => {
      expect(urls.length).toBe(2)
      expect(wrapper.find('[role="region"]').attributes("aria-busy")).not.toBe("true")
    })
    const second = new URL("http://x" + urls[1])
    expect(second.searchParams.get("kind")).toBe("ELECTIVE")
    expect(second.searchParams.get("status")).toBe("FAILED")
    wrapper.unmount()
  })

  it("游标分页：下一页/上一页都按链接游标取数", async () => {
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        const current = new URL(request.url)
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
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='data-row']").text()).toContain(ROSTER_IMPORT.file_name),
    )
    await wrapper.find("[data-testid='cursor-next']").trigger("click")
    await vi.waitFor(() => {
      expect(wrapper.get("[data-testid='data-row']").text()).toContain(
        ROSTER_IMPORT_FAILED.error_message,
      )
      expect(wrapper.find('[role="region"]').attributes("aria-busy")).not.toBe("true")
    })
    await wrapper.find("[data-testid='cursor-prev']").trigger("click")
    await vi.waitFor(() => {
      const row = wrapper.get("[data-testid='data-row']").text()
      expect(row).toContain(ROSTER_IMPORT.file_name)
      expect(row).not.toContain(ROSTER_IMPORT_FAILED.error_message)
      expect(wrapper.find('[role="region"]').attributes("aria-busy")).not.toBe("true")
    })
    wrapper.unmount()
  })

  it("上传成功：显示本次导入计数并刷新日志", async () => {
    let imported = false
    let gets = 0
    let form: FormData | null = null
    server.use(
      http.get("/api/roster-imports", () => {
        gets += 1
        return HttpResponse.json({
          items: imported ? [ROSTER_IMPORT] : [],
          ...pageLinks("/api/roster-imports?limit=20"),
        })
      }),
      http.post("/api/roster-imports", async ({ request }) => {
        form = await request.formData()
        imported = true
        return HttpResponse.json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(gets).toBe(1))
    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")

    await vi.waitFor(() => expect(form).toBeTruthy())
    expect(form?.get("kind")).toBe("ADMIN")
    expect(form?.get("source")).toBe("TEMPLATE")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(true),
    )
    expect(wrapper.get("[data-testid='import-total']").text()).toBe("3")
    expect(wrapper.get("[data-testid='import-inserted']").text()).toBe("2")
    expect(wrapper.get("[data-testid='import-updated']").text()).toBe("1")
    expect(wrapper.get("[data-testid='import-unchanged']").text()).toBe("0")
    await vi.waitFor(() => expect(gets).toBeGreaterThan(1))
    expect(wrapper.get("[data-testid='data-row']").text()).toContain(ROSTER_IMPORT.file_name)
    wrapper.unmount()
  })

  it("上传 422：展示 problem.detail，保留文件并刷新日志（失败行可见）", async () => {
    const detail = "roster.xlsx 第 3 行：学号应为 10 位数字"
    let gets = 0
    server.use(
      http.get("/api/roster-imports", () => {
        gets += 1
        return HttpResponse.json({
          items: [ROSTER_IMPORT_FAILED],
          ...pageLinks("/api/roster-imports?limit=20"),
        })
      }),
      http.post("/api/roster-imports", () => problemResponse(422, "UNPROCESSABLE", detail)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(gets).toBe(1))
    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")

    // 行级错误按行渲染（行号 + 原因），不再整段塞进一句话
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-import-errors']").text()).toContain(
        "学号应为 10 位数字",
      ),
    )
    const issues = wrapper.find("[data-testid='roster-import-errors']")
    expect(issues.text()).toContain("第 3 行")
    expect(issues.attributes("data-error-code")).toBe("UNPROCESSABLE")
    expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(false)
    await vi.waitFor(() => expect(gets).toBeGreaterThan(1))
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(false)
    wrapper.unmount()
  })

  it("日志加载失败：表格错误态 + 重试后恢复", async () => {
    let gets = 0
    server.use(
      http.get("/api/roster-imports", () => {
        gets += 1
        if (gets === 1) return problemResponse(500, "INTERNAL", "日志服务暂时不可用")
        return HttpResponse.json(rosterImportsPage([]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='table-error']").text()).toContain("日志服务暂时不可用"),
    )
    expect(wrapper.find("[data-testid='error-retry']").exists()).toBe(true)
    await wrapper.find("[data-testid='error-retry']").trigger("click")
    await vi.waitFor(() => expect(wrapper.find("[data-testid='table-empty']").exists()).toBe(true))
    expect(gets).toBeGreaterThan(1)
    wrapper.unmount()
  })

  it("403：整页无权限，不渲染导入卡", async () => {
    server.use(
      http.get("/api/roster-imports", () =>
        problemResponse(403, "PERMISSION_DENIED", "没有权限执行该操作"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='no-permission']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='roster-file']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("CSRF 403：按错误提示展示，不当作无权限", async () => {
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.post("/api/roster-imports", () =>
        problemResponse(403, "CSRF_FAILED", "安全校验失败，请刷新页面重试。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='roster-file']").exists()).toBe(true))
    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='error-state']").text()).toContain("安全校验失败"),
    )
    expect(wrapper.find("[data-testid='no-permission']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("文件早校验：扩展名/大小不合规不发请求", async () => {
    let posts = 0
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.post("/api/roster-imports", () => {
        posts += 1
        return HttpResponse.json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='roster-file']").exists()).toBe(true))

    const input = wrapper.find("[data-testid='roster-file']")
    Object.defineProperty(input.element, "files", {
      value: [makeFile("roster.pdf", 1024)],
      configurable: true,
    })
    await input.trigger("change")
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)

    Object.defineProperty(input.element, "files", {
      value: [makeFile("roster.xlsx", 6 * 1024 * 1024)],
      configurable: true,
    })
    await input.trigger("change")
    expect(
      (wrapper.find("[data-testid='upload-roster']").element as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(posts).toBe(0)
    wrapper.unmount()
  })

  it("下载模板带 kind 查询参数", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/roster-templates", ({ request }) => {
        queries.push(new URL(request.url).search)
        return new HttpResponse(new Uint8Array([0x50, 0x4b]), {
          status: 200,
          headers: {
            "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "content-disposition": 'attachment; filename="roster-admin.xlsx"',
          },
        })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='download-template']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='download-template']").trigger("click")
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    for (const query of queries) expect(query).toContain("kind=ADMIN")
    wrapper.unmount()
  })
})

describe("名单页 · 单条新增学生", () => {
  const ADMIN_CLASS = {
    id: "c-admin-2202",
    type: "ADMIN",
    name: "2202 班",
    college: "",
    major: "",
    status: "ACTIVE",
    member_count: 0,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  }
  const classesResponse = {
    items: [ADMIN_CLASS],
    self: "/api/classes?limit=100",
    first: "/api/classes?limit=100",
    prev: null,
    next: null,
    last: "/api/classes?limit=100",
  }
  const STUDENT = {
    student_id: "2205910001",
    name: "甲一",
    college: "信息管理学院",
    major: "计算机科学与技术",
    admin_class: { id: ADMIN_CLASS.id, name: ADMIN_CLASS.name },
    elective_class: null,
    claimed: false,
    account: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  }
  const studentsPage = (items: unknown[], self = "/api/roster-students?limit=20") => ({
    items,
    self,
    first: "/api/roster-students?limit=20",
    prev: null,
    next: null,
    last: "/api/roster-students?limit=20",
  })

  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.query = { tab: "students" }
    routerState.replace.mockClear()
  })

  it("学生名单卡头有「新增学生」入口；新增成功后按学号筛选定位新行", async () => {
    const searches: string[] = []
    const bodies: unknown[] = []
    let created = false
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/classes", () => HttpResponse.json(classesResponse)),
      http.get("/api/roster-students", ({ request }) => {
        searches.push(new URL(request.url).search)
        return HttpResponse.json(studentsPage(created ? [STUDENT] : []))
      }),
      http.post("/api/roster-students", async ({ request }) => {
        bodies.push(await request.json())
        created = true
        return HttpResponse.json(STUDENT, { status: 201 })
      }),
    )

    const wrapper = mountPage({ teleport: true })
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-student-create']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='roster-student-create']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-create-student-id']").exists()).toBe(true),
    )

    await wrapper.find("[data-testid='roster-create-student-id']").setValue("2205910003")
    await wrapper.find("[data-testid='roster-create-name']").setValue("丙三")
    await wrapper.find("[data-testid='roster-create-admin-class']").setValue(ADMIN_CLASS.id)
    await wrapper.find("[data-testid='roster-create-save']").trigger("click")

    await vi.waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({
      student_id: "2205910003",
      name: "丙三",
      admin_class_id: ADMIN_CLASS.id,
      elective_class_id: null,
    })
    // 列表是学号 keyset 分页：新行不保证在第 1 页，用关键字把它定位出来
    await vi.waitFor(() =>
      expect(
        searches.some((query) => new URLSearchParams(query).get("keyword") === "2205910003"),
      ).toBe(true),
    )
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-create-student-id']").exists()).toBe(false),
    )
    wrapper.unmount()
  })

  it("新增失败（409）：弹窗不关闭，提示去列表里改", async () => {
    let posts = 0
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/classes", () => HttpResponse.json(classesResponse)),
      http.get("/api/roster-students", () => HttpResponse.json(studentsPage([STUDENT]))),
      http.post("/api/roster-students", () => {
        posts += 1
        return problemResponse(409, "ALREADY_EXISTS", "名单中已有学号 2205910003 的记录")
      }),
    )
    const wrapper = mountPage({ teleport: true })
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-student-create']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='roster-student-create']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-create-student-id']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='roster-create-student-id']").setValue("2205910003")
    await wrapper.find("[data-testid='roster-create-name']").setValue("丙三")
    await wrapper.find("[data-testid='roster-create-admin-class']").setValue(ADMIN_CLASS.id)
    await wrapper.find("[data-testid='roster-create-save']").trigger("click")

    await vi.waitFor(() => expect(posts).toBe(1))
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='error-state']").text()).toContain("已在名单中"),
    )
    // 弹窗还在（可以改学号再提交），列表没有因为失败而刷新出新行
    expect(wrapper.find("[data-testid='roster-create-student-id']").exists()).toBe(true)
    wrapper.unmount()
  })

  it("导入 tab 的「直接新增」：切到学生名单并打开弹窗（不需要先做 Excel）", async () => {
    routerState.query = { tab: "import" }
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/classes", () => HttpResponse.json(classesResponse)),
      http.get("/api/roster-students", () => HttpResponse.json(studentsPage([]))),
    )
    const wrapper = mountPage({ teleport: true })
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-create-hint']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='roster-create-hint']").trigger("click")

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-student-create']").exists()).toBe(true),
    )
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-create-student-id']").exists()).toBe(true),
    )
    const lastReplace = routerState.replace.mock.calls.at(-1)?.[0] as
      { query?: Record<string, string> } | undefined
    expect(lastReplace?.query?.tab).toBe("students")
    wrapper.unmount()
  })
})
