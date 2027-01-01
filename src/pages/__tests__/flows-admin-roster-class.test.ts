/**
 * 页面级 MSW 流程：名单上传→立即导入→日志可见；班级合并成功。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import AdminRosterPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"
import AdminClassesPage from "@/pages/admin/classes/AdminClassesPage.vue"
import { ADMIN_CLASS, ROSTER_IMPORT, json, pageLinks } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useRoute: () => ({ params: {}, query: { tab: "import" } }),
  }
})

const mountPage = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: {
          template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
        },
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

describe("名单上传→立即导入（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("上传后直接显示本次导入计数与日志行", async () => {
    let imported = false
    let form: FormData | null = null
    server.use(
      http.get("/api/roster-imports", () =>
        json({
          items: imported ? [ROSTER_IMPORT] : [],
          ...pageLinks("/api/roster-imports?limit=20"),
        }),
      ),
      http.post("/api/roster-imports", async ({ request }) => {
        form = await request.formData()
        imported = true
        return json(ROSTER_IMPORT, { status: 201 })
      }),
    )
    const wrapper = mountPage(AdminRosterPage)
    await vi.waitFor(() => expect(wrapper.find("[data-testid='table-empty']").exists()).toBe(true))

    const input = wrapper.find("[data-testid='roster-file']")
    const file = new File(["x"], "new-roster.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    Object.defineProperty(input.element, "files", { value: [file], configurable: true })
    await input.trigger("change")
    await wrapper.find("[data-testid='upload-roster']").trigger("click")

    await vi.waitFor(() => expect(form).toBeTruthy())
    expect(form?.get("kind")).toBe("ADMIN")
    expect(form?.get("source")).toBe("TEMPLATE")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='roster-import-result']").exists()).toBe(true),
    )
    expect(wrapper.get("[data-testid='import-inserted']").text()).toBe("2")
    await vi.waitFor(() => expect(wrapper.text()).toContain("rosters-2202.xlsx"))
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
    const movedMembers = 2
    server.use(
      http.get("/api/classes", () => {
        gets += 1
        return json({
          items: [ADMIN_CLASS, TARGET_CLASS],
          ...pageLinks("/api/classes?limit=20"),
        })
      }),
      http.post("/api/class-merges", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return json({
          source_class: ADMIN_CLASS,
          target_class: TARGET_CLASS,
          moved_members: movedMembers,
        })
      }),
    )
    const wrapper = mountPage(AdminClassesPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ADMIN_CLASS.name))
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
      expect(document.querySelector('[data-testid="merge-done"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="merge-done"]')?.textContent).toContain(
      String(movedMembers),
    )
    await vi.waitFor(() => expect(gets).toBeGreaterThan(before))
    wrapper.unmount()
  })
})
