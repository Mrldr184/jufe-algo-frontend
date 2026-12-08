/**
 * W6-01：注册页 Tab 与 ?tab= 深链。
 * - 默认 / 未知取值 → 学生认领；?tab=teacher → 教师邀请码。
 * - 切换 Tab 走 replace（不堆历史）；同页仅 query 变化也要跟随（认领页点深链的场景）。
 */
import { describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter, type Router } from "vue-router"
import RegisterPage from "../RegisterPage.vue"

const makeRouter = async (url: string): Promise<Router> => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/register", name: "Register", component: RegisterPage },
      // 表单内的 /login 链接需要可解析，避免 RouterLink 打 "No match" 警告。
      { path: "/login", name: "Login", component: { template: "<div />" } },
    ],
  })
  await router.push(url)
  await router.isReady()
  return router
}

const mountPage = (router: Router) => mount(RegisterPage, { global: { plugins: [router] } })

const tabButtons = (wrapper: ReturnType<typeof mountPage>) => wrapper.findAll('button[role="tab"]')

describe("注册页 Tab（W6-01）", () => {
  it("默认渲染学生认领表单", async () => {
    const router = await makeRouter("/register")
    const wrapper = mountPage(router)
    expect(wrapper.find('input[name="student_no"]').exists()).toBe(true)
    expect(wrapper.find('input[name="invite_code"]').exists()).toBe(false)
    expect(tabButtons(wrapper)[0]?.attributes("aria-selected")).toBe("true")
    wrapper.unmount()
  })

  it("?tab=teacher 深链直接渲染教师邀请码表单", async () => {
    const router = await makeRouter("/register?tab=teacher")
    const wrapper = mountPage(router)
    expect(wrapper.find('input[name="invite_code"]').exists()).toBe(true)
    expect(wrapper.find('input[name="student_no"]').exists()).toBe(false)
    expect(tabButtons(wrapper)[1]?.attributes("aria-selected")).toBe("true")
    wrapper.unmount()
  })

  it("?tab=claim 等其余取值回落学生认领", async () => {
    const router = await makeRouter("/register?tab=claim")
    const wrapper = mountPage(router)
    expect(wrapper.find('input[name="student_no"]').exists()).toBe(true)
    expect(wrapper.find('input[name="invite_code"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("切换 Tab 用 replace 同步 query，且不走 push", async () => {
    const router = await makeRouter("/register")
    const push = vi.spyOn(router, "push")
    const replace = vi.spyOn(router, "replace")
    const wrapper = mountPage(router)

    await tabButtons(wrapper)[1]?.trigger("click")
    await flushPromises()

    expect(router.currentRoute.value.query.tab).toBe("teacher")
    expect(replace).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
    expect(wrapper.find('input[name="invite_code"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("同页仅 query 变化（认领页点深链）也切到教师 Tab", async () => {
    const router = await makeRouter("/register")
    const wrapper = mountPage(router)
    await router.push("/register?tab=teacher")
    await flushPromises()
    expect(wrapper.find('input[name="invite_code"]').exists()).toBe(true)
    expect(wrapper.find('input[name="student_no"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
