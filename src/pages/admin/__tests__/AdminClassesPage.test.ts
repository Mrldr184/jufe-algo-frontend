/**
 * W2-18：班级管理页（成功 / 失败 409 归档 / 校验新建 / 成员列表不含学号邮箱）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminClassesPage from "@/pages/admin/classes/AdminClassesPage.vue"
import { ADMIN_CLASS, classMembersPage, classesPage, problemResponse } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "AdminClasses" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminClassesPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

describe("班级管理页（W2-18）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：列出班级（名称/类型/状态/成员数）", async () => {
    server.use(http.get("/api/classes", () => HttpResponse.json(classesPage())))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    expect(wrapper.text()).toContain("行政班")
    expect(wrapper.text()).toContain("在用")
    expect(wrapper.text()).toContain("2")
    wrapper.unmount()
  })

  it("成功：成员列表只显示用户名/姓名/角色/状态，不含学号与邮箱", async () => {
    server.use(
      http.get("/api/classes", () => HttpResponse.json(classesPage())),
      http.get("/api/classes/:id/members", () => HttpResponse.json(classMembersPage())),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    await wrapper.find('[data-testid="members-class"]').trigger("click")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("s20230002"))
    expect(document.body.textContent ?? "").toContain("李四")
    expect(document.body.textContent ?? "").toContain("学生")

    // 《权限与可见性》：成员**表格**不含学号/邮箱列（副标题里的说明文字不算）
    const headers = Array.from(document.querySelectorAll('[data-testid="data-header"]')).map(
      (th) => th.textContent?.trim() ?? "",
    )
    expect(headers.length).toBeGreaterThan(0)
    expect(headers.join("|")).not.toContain("学号")
    expect(headers.join("|")).not.toContain("邮箱")
    // 也不应有学号值渲染出来（成员 fixture 的 student_id 为 null）
    const cells = Array.from(document.querySelectorAll('[data-testid="data-cell"]')).map(
      (td) => td.textContent?.trim() ?? "",
    )
    expect(cells.join("|")).not.toContain("2202506853")
    wrapper.unmount()
  })

  it("失败：归档有成员的班 409 → 展示 problem.detail（提示先转班/合并）", async () => {
    server.use(
      http.get("/api/classes", () => HttpResponse.json(classesPage())),
      http.delete("/api/classes/:id", () =>
        problemResponse(409, "FAILED_PRECONDITION", "班级仍有成员，请先转班或合并。"),
      ),
    )
    const toasts: string[] = []
    window.addEventListener("show-toast", (event) => {
      const detail = (event as CustomEvent<{ message: string }>).detail
      if (detail?.message) toasts.push(detail.message)
    })
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    await wrapper.find('[data-testid="archive-class"]').trigger("click")
    await vi.waitFor(() => expect(toasts.join(" ")).toContain("班级仍有成员"))
    wrapper.unmount()
  })

  it("校验：新建班级名称为空时就地拦截，不发请求", async () => {
    let posts = 0
    server.use(
      http.get("/api/classes", () => HttpResponse.json(classesPage())),
      http.post("/api/classes", () => {
        posts += 1
        return HttpResponse.json(ADMIN_CLASS, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    await wrapper.find('[data-testid="create-class"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="save-class"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="save-class"]') as HTMLButtonElement).click()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(posts).toBe(0)
    expect(document.body.textContent ?? "").toContain("班级名称不能为空")
    wrapper.unmount()
  })

  it("成功：新建班级后列表刷新", async () => {
    let posts = 0
    let gets = 0
    server.use(
      http.get("/api/classes", () => {
        gets += 1
        return HttpResponse.json(classesPage())
      }),
      http.post("/api/classes", () => {
        posts += 1
        return HttpResponse.json(ADMIN_CLASS, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    const before = gets
    await wrapper.find('[data-testid="create-class"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="class-name"]')).toBeTruthy(),
    )
    const input = document.querySelector('[data-testid="class-name"]') as HTMLInputElement
    input.value = "2301 班"
    input.dispatchEvent(new Event("input"))
    await new Promise((resolve) => setTimeout(resolve, 10))
    ;(document.querySelector('[data-testid="save-class"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(posts).toBe(1))
    await vi.waitFor(() => expect(gets).toBeGreaterThan(before))
    wrapper.unmount()
  })
})
