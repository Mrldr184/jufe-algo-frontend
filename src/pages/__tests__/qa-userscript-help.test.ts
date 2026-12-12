/**
 * 独立验证（t6）：插件安装说明页只保留一条必需的安装路径。
 *
 * 依据：页面自己的口径（P09）——「只留一条可点路径：装扩展 → 装脚本 → 去 OJ 授权同步」，
 * 并明确不提供备用下载链接、不把人引去绑定页、不展示版本/协议/实现细节。
 * 断言只写用户可观察的结果：几个步骤、先后顺序、可点的入口、有没有被删掉的干扰入口。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import UserscriptHelpPage from "@/pages/userscript-help/UserscriptHelpPage.vue"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const mountPage = () => mount(UserscriptHelpPage, { attachTo: document.body })

describe("插件安装说明（qa：只剩必需入口 + 三步顺序）", () => {
  it("三步按顺序：安装篡改猴 → 安装同步脚本 → 去洛谷 / QOJ 授权并同步", () => {
    const wrapper = mountPage()
    const steps = wrapper.findAll('[data-testid^="userscript-step-"]')
    expect(steps.map((step) => step.attributes("data-testid"))).toEqual([
      "userscript-step-1",
      "userscript-step-2",
      "userscript-step-3",
    ])

    const headings = steps.map((step) => step.find("h3").text())
    expect(headings[0]).toContain("安装篡改猴")
    expect(headings[1]).toContain("安装同步脚本")
    expect(headings[2]).toContain("洛谷")
    expect(headings[2]).toContain("QOJ")
    expect(headings[2]).toContain("授权")

    // 第 3 步的点击顺序必须与真实面板一致：连接 → 授权页发起 → 自动同步（不再让人点「开始同步」）
    const step3 = steps[2]!.text()
    const positions = ["连接 JUFE Algo", "发起授权", "自动开始同步"].map((keyword) =>
      step3.indexOf(keyword),
    )
    expect(positions.every((index) => index >= 0)).toBe(true)
    expect([...positions].sort((left, right) => left - right)).toEqual(positions)
    wrapper.unmount()
  })

  it("页面标题与范围说明：只有洛谷 / QOJ 需要插件，其他 OJ 不用装", () => {
    const wrapper = mountPage()
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toBe("插件安装说明")

    const scope = wrapper.get('[data-testid="userscript-scope"]').text()
    expect(scope).toContain("洛谷")
    expect(scope).toContain("QOJ")
    expect(scope).toContain("不用装插件")
    wrapper.unmount()
  })

  it("只剩两处必需外链（扩展商店），不再有备用安装 / 绑定页入口", () => {
    const wrapper = mountPage()
    const anchors = wrapper.findAll("a")
    const hrefs = anchors.map((anchor) => anchor.attributes("href") ?? "")

    // 两处都必须能在浏览器里点开（Chrome / Edge 商店），且都是安全的新窗口打开
    expect(hrefs).toHaveLength(2)
    expect(hrefs.some((href) => href.includes("chromewebstore.google.com"))).toBe(true)
    expect(hrefs.some((href) => href.includes("microsoftedge.microsoft.com"))).toBe(true)
    for (const anchor of anchors) {
      expect(anchor.attributes("target")).toBe("_blank")
      expect(anchor.attributes("rel") ?? "").toContain("noopener")
    }
    // 不再有站内跳转（绑定页）与脚本直链（脚本由按钮触发安装）
    expect(hrefs.every((href) => href.startsWith("https://"))).toBe(true)
    expect(hrefs.some((href) => href.endsWith(".user.js"))).toBe(false)
    wrapper.unmount()
  })

  it("不再出现被删除的干扰入口与实现细节", () => {
    const wrapper = mountPage()
    const text = wrapper.text()
    for (const removed of [
      "备用下载",
      "手动下载",
      "复制链接",
      "绑定页",
      "/me/oj",
      "版本号",
      "协议",
      "GitHub",
    ]) {
      expect(text).not.toContain(removed)
    }
    wrapper.unmount()
  })

  it("安装按钮是唯一的脚本入口：点一次只打开一次脚本安装地址", async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    const wrapper = mountPage()
    const installButtons = wrapper.findAll('[data-testid="userscript-install"]')
    expect(installButtons).toHaveLength(1)

    await installButtons[0]!.trigger("click")
    expect(clickSpy).toHaveBeenCalledTimes(1)

    const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement
    const href = String(anchor.getAttribute("href") ?? anchor.href)
    expect(href.endsWith("/userscript/jufe-algo-sync.user.js")).toBe(true)
    expect(anchor.rel).toBe("noopener")
    wrapper.unmount()
    clickSpy.mockRestore()
  })

  it("授权失败折叠区（默认收起）给出三条自救动作", async () => {
    const wrapper = mountPage()
    const toggle = wrapper.get('[data-testid="userscript-faq-toggle"]')
    expect(toggle.attributes("aria-expanded")).toBe("false")

    await toggle.trigger("click")
    expect(toggle.attributes("aria-expanded")).toBe("true")
    const faq = wrapper.get('[data-testid="userscript-faq"]').text()
    for (const action of ["授权已过期", "脚本需要更新", "操作太频繁"]) {
      expect(faq).toContain(action)
    }
    wrapper.unmount()
  })
})
