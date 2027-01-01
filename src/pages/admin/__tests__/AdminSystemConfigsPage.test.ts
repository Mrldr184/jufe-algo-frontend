/**
 * 后台「系统配置」页（列表不回显 value / 点 key 读取 / JSON 语法与形状校验 /
 * 二次确认后保存 / 422 字段错误 / 403 无权限）。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import AdminSystemConfigsPage from "@/pages/admin/system-configs/AdminSystemConfigsPage.vue"
import { problemResponse, json } from "@/test/msw/handlers"

const TEACHER_KEY = "register.invite_code.teacher"
const SALT = "a1b2c3d4"
/** 64 位十六进制（测试替身，不是真实邀请码哈希） */
const HASH = "0123456789abcdef".repeat(4)

/** 列表 fixture：契约上只有 key/updated_at/updated_by(+姓名/用户名)；故意多塞 value，验证 UI 不回显 */
const CONFIG_KEYS = [
  {
    key: TEACHER_KEY,
    updated_at: "2026-12-08T10:00:00Z",
    updated_by: "01930000-0000-7000-8000-000000000001",
    updated_by_name: "张三",
    updated_by_username: "zhangsan",
    value: { salt: SALT, hash: HASH },
  },
  { key: "export.max_rows", updated_at: "2026-12-07T10:00:00Z", updated_by: null },
]

const CONFIG_DETAIL = {
  key: TEACHER_KEY,
  value: { salt: SALT, hash: HASH },
  updated_at: "2026-12-08T10:00:00Z",
  updated_by: "01930000-0000-7000-8000-000000000001",
  updated_by_name: "张三",
  updated_by_username: "zhangsan",
}

const mountPage = () =>
  mount(AdminSystemConfigsPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' },
      },
    },
  })

const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const openTeacherEditor = async (
  wrapper: ReturnType<typeof mountPage>,
): Promise<HTMLTextAreaElement> => {
  const keys = wrapper.findAll('[data-testid="config-key"]')
  expect(keys.length).toBeGreaterThan(0)
  await keys[0]!.trigger("click")
  await vi.waitFor(() =>
    expect(document.querySelector('[data-testid="config-editor"]')).toBeTruthy(),
  )
  return document.querySelector('[data-testid="config-editor"]') as HTMLTextAreaElement
}

const setEditorValue = async (editor: HTMLTextAreaElement, value: string): Promise<void> => {
  editor.value = value
  editor.dispatchEvent(new Event("input"))
  await flush()
}

const clickSave = (): void => {
  const button = document.querySelector('[data-testid="config-save"]') as HTMLButtonElement | null
  expect(button).toBeTruthy()
  button!.click()
}

const fieldErrorText = (): string =>
  document.querySelector('[data-testid="config-field-error"]')?.textContent ?? ""

