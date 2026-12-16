/**
 * 首页新手引导：无绑定 OJ 时出现、可关闭、关闭状态只在 localStorage。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useAuthStore } from "@/shared/stores/auth"
import { PLUGIN_AUTHORIZATIONS, problemResponse } from "@/test/msw/handlers"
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

const account = {
  id: "01930000-0000-7000-8000-000000000501",
  platform: "CODEFORCES",
  username: "tourist",
  binding_version: 1,
  bound_at: "2026-12-01T02:00:00Z",
  mode: "SERVER",
  status: "SUCCEEDED",
  pending_full_sync: false,
  last_success_at: "2026-12-08T02:00:00Z",
  last_fetched_count: 120,
  consecutive_failure: 0,
}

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
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json({ items: [] })),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
    )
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
      http.get("/api/oj-accounts", () => {
        calls += 1
        return HttpResponse.json({ items: [account] })
      }),
    )
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() => expect(calls).toBe(1))
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("联合口径：只有插件授权、没有服务端绑定时不显示引导", async () => {
    seed()
    let pluginCalls = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json({ items: [] })),
      http.get("/api/plugin-authorizations", () => {
        pluginCalls += 1
        return HttpResponse.json({ items: [PLUGIN_AUTHORIZATIONS.items[0]] })
      }),
    )
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() => expect(pluginCalls).toBe(1))
    await flush()
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("授权列表加载失败时不显示引导（状态未知，不误判为无绑定）", async () => {
    seed()
    let pluginCalls = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json({ items: [] })),
      http.get("/api/plugin-authorizations", () => {
        pluginCalls += 1
        return problemResponse(500, "INTERNAL", "授权服务暂时不可用")
      }),
    )
    const wrapper = mount(OnboardingBar)
    await vi.waitFor(() => expect(pluginCalls).toBe(1))
    await flush()
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("关闭后写入 localStorage，重挂不再显示也不再请求", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/oj-accounts", () => {
        calls += 1
        return HttpResponse.json({ items: [] })
      }),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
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

  it("已关闭标记时不再请求 OJ 绑定列表", async () => {
    seed()
    localStorage.setItem(ONBOARDING_DISMISSED_KEY, "1")
    let calls = 0
    server.use(
      http.get("/api/oj-accounts", () => {
        calls += 1
        return HttpResponse.json({ items: [] })
      }),
    )
    const wrapper = mount(OnboardingBar)
    await flush()
    expect(calls).toBe(0)
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("教师不能绑定 OJ，不显示引导也不请求", async () => {
    seed("TEACHER")
    let calls = 0
    server.use(
      http.get("/api/oj-accounts", () => {
        calls += 1
        return HttpResponse.json({ items: [] })
      }),
    )
    const wrapper = mount(OnboardingBar)
    await flush()
    expect(calls).toBe(0)
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("KeepAlive 回访：重新激活再拉绑定态并刷新引导可见性，首次挂载不重复请求", async () => {
    seed()
    let ojCalls = 0
    let pluginCalls = 0
    let bound = false
    server.use(
      http.get("/api/oj-accounts", () => {
        ojCalls += 1
        return HttpResponse.json({ items: bound ? [account] : [] })
      }),
      http.get("/api/plugin-authorizations", () => {
        pluginCalls += 1
        return HttpResponse.json({ items: [] })
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(OnboardingBar)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(true),
    )
    // 首次挂载 onActivated 被跳过：每个接口只请求一次
    expect(ojCalls).toBe(1)
    expect(pluginCalls).toBe(1)

    show.value = "other"
    await nextTick()
    bound = true
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(ojCalls).toBe(2))
    await vi.waitFor(() => expect(pluginCalls).toBe(2))
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false),
    )
    wrapper.unmount()
  })
})
