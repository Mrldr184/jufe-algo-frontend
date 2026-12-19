/**
 * 名单页的两个独立验证点（《班级与名单》 + private.yaml#postRosterStudent）：
 *
 * 1) 单条新增 422（班级缺失/类型不符）：弹窗保留、错误来自后端 detail、列表不按学号跳转；
 * 2) 导入 422 多行错误：逐行渲染「行号 + 原因」，失败后回第 1 页并解开「只看成功」筛选。
 *
 * 只观察用户可见结果（弹窗是否还在、错误区域内容、日志请求的查询参数），不锁布局/尺寸。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, rosterImportsPage } from "@/test/msw/handlers"
import AdminRosterPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"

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
      currentRoute: { value: { name: "AdminRoster", params: routerState.params } },
    }),
    useRoute: () => ({ params: routerState.params, query: routerState.query }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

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

const classesPage = {
  items: [ADMIN_CLASS],
  self: "/api/classes?limit=100",
  first: "/api/classes?limit=100",
  prev: null,
  next: null,
  last: "/api/classes?limit=100",
}

const studentsPage = (items: unknown[] = []) => ({
  items,
  self: "/api/roster-students?limit=20",
  first: "/api/roster-students?limit=20",
  prev: null,
  next: null,
  last: "/api/roster-students?limit=20",
})

const mountPage = () =>
  mount(AdminRosterPage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: {
          template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
        },
        RouterLink: { template: "<a><slot /></a>" },
        teleport: true,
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

const logsPage = (path = "/api/roster-imports?limit=20") => ({
  items: [],
  self: path,
  first: "/api/roster-imports?limit=20",
  prev: null,
  next: null,
  last: path,
})

describe("名单页 · 单条新增的 422 分支", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.query = { tab: "students" }
  })

  it("班级类型不符 422：弹窗保留、展示后端 detail、列表不按学号跳转", async () => {
    const searches: string[] = []
    const detail = "班级「算法选班A」的类型是 ELECTIVE，不能作为 ADMIN 归属"
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/classes", () => HttpResponse.json(classesPage)),
      http.get("/api/roster-students", ({ request }) => {
        searches.push(new URL(request.url).search)
        return HttpResponse.json(studentsPage())
      }),
      http.post("/api/roster-students", () => problemResponse(422, "UNPROCESSABLE", detail)),
    )

    const wrapper = mountPage()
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
    const before = searches.length
    await wrapper.find("[data-testid='roster-create-save']").trigger("click")

    await vi.waitFor(() => expect(wrapper.find("[data-testid='error-state']").exists()).toBe(true))
    expect(wrapper.find("[data-testid='error-state']").text()).toContain(detail)
    // 弹窗还在：可以改班级后再提交（不是关掉弹窗假装失败）。
    expect(wrapper.find("[data-testid='roster-create-student-id']").exists()).toBe(true)
    // 失败不触发「按学号定位新行」的列表查询。
    await Promise.resolve()
    expect(searches.slice(before).some((query) => query.includes("keyword="))).toBe(false)
    wrapper.unmount()
  })
})

describe("名单页 · 导入 422 的逐行错误与失败后刷新", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.query = { tab: "import" }
  })

  it("多行 422：逐行渲染行号与原因；回第 1 页并解开「只看成功」筛选", async () => {
    const detail = "文件 roster.xlsx：第 3 行：学号必须是 10 位数字；第 7 行：班级「2203 班」不存在"
    const logQueries: URLSearchParams[] = []
    server.use(
      http.get("/api/roster-imports", ({ request }) => {
        logQueries.push(new URL(request.url).searchParams)
        return HttpResponse.json(logsPage())
      }),
      http.post("/api/roster-imports", () => problemResponse(422, "UNPROCESSABLE", detail)),
    )

    routerState.query = { tab: "import", status: "SUCCEEDED" }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(logQueries.length).toBeGreaterThan(0))
    expect(logQueries[0]?.get("status")).toBe("SUCCEEDED")

    await pickFile(wrapper)
    await wrapper.find("[data-testid='upload-roster']").trigger("click")

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-import-errors']").exists()).toBe(true),
    )
    const issues = wrapper.get("[data-testid='roster-import-errors']")
    for (const expected of ["第 3 行", "学号必须是 10 位数字", "第 7 行", "2203 班"]) {
      expect(issues.text()).toContain(expected)
    }
    expect(issues.findAll("li").length).toBe(2)

    // 失败后回第 1 页：没有 cursor；同时把「只看成功」解开，失败日志才可见。
    await vi.waitFor(() => expect(logQueries.length).toBeGreaterThan(1))
    const refreshed = logQueries.at(-1)!
    expect(refreshed.get("cursor")).toBeNull()
    expect(refreshed.get("status")).toBeNull()
    wrapper.unmount()
  })
})
