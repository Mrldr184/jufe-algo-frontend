/**
 * App 壳的主题切换（四档循环 + data-theme 落地 + localStorage 记忆）。
 * 主题入口在侧栏底部账号菜单里；这里只断言用户可见结果：菜单文案、<html data-theme>、存储值。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import App from "@/App.vue"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    RouterView: { template: "<div class='router-view-stub' />" },
    useRoute: () => ({ meta: { title: "主页" }, query: {}, params: {}, fullPath: "/" }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  }
})

const mountApp = () =>
  mount(App, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
        RouterView: { template: "<div class='router-view-stub' />" },
        "router-link": { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
        Footer: { template: "<footer class='footer-stub' />" },
      },
    },
  })

type Wrapper = ReturnType<typeof mountApp>

const openAccountMenu = async (wrapper: Wrapper): Promise<void> => {
  await wrapper.get('[data-testid="account-trigger"]').trigger("click")
}

const themeButton = (wrapper: Wrapper) => wrapper.get('[data-testid="account-theme"]')

describe("主题切换（W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    document.documentElement.removeAttribute("data-theme")
  })

  it("默认按系统偏好落到 light；四档循环落到 light→dark→jufe→light 并记忆", async () => {
    const wrapper = mountApp()
    expect(document.documentElement.getAttribute("data-theme")).toBe("light")

    await openAccountMenu(wrapper)
    await themeButton(wrapper).trigger("click")
    expect(document.documentElement.getAttribute("data-theme")).toBe("light")
    expect(localStorage.getItem("theme")).toBe("light")

    await themeButton(wrapper).trigger("click")
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark")
    expect(localStorage.getItem("theme")).toBe("dark")

    await themeButton(wrapper).trigger("click")
    expect(document.documentElement.getAttribute("data-theme")).toBe("jufe")
    expect(localStorage.getItem("theme")).toBe("jufe")

    await themeButton(wrapper).trigger("click")
    expect(document.documentElement.getAttribute("data-theme")).toBe("light")
    wrapper.unmount()
  })

  it("已存 jufe 时挂载即生效（记忆上次选择）", () => {
    localStorage.setItem("theme", "jufe")
    const wrapper = mountApp()
    expect(document.documentElement.getAttribute("data-theme")).toBe("jufe")
    wrapper.unmount()
  })

  it("旧主题值 nordic 归一为 dark（老用户不会被切成无样式）", () => {
    localStorage.setItem("theme", "nordic")
    const wrapper = mountApp()
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark")
    wrapper.unmount()
  })
})
