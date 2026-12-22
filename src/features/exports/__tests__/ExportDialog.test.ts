/**
 * W5-11：导出弹窗（422 字段级提示 / Idempotency-Key 失败重试复用 / 班级目标 / 429）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { ADMIN_CLASS, classesPage, problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import ExportDialog from "../ExportDialog.vue"
import type { ExportJob } from "../api"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { path: "/rank", name: "Rank" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const createdJob: ExportJob = {
  id: "01930000-0000-7000-8000-0000000e0009",
  target_type: "USER",
  target_id: null,
  format: "CSV",
  package_format: "SINGLE_FILE",
  status: "QUEUED",
  rows: 0,
  students: 0,
  bytes: 0,
  error_code: null,
  created_at: "2026-12-08T03:00:00Z",
  finished_at: null,
  expires_at: null,
  downloadable: false,
}

const seed = (role: "STUDENT" | "ADMIN") => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "dev_user",
      name: "开发用户",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const mountDialog = () =>
  mount(ExportDialog, {
    props: { open: true },
    attachTo: document.body,
    global: { stubs: { "font-awesome-icon": true } },
  })

const submitButton = (): HTMLButtonElement =>
  document.querySelector('[data-testid="export-submit"]') as HTMLButtonElement

describe("导出弹窗（W5-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("422 目标非法：字段级提示，且请求体是 USER 本人导出", async () => {
    seed("STUDENT")
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return problemResponse(422, "UNPROCESSABLE", "导出目标不合法，需重新选择。")
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="target-error"]')?.textContent ?? "").toContain(
        "导出目标不合法",
      ),
    )
    expect(body).toMatchObject({ target_type: "USER", format: "CSV" })
    expect(body).not.toHaveProperty("target_id")
    wrapper.unmount()
  })

  it("Idempotency-Key：409 失败后重试复用同一个键；成功后触发 close/created", async () => {
    seed("STUDENT")
    const keys: string[] = []
    let calls = 0
    server.use(
      http.post("/api/export-jobs", ({ request }) => {
        keys.push(request.headers.get("idempotency-key") ?? "")
        calls += 1
        if (calls === 1) {
          return problemResponse(409, "FAILED_PRECONDITION", "已有进行中的导出任务，请等待其完成。")
        }
        return HttpResponse.json(createdJob, {
          status: 202,
          headers: { Location: "/api/export-jobs/" + createdJob.id, "Retry-After": "5" },
        })
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("已有进行中的导出任务"),
    )
    expect(document.querySelector('[data-testid="go-exports"]')).toBeTruthy()

    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(calls).toBe(2)
    expect(keys[0]).toBeTruthy()
    expect(keys[0]).toBe(keys[1])
    expect(keys[0]).toMatch(/^[A-Za-z0-9._:-]{8,128}$/)
    expect(wrapper.emitted("created")?.[0]?.[0]).toMatchObject({ id: createdJob.id })
    wrapper.unmount()
  })

  it("429：提示每小时限流并按 Retry-After 给出稍后再试时间", async () => {
    seed("STUDENT")
    server.use(
      http.post("/api/export-jobs", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Rate limited",
            status: 429,
            detail: "导出请求过于频繁。",
            code: "RATE_LIMITED",
            trace_id: "trace-429",
          },
          {
            status: 429,
            headers: { "content-type": "application/problem+json", "retry-after": "120" },
          },
        ),
      ),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="form-error"]')?.textContent ?? "").toContain(
        "本小时导出次数已达上限",
      ),
    )
    expect(document.querySelector('[data-testid="form-error"]')?.textContent ?? "").toContain("120")
    wrapper.unmount()
  })

  it("预填选项：平台与「仅 AC」按调用方筛选带入，提交体随之为 platforms + only_ac", async () => {
    seed("STUDENT")
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(createdJob, {
          status: 202,
          headers: { Location: "/api/export-jobs/" + createdJob.id, "Retry-After": "5" },
        })
      }),
    )
    const wrapper = mount(ExportDialog, {
      props: {
        open: true,
        defaultTargetType: "USER",
        defaultOptions: { platforms: ["LUOGU"], onlyAc: true },
      },
      attachTo: document.body,
      global: { stubs: { "font-awesome-icon": true } },
    })
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    expect(
      (document.querySelector('input[type="checkbox"][value="LUOGU"]') as HTMLInputElement).checked,
    ).toBe(true)
    expect((document.querySelector('[data-testid="only-ac"]') as HTMLInputElement).checked).toBe(
      true,
    )

    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(body).toMatchObject({
      target_type: "USER",
      options: { only_ac: true, platforms: ["LUOGU"] },
    })
    wrapper.unmount()
  })

  it("班级目标：下拉可选并提交 target_id（TEAM/TASK 已启用，不再是禁用项）", async () => {
    seed("ADMIN")
    let body: Record<string, unknown> | null = null
    server.use(
      http.get("/api/classes", () => HttpResponse.json(classesPage())),
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...createdJob, target_type: "CLASS", target_id: ADMIN_CLASS.id },
          { status: 202, headers: { "Retry-After": "5" } },
        )
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-target-type"]')).toBeTruthy(),
    )
    const targetSelect = document.querySelector(
      '[data-testid="export-target-type"]',
    ) as HTMLSelectElement
    const disabledValues = Array.from(targetSelect.options)
      .filter((option) => option.disabled)
      .map((option) => option.value)
    expect(disabledValues).not.toContain("TEAM")
    expect(disabledValues).not.toContain("TASK")

    targetSelect.value = "CLASS"
    targetSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-class"]')?.textContent ?? "").toContain(
        "2202 班",
      ),
    )
    const classSelect = document.querySelector('[data-testid="export-class"]') as HTMLSelectElement
    classSelect.value = ADMIN_CLASS.id
    classSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(body).toMatchObject({ target_type: "CLASS", target_id: ADMIN_CLASS.id })
    expect(wrapper.emitted("created")?.[0]?.[0]).toMatchObject({ target_type: "CLASS" })
    wrapper.unmount()
  })

  it("班级目标：自动沿 next 收集后续页，可选并提交末页班级", async () => {
    seed("ADMIN")
    const second = {
      ...ADMIN_CLASS,
      id: "01930000-0000-7000-8000-000000000302",
      type: "ELECTIVE",
      name: "后续页选课班",
    }
    const seen: URL[] = []
    let body: Record<string, unknown> | null = null
    server.use(
      http.get("/api/classes", ({ request }) => {
        const url = new URL(request.url)
        seen.push(url)
        if (url.searchParams.get("cursor") === "export-class-p2") {
          return HttpResponse.json({ ...classesPage(), items: [second], next: null })
        }
        return HttpResponse.json({
          ...classesPage(),
          next: "/api/classes?limit=100&cursor=export-class-p2",
        })
      }),
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...createdJob, target_type: "CLASS", target_id: second.id },
          { status: 202, headers: { "Retry-After": "5" } },
        )
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-target-type"]')).toBeTruthy(),
    )
    const targetSelect = document.querySelector(
      '[data-testid="export-target-type"]',
    ) as HTMLSelectElement
    targetSelect.value = "CLASS"
    targetSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-class"]')?.textContent ?? "").toContain(
        "后续页选课班",
      ),
    )
    expect(seen.map((url) => url.searchParams.get("cursor"))).toEqual([null, "export-class-p2"])
    expect(seen.every((url) => url.searchParams.get("limit") === "100")).toBe(true)
    expect(document.querySelector('[data-testid="class-error"]')).toBeNull()
    const classSelect = document.querySelector('[data-testid="export-class"]') as HTMLSelectElement
    expect(Array.from(classSelect.options).map((option) => option.value)).toContain(second.id)
    classSelect.value = second.id
    classSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(body).toMatchObject({ target_type: "CLASS", target_id: second.id })
    wrapper.unmount()
  })
  it("团队目标：GET /api/teams 选择器 + 提交 target_type=TEAM/target_id", async () => {
    seed("ADMIN")
    let body: Record<string, unknown> | null = null
    server.use(
      http.get("/api/teams", () =>
        HttpResponse.json({
          items: [
            {
              id: "01930000-0000-7000-8000-000000000801",
              name: "AC 自动机",
              status: "ACTIVE",
              leader_id: "01930000-0000-7000-8000-000000000101",
              member_count: 3,
              created_at: "2026-12-01T00:00:00Z",
              updated_at: "2026-12-08T00:00:00Z",
            },
          ],
          self: "/api/teams?limit=50",
          first: "/api/teams?limit=50",
          prev: null,
          next: null,
          last: "/api/teams?limit=50",
        }),
      ),
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...createdJob, target_type: "TEAM", target_id: "01930000-0000-7000-8000-000000000801" },
          { status: 202, headers: { "Retry-After": "5" } },
        )
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-target-type"]')).toBeTruthy(),
    )
    const targetSelect = document.querySelector(
      '[data-testid="export-target-type"]',
    ) as HTMLSelectElement
    targetSelect.value = "TEAM"
    targetSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-team"]')?.textContent ?? "").toContain(
        "AC 自动机",
      ),
    )
    const teamSelect = document.querySelector('[data-testid="export-team"]') as HTMLSelectElement
    teamSelect.value = "01930000-0000-7000-8000-000000000801"
    teamSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(body).toMatchObject({
      target_type: "TEAM",
      target_id: "01930000-0000-7000-8000-000000000801",
    })
    wrapper.unmount()
  })

  it("任务目标：GET /api/tasks 选择器 + 提交 target_type=TASK；列表 403 → 错误态可重试", async () => {
    seed("ADMIN")
    let body: Record<string, unknown> | null = null
    let forbidden = true
    server.use(
      http.get("/api/tasks", () => {
        if (forbidden) return problemResponse(403, "PERMISSION_DENIED", "无权限读取任务")
        return HttpResponse.json({
          items: [
            {
              id: "01930000-0000-7000-8000-000000000901",
              title: "冬季集训第一周",
              description: "",
              creator_id: "01930000-0000-7000-8000-000000000102",
              creator_role: "TEACHER",
              start_at: "2026-12-01T00:00:00Z",
              due_at: "2026-12-20T23:59:59Z",
              status: "ACTIVE",
              created_at: "2026-12-01T00:00:00Z",
              updated_at: "2026-12-08T00:00:00Z",
              archived_at: null,
              targets: [],
              items: [],
              item_count: 3,
              my_completed: null,
            },
          ],
          self: "/api/tasks?limit=50&status=ALL",
          first: "/api/tasks?limit=50&status=ALL",
          prev: null,
          next: null,
          last: "/api/tasks?limit=50&status=ALL",
          data_synced_at: "2026-12-09T01:20:00Z",
        })
      }),
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...createdJob, target_type: "TASK", target_id: "01930000-0000-7000-8000-000000000901" },
          { status: 202, headers: { "Retry-After": "5" } },
        )
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-target-type"]')).toBeTruthy(),
    )
    const targetSelect = document.querySelector(
      '[data-testid="export-target-type"]',
    ) as HTMLSelectElement
    targetSelect.value = "TASK"
    targetSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="task-error"]')?.textContent ?? "").toContain(
        "无权限读取任务",
      ),
    )
    expect(document.querySelector('[data-testid="task-retry"]')).toBeTruthy()
    forbidden = false
    ;(document.querySelector('[data-testid="task-retry"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-task"]')?.textContent ?? "").toContain(
        "冬季集训第一周",
      ),
    )
    const taskSelect = document.querySelector('[data-testid="export-task"]') as HTMLSelectElement
    taskSelect.value = "01930000-0000-7000-8000-000000000901"
    taskSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(body).toMatchObject({
      target_type: "TASK",
      target_id: "01930000-0000-7000-8000-000000000901",
    })
    wrapper.unmount()
  })
})
