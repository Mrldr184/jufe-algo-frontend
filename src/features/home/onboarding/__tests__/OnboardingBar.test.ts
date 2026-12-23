/**
 * 首页新手引导：无绑定 OJ 时出现、可关闭、关闭状态只在 localStorage；绑定态只读统一总览。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useAuthStore } from "@/shared/stores/auth"
import { ojOverview, pluginAuthorization, problemResponse } from "@/test/msw/handlers"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import OnboardingBar from "../OnboardingBar.vue"
import { ONBOARDING_DISMISSED_KEY } from "../useOnboarding"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRouter: () => ({ push }) }
})

const USER_ID = "01930000-0000-7000-8000-000000000101"

const seed = (role = "STUDENT"): void => {
  useAuthStore().setSession({
    user: {
      id: USER_ID,
      username: "s20230001",
      name: "张三",
      role: role as never,
      student_id: role === "STUDENT" ? "2202506853" : null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const boundOverview = () =>
  ojOverview({
    CODEFORCES: {
      bound: true,
      binding_state: "BOUND",
      account: {
        id: "01930000-0000-7000-8000-000000000501",
        username: "tourist",
        bound_at: "2026-12-01T02:00:00Z",
      },
      sync: {
        status: "SUCCEEDED",
        last_success_at: "2026-12-08T02:00:00Z",
        last_attempt_at: "2026-12-08T02:00:00Z",
        last_finished_at: "2026-12-08T02:00:10Z",
        pending_full_sync: false,
        needs_rebind: false,
      },
      submission_count: 120,
      actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
    },
  })

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("首页新手引导", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    push.mockClear()
  })

  it("无绑定 OJ 时显示三步引导，「去绑定」跳 /me/oj", async () => {
    seed()
    server.use(http.get("/api/oj/sync-overview", () => HttpResponse.json(ojOverview())))
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='home-onboarding-bind']").trigger("click")
    expect(push).toHaveBeenCalledWith("/me/oj")
    wrapper.unmount()
  })

  it("已绑定 OJ 时不显示", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(boundOverview())
      }),
    )
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() => expect(calls).toBe(1))
    await flush()
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("纯插件授权（bound=true）也算已绑定，不显示引导", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(
          ojOverview({
            LUOGU: {
              bound: true,
              binding_state: "BOUND",
              authorization: pluginAuthorization("LUOGU", "ACTIVE"),
              actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
            },
          }),
        )
      }),
    )
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() => expect(calls).toBe(1))
    await flush()
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("总览加载失败时不显示引导（状态未知，不误判为无绑定）", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return problemResponse(500, "INTERNAL", "同步总览暂时不可用")
      }),
    )
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() => expect(calls).toBe(1))
    await flush()
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("关闭后写入 localStorage，重挂不再显示也不再请求", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(ojOverview())
      }),
    )
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='home-onboarding-close']").trigger("click")
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    expect(localStorage.getItem(ONBOARDING_DISMISSED_KEY)).toBe("1")
    wrapper.unmount()

    const again = mount(OnboardingBar)
    await flush()
    expect(again.find("[data-testid='home-onboarding']").exists()).toBe(false)
    expect(calls).toBe(1)
    again.unmount()
  })

  it("已关闭标记或教师角色时不请求总览", async () => {
    seed()
    localStorage.setItem(ONBOARDING_DISMISSED_KEY, "1")
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(ojOverview())
      }),
    )
    const dismissed = mount(OnboardingBar)
    await flush()
    expect(calls).toBe(0)
    expect(dismissed.find("[data-testid='home-onboarding']").exists()).toBe(false)
    dismissed.unmount()

    localStorage.clear()
    seed("TEACHER")
    const teacher = mount(OnboardingBar)
    await flush()
    expect(calls).toBe(0)
    expect(teacher.find("[data-testid='home-onboarding']").exists()).toBe(false)
    teacher.unmount()
  })

  it("KeepAlive 回访：重新激活再拉总览并刷新可见性，首次挂载不重复请求", async () => {
    seed()
    let calls = 0
    let bound = false
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(bound ? boundOverview() : ojOverview())
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(OnboardingBar)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(true),
    )
    expect(calls).toBe(1)

    show.value = "other"
    await nextTick()
    bound = true
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false),
    )
    wrapper.unmount()
  })
})