describe("后台系统配置页（W5 ADM/OPS）", () => {
  it("列表：展示 key/更新时间/修改者，且不回显任何 value（含 hash）", async () => {
    let singleGets = 0
    server.use(
      http.get("/api/system-configs", () => json(CONFIG_KEYS)),
      http.get("/api/system-configs/:key", () => {
        singleGets += 1
        return json(CONFIG_DETAIL)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(2))

    const rows = wrapper.findAll('[data-testid="data-row"]')
    expect(rows[0]!.text()).toContain(TEACHER_KEY)
    expect(rows[1]!.text()).toContain("export.max_rows")
    expect(rows[0]!.text()).toContain("2026-12-08 18:00:00")
    expect(rows[0]!.text()).toContain("@zhangsan")
    expect(wrapper.text()).not.toContain("01930000-0000-7000-8000-000000000001")
    expect(rows[0]!.find('[title*="01930000-0000-7000-8000-000000000001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sensitive-note"]').exists()).toBe(true)

    // 列表阶段不请求单键；即使后端多塞了 value，DOM 里也不能出现 salt/hash
    expect(singleGets).toBe(0)
    expect(document.body.textContent ?? "").not.toContain(HASH)
    expect(document.body.textContent ?? "").not.toContain(SALT)
    wrapper.unmount()
  })

  it("点 key：GET 单键并在 JSON 编辑器回填 value", async () => {
    let singleGets = 0
    server.use(
      http.get("/api/system-configs", () => json(CONFIG_KEYS)),
      http.get("/api/system-configs/:key", () => {
        singleGets += 1
        return json(CONFIG_DETAIL)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEACHER_KEY))

    const editor = await openTeacherEditor(wrapper)
    expect(singleGets).toBe(1)
    expect(editor.value).toContain('"salt"')
    expect(editor.value).toContain(HASH)
    expect(document.querySelector('[data-testid="config-updater"]')?.textContent).toContain(
      "@zhangsan",
    )
    expect(document.querySelector('[role="dialog"]')?.textContent ?? "").not.toContain(
      "01930000-0000-7000-8000-000000000001",
    )
    wrapper.unmount()
  })

  it("JSON 语法错误：就地拦下，不弹确认、不发 PATCH", async () => {
    let patches = 0
    server.use(
      http.get("/api/system-configs", () => json(CONFIG_KEYS)),
      http.get("/api/system-configs/:key", () => json(CONFIG_DETAIL)),
      http.patch("/api/system-configs/:key", () => {
        patches += 1
        return json({
          key: TEACHER_KEY,
          value: {},
          updated_at: "2026-12-08T11:00:00Z",
        })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEACHER_KEY))

    const editor = await openTeacherEditor(wrapper)
    await setEditorValue(editor, "{broken")
    clickSave()

    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="config-field-error"]')).toBeTruthy(),
    )
    expect(fieldErrorText().trim().length).toBeGreaterThan(0)
    expect(patches).toBe(0)
    expect(document.querySelector('[data-testid="confirm-ok"]')).toBeNull()
    wrapper.unmount()
  })

  it("教师邀请码形状校验：salt 非偶数长度时拦下，不发 PATCH", async () => {
    let patches = 0
    server.use(
      http.get("/api/system-configs", () => json(CONFIG_KEYS)),
      http.get("/api/system-configs/:key", () => json(CONFIG_DETAIL)),
      http.patch("/api/system-configs/:key", () => {
        patches += 1
        return json({
          key: TEACHER_KEY,
          value: {},
          updated_at: "2026-12-08T11:00:00Z",
        })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEACHER_KEY))

    const editor = await openTeacherEditor(wrapper)
    await setEditorValue(editor, JSON.stringify({ salt: "abc", hash: HASH }))
    clickSave()

    await vi.waitFor(() => expect(fieldErrorText()).toContain("salt"))
    expect(patches).toBe(0)
    wrapper.unmount()
  })

  it("保存成功：二次确认后 PATCH，toast 提示并刷新列表", async () => {
    let gets = 0
    let patches = 0
    server.use(
      http.get("/api/system-configs", () => {
        gets += 1
        return json(CONFIG_KEYS)
      }),
      http.get("/api/system-configs/:key", () => json(CONFIG_DETAIL)),
      http.patch("/api/system-configs/:key", async ({ request }) => {
        patches += 1
        const body = (await request.json()) as { value: Record<string, unknown> }
        return json({
          key: TEACHER_KEY,
          value: body.value,
          updated_at: "2026-12-08T11:00:00Z",
        })
      }),
    )

    const toasts: string[] = []
    const toastHandler = (event: Event): void => {
      const detail = (event as CustomEvent<{ message?: string }>).detail
      if (detail?.message) toasts.push(detail.message)
    }
    window.addEventListener("show-toast", toastHandler)

    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEACHER_KEY))
    const listGets = gets

    const editor = await openTeacherEditor(wrapper)
    await setEditorValue(editor, JSON.stringify({ salt: SALT, hash: HASH }))
    clickSave()

    // 保存前必须二次确认；确认前不发请求
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    expect(patches).toBe(0)
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()

    await vi.waitFor(() => expect(patches).toBe(1))
    await vi.waitFor(() => expect(toasts.length).toBeGreaterThan(0))
    expect(toasts.join(" ").trim().length).toBeGreaterThan(0)
    await vi.waitFor(() => expect(gets).toBeGreaterThan(listGets))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="config-editor"]')).toBeNull(),
    )
    wrapper.unmount()
    window.removeEventListener("show-toast", toastHandler)
  })

  it("422：映射到配置值字段错误（抽屉保持打开，不报成功）", async () => {
    let patches = 0
    server.use(
      http.get("/api/system-configs", () => json(CONFIG_KEYS)),
      http.get("/api/system-configs/:key", () => json(CONFIG_DETAIL)),
      http.patch("/api/system-configs/:key", () => {
        patches += 1
        return problemResponse(
          422,
          "UNPROCESSABLE",
          "教师邀请码结构不合法：hash 必须为 64 位十六进制。",
        )
      }),
    )
    const toasts: string[] = []
    const toastHandler = (event: Event): void => {
      const detail = (event as CustomEvent<{ message?: string }>).detail
      if (detail?.message) toasts.push(detail.message)
    }
    window.addEventListener("show-toast", toastHandler)

    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEACHER_KEY))

    const editor = await openTeacherEditor(wrapper)
    // 形状能通过前端校验（64 位十六进制），但对不上真实邀请码 -> 后端 422
    await setEditorValue(editor, JSON.stringify({ salt: SALT, hash: "f".repeat(64) }))
    clickSave()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()

    await vi.waitFor(() => expect(patches).toBe(1))
    await vi.waitFor(() => expect(fieldErrorText().trim().length).toBeGreaterThan(0))
    expect(document.querySelector('[data-testid="config-field-error"]')).toBeTruthy()
    expect(document.querySelector('[data-testid="config-editor"]')).toBeTruthy()
    expect(toasts).toHaveLength(0)
    wrapper.unmount()
    window.removeEventListener("show-toast", toastHandler)
  })

  it("403：按「无权限」五态呈现", async () => {
    server.use(
      http.get("/api/system-configs", () =>
        problemResponse(403, "FORBIDDEN", "只有管理员可以查看系统配置。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.findAll('[data-testid="config-key"]')).toHaveLength(0)
    wrapper.unmount()
  })
})
