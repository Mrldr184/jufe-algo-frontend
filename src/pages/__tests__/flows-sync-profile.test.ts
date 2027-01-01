/**
 * 页面级 MSW 流程：同步作业「重试」重新入队；本人资料保存成功。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminSyncJobsPage from "@/pages/admin/sync-jobs/AdminSyncJobsPage.vue"
import ProfilePage from "@/pages/me/ProfilePage.vue"
import { SYNC_JOB, SYNC_JOB_SUCCEEDED, USER_DETAIL, syncJobsPage } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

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

describe("同步作业重试（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("点失败/终态作业的「重试」→ POST kind=REBUILD + platform，并轮询到终态", async () => {
    const { useAuthStore: authStore } = await import("@/shared/stores/auth")
    const auth = authStore()
    auth.setSession({
      user: { ...USER_DETAIL, role: "ADMIN" } as never,
      csrf_token: "a".repeat(64),
      must_change_password: false,
    })
    let body: Record<string, unknown> | null = null
    let detailPolls = 0
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
      http.post("/api/sync-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(SYNC_JOB, { status: 202, headers: { "Retry-After": "1" } })
      }),
      http.get("/api/sync-jobs/:id", () => {
        detailPolls += 1
        return HttpResponse.json(SYNC_JOB_SUCCEEDED)
      }),
    )
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='job-retry']").length).toBeGreaterThan(0),
    )
    await wrapper.findAll("[data-testid='job-retry']")[0]!.trigger("click")

    await vi.waitFor(() => expect(body).toBeTruthy())
    expect(body).toMatchObject({ kind: "REBUILD", platform: "CODEFORCES" })
    await vi.waitFor(() => expect(detailPolls).toBeGreaterThanOrEqual(1))
    wrapper.unmount()
  })
})

describe("资料保存（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("改用户名提交 PATCH /api/users/{id}（只带 username），成功后输入框、auth store 与提示同步更新", async () => {
    const auth = useAuthStore()
    auth.setSession({
      user: {
        id: USER_DETAIL.id,
        username: USER_DETAIL.username,
        name: USER_DETAIL.name,
        role: "STUDENT",
        student_id: USER_DETAIL.student_id,
        avatar_url: "",
      },
      csrf_token: "a".repeat(64),
      must_change_password: false,
    })
    let body: Record<string, unknown> | null = null
    const toasts: string[] = []
    const onToast = (event: Event): void => {
      const detail = (event as CustomEvent<{ message: string }>).detail
      if (detail?.message) toasts.push(detail.message)
    }
    window.addEventListener("show-toast", onToast)
    server.use(
      http.get("/api/users/:id", () => HttpResponse.json(USER_DETAIL)),
      http.patch("/api/users/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...USER_DETAIL, username: "new_name" })
      }),
    )
    const wrapper = mountPage(ProfilePage)
    await vi.waitFor(() => expect(wrapper.find('input[name="username"]').exists()).toBe(true))
    await wrapper.find('input[name="username"]').setValue("new_name")
    await wrapper.get('[data-testid="profile-form"]').trigger("submit")

    await vi.waitFor(() => expect(body).toEqual({ username: "new_name" }))
    await vi.waitFor(() =>
      expect((wrapper.find('input[name="username"]').element as HTMLInputElement).value).toBe(
        "new_name",
      ),
    )
    expect(toasts.join(" ")).toContain("用户名已更新")
    expect(auth.user?.username).toBe("new_name")
    window.removeEventListener("show-toast", onToast)
    wrapper.unmount()
  })
})
