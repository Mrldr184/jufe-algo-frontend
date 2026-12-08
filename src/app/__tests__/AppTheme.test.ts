/**
 * W6-06：App 壳的主题切换（四档循环 + data-theme 落地 + localStorage 记忆）。
 * 只断言用户可见结果：按钮文案、<html data-theme>、存储值。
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
    useRoute: () => ({ meta: { title: "主页" }, query: {}, params: {} }),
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

const themeButton = (wrapper: ReturnType<typeof mountApp>) => wrapper.find("button.theme-toggle")

describe("主题切换（W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    document.documentElement.removeAttribute("data-theme")
  })

  it("默认「系统」；每点一次按 系统→白天→夜间→酱菜红 循环，并落到 data-theme", async () => {
    const wrapper = mountApp()
    expect(themeButton(wrapper).text()).toBe("系统")
    expect(document.documentElement.getAttribute("data-theme")).toBe("light")

    await themeButton(wrapper).trigger("click")
    expect(themeButton(wrapper).text()).toBe("白天")
    expect(document.documentElement.getAttribute("data-theme")).toBe("light")
    expect(localStorage.getItem("theme")).toBe("light")

    await themeButton(wrapper).trigger("click")
    expect(themeButton(wrapper).text()).toBe("夜间")
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark")

    await themeButton(wrapper).trigger("click")
    expect(themeButton(wrapper).text()).toBe("酱菜红")
    expect(document.documentElement.getAttribute("data-theme")).toBe("jufe")

    await themeButton(wrapper).trigger("click")
    expect(themeButton(wrapper).text()).toBe("系统")
    wrapper.unmount()
  })

  it("已存酱菜红时挂载即生效（记忆上次选择）", () => {
    localStorage.setItem("theme", "jufe")
    const wrapper = mountApp()
    expect(themeButton(wrapper).text()).toBe("酱菜红")
    expect(document.documentElement.getAttribute("data-theme")).toBe("jufe")
    wrapper.unmount()
  })

  it("旧主题值 nordic 归一为夜间（老用户不会被切成无样式）", () => {
    localStorage.setItem("theme", "nordic")
    const wrapper = mountApp()
    expect(themeButton(wrapper).text()).toBe("夜间")
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark")
    wrapper.unmount()
  })
})
