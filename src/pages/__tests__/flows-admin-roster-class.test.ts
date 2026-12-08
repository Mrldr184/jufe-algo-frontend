/**
 * W6-06 页面级 MSW 流程：名单上传→diff 预览→提交成功；班级合并成功。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminRosterPage from "@/pages/admin/roster/AdminRosterPage.vue"
import AdminClassesPage from "@/pages/admin/classes/AdminClassesPage.vue"
import { ADMIN_CLASS, ROSTER_BATCH } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  }
})

const mountPage = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const TARGET_CLASS = {
  ...ADMIN_CLASS,
  id: "01930000-0000-7000-8000-000000000304",
  name: "2201 班",
  member_count: 5,
}

describe("名单上传→diff→提交（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("上传生成预览（还没写库）→ 确认提交后状态变已提交", async () => {
    let current = ROSTER_BATCH as Record<string, unknown>
    let uploads = 0
    let commitBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/roster-imports", () =>
        HttpResponse.json({
          items: [current],
          self: "/api/roster-imports?limit=20",
          first: "/api/roster-imports?limit=20",
          prev: null,
          next: null,
          last: "/api/roster-imports?limit=20",
        }),
      ),
      http.post("/api/roster-imports", () => {
        uploads += 1
        return HttpResponse.json(ROSTER_BATCH, { status: 201 })
      }),
      http.patch("/api/roster-imports/:id", async ({ request }) => {
        commitBody = (await request.json()) as Record<string, unknown>
        current = { ...ROSTER_BATCH, status: "COMMITTED", committed_at: "2026-12-08T08:20:00Z" }
        return HttpResponse.json(current)
      }),
    )
    const wrapper = mountPage(AdminRosterPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("rosters-2202.xlsx"))

    const input = wrapper.find("[data-testid='roster-file']")
    const file = new File(["x"], "new-roster.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    Object.defineProperty(input.element, "files", { value: [file], configurable: true })
    await input.trigger("change")
    await wrapper.find("[data-testid='upload-roster']").trigger("click")

    await vi.waitFor(() => expect(uploads).toBe(1))
    await vi.waitFor(() => expect(wrapper.text()).toContain("还没有写库"))
    expect(wrapper.text()).toContain("不会被移除")

    await wrapper.find("[data-testid='commit-roster']").trigger("click")
    await vi.waitFor(() => expect(commitBody).toEqual({ status: "COMMITTED" }))
    await vi.waitFor(() => expect(wrapper.text()).toContain("该批次已提交"))
    expect(wrapper.text()).not.toContain("还没有写库")
    wrapper.unmount()
  })
})

describe("班级合并（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("选源班/目标班后提交：POST 带两个 ID，成功提示迁移人数并刷新列表", async () => {
    let gets = 0
    let body: Record<string, unknown> | null = null
    server.use(
      http.get("/api/classes", () => {
        gets += 1
        return HttpResponse.json({
          items: [ADMIN_CLASS, TARGET_CLASS],
          self: "/api/classes?limit=20",
          first: "/api/classes?limit=20",
          prev: null,
          next: null,
          last: "/api/classes?limit=20",
        })
      }),
      http.post("/api/class-merges", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          source_class: ADMIN_CLASS,
          target_class: TARGET_CLASS,
          moved_members: 2,
        })
      }),
    )
    const wrapper = mountPage(AdminClassesPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    const before = gets

    await wrapper.find("[data-testid='merge-class']").trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid='merge-source']")).toBeTruthy(),
    )
    const source = document.querySelector("[data-testid='merge-source']") as HTMLSelectElement
    source.value = ADMIN_CLASS.id
    source.dispatchEvent(new Event("change"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    const target = document.querySelector("[data-testid='merge-target']") as HTMLSelectElement
    target.value = TARGET_CLASS.id
    target.dispatchEvent(new Event("change"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    ;(document.querySelector("[data-testid='confirm-merge']") as HTMLButtonElement).dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    )

    await vi.waitFor(() =>
      expect(body).toEqual({
        source_class_id: ADMIN_CLASS.id,
        target_class_id: TARGET_CLASS.id,
      }),
    )
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("已合并，迁移 2 名成员"),
    )
    await vi.waitFor(() => expect(gets).toBeGreaterThan(before))
    wrapper.unmount()
  })
})
