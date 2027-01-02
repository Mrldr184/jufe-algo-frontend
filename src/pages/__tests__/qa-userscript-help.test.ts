/**
 * 插件安装说明页的主路径唯一，卡住时有手动兜底。
 *
 * 依据：页面自己的口径——主路径只有一条（装扩展 → 装脚本 → 去 OJ 授权同步），
 * 不提供站内备用下载链接、不把人引去绑定页、不展示版本/协议/实现细节；
 * 商店装不上、点安装没反应时，底部折叠给手动的下一步。
 * 断言只写用户可观察的结果：几个步骤、先后顺序、可点的入口、折叠展开与复制结果。
 */
import { describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import UserscriptHelpPage from "@/pages/userscript-help/UserscriptHelpPage.vue"
import { PLUGIN_PLATFORM_LIST_TEXT, PLUGIN_PLATFORMS, platformLabelOf } from "@/shared/oj/catalog"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const mountPage = () => mount(UserscriptHelpPage, { attachTo: document.body })

const PLUGIN_LABELS = PLUGIN_PLATFORMS.map((code) => platformLabelOf(code))

describe("插件安装说明（qa：只剩必需入口 + 三步顺序）", () => {
  it("三步按顺序：安装篡改猴 → 安装同步脚本 → 去插件平台授权并同步", () => {
    const wrapper = mountPage()
    const steps = wrapper.findAll('[data-testid^="userscript-step-"]')
    expect(steps.map((step) => step.attributes("data-testid"))).toEqual([
      "userscript-step-1",
      "userscript-step-2",
      "userscript-step-3",
    ])

    const headings = steps.map((step) => step.find("h3").text())
    expect(headings).toHaveLength(3)
    expect(headings.every((text) => text.trim().length > 0)).toBe(true)
    expect(headings[2]).toContain(PLUGIN_PLATFORM_LIST_TEXT)
    for (const label of PLUGIN_LABELS) expect(headings[2]).toContain(label)

    // 第 3 步必须给出真实存在的四步动作，并且没有可点的按钮/链接让人补点「开始同步」
    const step3 = steps[2]!
    expect(step3.findAll("ol li")).toHaveLength(4)
    expect(step3.findAll("button, a")).toHaveLength(0)
    wrapper.unmount()
  })

  it("页面标题与范围说明：只有目录里的插件平台需要插件，其他 OJ 不用装", () => {
    const wrapper = mountPage()
    expect(wrapper.get('[data-testid="crumb-current"]').text().trim().length).toBeGreaterThan(0)

    const scope = wrapper.get('[data-testid="userscript-scope"]').text()
    for (const label of PLUGIN_LABELS) expect(scope).toContain(label)
    for (const label of ["CODEFORCES", "NOWCODER", "LEETCODE"].map(platformLabelOf)) {
      expect(scope).not.toContain(label)
    }

    // 隐私承诺是这条链路的前提：Cookie 仅本机识别登录账号，不上传；不读取/上传密码，只上报提交记录。
    const trust = wrapper.get('[data-testid="userscript-trust"]').text()
    expect(trust).toContain("Cookie 仅在本机用于识别当前登录账号，不会上传")
    expect(trust).toContain("不读取、不上传你的密码")
    expect(trust).toContain("提交记录")
    wrapper.unmount()
  })

  it("平台范围按共享目录派生：全部插件平台按目录顺序出现，名称一致，各步文案复用同一份列表", () => {
    const wrapper = mountPage()
    // 目录自身：联合文案与 PLUGIN_PLATFORMS 顺序 / 标签一致，且没有重复或空名
    expect(PLUGIN_PLATFORM_LIST_TEXT).toBe(PLUGIN_LABELS.join(" / "))
    expect(new Set(PLUGIN_LABELS).size).toBe(PLUGIN_LABELS.length)
    expect(PLUGIN_LABELS.every((label) => label.length > 0)).toBe(true)

    const assertOrdered = (text: string, where: string): void => {
      let cursor = -1
      for (const label of PLUGIN_LABELS) {
        const position = text.indexOf(label, cursor + 1)
        expect(position, where + " 缺少平台或顺序与目录不一致：" + label).toBeGreaterThan(cursor)
        cursor = position
      }
    }

    // 范围说明用目录逐项渲染（含连接词），顺序与名称都必须跟目录一致
    const scope = wrapper.get('[data-testid="userscript-scope"]').text()
    assertOrdered(scope, "范围说明")
    // 第 2 步运行范围、第 3 步标题 / 登录说明 / 授权页选择、过期自救都复用同一份列表文案
    for (const testId of ["userscript-step-2", "userscript-step-3", "userscript-faq"]) {
      expect(wrapper.get('[data-testid="' + testId + '"]').text()).toContain(
        PLUGIN_PLATFORM_LIST_TEXT,
      )
    }
    assertOrdered(wrapper.get('[data-testid="userscript-step-3"]').text(), "第 3 步")
    wrapper.unmount()
  })

  it("扩展商店入口只有两处，没有站内跳转与脚本直链", () => {
    const wrapper = mountPage()
    const chrome = wrapper.get('[data-testid="userscript-chrome-link"]')
    const edge = wrapper.get('[data-testid="userscript-edge-link"]')

    // 两处都必须能点开官方商店，且都是安全的新窗口打开
    expect(chrome.attributes("href")).toContain("chromewebstore.google.com")
    expect(chrome.attributes("href")).toContain("dhdgffkkebhmkfjojejmpbldmpobfkfo")
    expect(edge.attributes("href")).toContain("microsoftedge.microsoft.com")
    expect(edge.attributes("href")).toContain("iikmkjmpaadaobahmlepeloendndfphd")
    for (const link of [chrome, edge]) {
      expect(link.attributes("target")).toBe("_blank")
      expect(link.attributes("rel") ?? "").toContain("noopener")
    }

    // 干扰入口缺席：没有站内跳转（绑定页 / OJ 绑定页），也没有脚本直链（脚本由按钮打开）
    expect(wrapper.findAll('a[href^="/"]')).toHaveLength(0)
    expect(wrapper.findAll('a[href$=".user.js"]')).toHaveLength(0)
    // 安装脚本只留页面上这一个按钮
    expect(wrapper.findAll('[data-testid="userscript-install"]')).toHaveLength(1)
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

  it("授权与同步 FAQ（默认收起）说明永久授权、同步未完成、真失败与重新连接", async () => {
    const wrapper = mountPage()
    const toggle = wrapper.get('[data-testid="userscript-faq-toggle"]')
    expect(toggle.attributes("aria-expanded")).toBe("false")

    await toggle.trigger("click")
    expect(toggle.attributes("aria-expanded")).toBe("true")
    const body = wrapper.get("#userscript-faq-body")
    const faqItems = body.findAll("li")
    expect(faqItems).toHaveLength(6)
    expect(faqItems.every((item) => item.text().trim().length > 0)).toBe(true)
    const text = body.text()
    expect(text).toContain("授权会过期吗？")
    expect(text).toContain("不会")
    expect(text).toContain("撤销或解绑")
    expect(text).toContain("授权规则更新时需要重新确认")
    expect(text).toContain("显示同步未完成怎么办？")
    expect(text).toContain("30 分钟")
    expect(text).toContain("不影响授权")
    expect(text).toContain("如已开启自动同步且到达设定间隔")
    expect(text).toContain("在插件面板点「同步」立即继续")
    expect(text).not.toContain("下次打开平台页面会自动同步")
    expect(text).toContain("上次同步失败怎么办？")
    expect(text).toContain("人机验证")
    expect(text).toContain("提示需要重新连接怎么办？")
    expect(text).toContain("连接 JUFE Algo")
    expect(text).toContain("提示脚本需要更新怎么办？")
    expect(text).not.toContain("提示授权已过期")
    wrapper.unmount()
  })

  it("第 3 步补充永久授权与不打开页面不同步说明，主路径四步保持不变", () => {
    const wrapper = mountPage()
    const step3 = wrapper.get('[data-testid="userscript-step-3"]')
    expect(step3.findAll("ol li")).toHaveLength(4)
    expect(step3.text()).toContain("授权一直有效")
    expect(step3.text()).toContain("不打开 OJ 页面时不会同步")
    expect(step3.text()).toContain("如已开启自动同步且到达设定间隔")
    expect(step3.text()).toContain("在插件面板点「同步」")
    wrapper.unmount()
  })

  it("手动安装兜底：第二个胶囊默认收起，展开后是 6 步，打开编辑器只走界面路径", async () => {
    const wrapper = mountPage()
    const toggle = wrapper.get('[data-testid="userscript-manual-toggle"]')
    expect(toggle.attributes("aria-expanded")).toBe("false")

    await toggle.trigger("click")
    expect(toggle.attributes("aria-expanded")).toBe("true")

    const body = wrapper.get("#userscript-manual-body")
    const items = body.findAll("li")
    expect(items).toHaveLength(6)
    expect(items.every((item) => item.text().trim().length > 0)).toBe(true)
    // 网页点不开扩展页：第 2 步只写界面路径，不留扩展协议链接
    expect(body.findAll('a[href^="extension://"], a[href^="chrome-extension://"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("复制脚本源代码：取站内脚本原文写入剪贴板，按钮短暂显示「已复制」", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, text: async () => "// ==UserScript==\n// source" })
    vi.stubGlobal("fetch", fetchMock)

    const wrapper = mountPage()
    const button = wrapper.get('[data-testid="userscript-copy-source"]')
    const idleLabel = button.text()
    await button.trigger("click")
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith("/userscript/jufe-algo-sync.user.js", {
      cache: "no-store",
    })
    expect(writeText).toHaveBeenCalledWith("// ==UserScript==\n// source")
    expect(button.text()).not.toBe(idleLabel)
    expect(button.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
    vi.unstubAllGlobals()
  })

  it("复制失败时给出下一步，不谎报已复制", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true })
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))

    const wrapper = mountPage()
    const button = wrapper.get('[data-testid="userscript-copy-source"]')
    const idleLabel = button.text()
    await button.trigger("click")
    await flushPromises()

    expect(button.text()).toBe(idleLabel)
    expect(wrapper.get('[role="status"]').text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
    vi.unstubAllGlobals()
  })
})
