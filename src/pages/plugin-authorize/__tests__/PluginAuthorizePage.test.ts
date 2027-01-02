/**
 * 插件授权页（弹窗精简态 / 手动粘贴领取码 / 领取成功 / 失败 / 权限）。
 * 只锁行为：是否存在手动粘贴入口、领取码是否展示/隐藏，不锁 DOM 结构与文案措辞。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import PluginAuthorizePage from "@/pages/plugin-authorize/PluginAuthorizePage.vue"
import {
  PLUGIN_AUTHORIZATIONS,
  PLUGIN_GRANT,
  problemResponse,
  json,
  noContent,
} from "@/test/msw/handlers"

const routeState = vi.hoisted(() => ({ query: {} as Record<string, unknown> }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: {}, query: routeState.query }),
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "PluginAuthorize" } },
    }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const mountPage = () =>
  mount(PluginAuthorizePage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const setOpener = (value: unknown): void => {
  Object.defineProperty(window, "opener", { value, configurable: true })
}

const waitForSelector = async (selector: string): Promise<Element> => {
  let found: Element | null = null
  await vi.waitFor(() => {
    found = document.querySelector(selector)
    expect(found).toBeTruthy()
  })
  return found!
}

const clickAuthCreate = async (): Promise<void> => {
  const button = await waitForSelector('[data-testid="auth-create"]')
  ;(button as HTMLButtonElement).click()
}

const activeGrantList = () => ({
  items: [
    ...PLUGIN_AUTHORIZATIONS.items,
    {
      ...PLUGIN_AUTHORIZATIONS.items[0],
      id: PLUGIN_GRANT.id,
      platform: "LUOGU",
      status: "ACTIVE",
    },
  ],
})

describe("插件授权页（W3e-02）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setOpener({ postMessage: vi.fn() })
    routeState.query = {}
  })

  it("插件带 platform=QOJ 打开：打开即选中 QOJ，并把预选标出来", async () => {
    routeState.query = { platform: "QOJ" }
    server.use(http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)))
    const wrapper = mountPage()
    const select = (await waitForSelector('[data-testid="auth-platform"]')) as HTMLSelectElement
    expect(select.value).toBe("QOJ")
    expect(document.querySelector('[data-testid="auth-platform-preselected"]')).toBeTruthy()
    const hint = await waitForSelector('[data-testid="auth-platform-hint"]')
    expect(hint.textContent ?? "").toContain("QOJ")
    wrapper.unmount()
  })

  it("插件带 platform=ATCODER 打开：选中 AtCoder，发起授权时提交 ATCODER", async () => {
    routeState.query = { platform: "ATCODER" }
    let platformSent = ""
    server.use(
      http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", async ({ request }) => {
        const body = (await request.json()) as { platform?: string }
        platformSent = body.platform ?? ""
        return json(PLUGIN_GRANT, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    const select = (await waitForSelector('[data-testid="auth-platform"]')) as HTMLSelectElement
    expect(select.value).toBe("ATCODER")
    const options = [...select.options].map((option) => option.value)
    expect(options).toEqual(expect.arrayContaining(["LUOGU", "QOJ", "ATCODER"]))
    expect(document.querySelector('[data-testid="auth-platform-preselected"]')).toBeTruthy()
    const hint = await waitForSelector('[data-testid="auth-platform-hint"]')
    expect(hint.textContent ?? "").toContain("AtCoder")
    await clickAuthCreate()
    await vi.waitFor(() => expect(platformSent).toBe("ATCODER"))
    wrapper.unmount()
  })

  it("没有 platform 参数或参数非法：维持默认洛谷，不出现预选提示", async () => {
    for (const query of [{}, { platform: "CODEFORCES" }, { platform: "" }]) {
      routeState.query = query
      server.use(http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)))
      const wrapper = mountPage()
      const select = (await waitForSelector('[data-testid="auth-platform"]')) as HTMLSelectElement
      expect(select.value).toBe("LUOGU")
      expect(document.querySelector('[data-testid="auth-platform-preselected"]')).toBeNull()
      expect(document.querySelector('[data-testid="auth-platform-hint"]')).toBeNull()
      wrapper.unmount()
    }
  })

  it("预选后仍可改平台：发起授权用的是改后的平台", async () => {
    routeState.query = { platform: "QOJ" }
    let platformSent = ""
    server.use(
      http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", async ({ request }) => {
        const body = (await request.json()) as { platform?: string }
        platformSent = body.platform ?? ""
        return json(PLUGIN_GRANT, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    const select = (await waitForSelector('[data-testid="auth-platform"]')) as HTMLSelectElement
    expect(select.value).toBe("QOJ")

    select.value = "LUOGU"
    select.dispatchEvent(new Event("change"))
    await vi.waitFor(() => expect(select.value).toBe("LUOGU"))

    await clickAuthCreate()
    await vi.waitFor(() => expect(platformSent).toBe("LUOGU"))
    wrapper.unmount()
  })

  it("插件弹窗：发起后进入等待态，默认不展示领取码；手动粘贴入口可展开", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", () => json(PLUGIN_GRANT, { status: 201 })),
    )
    const wrapper = mountPage()
    await clickAuthCreate()
    await waitForSelector('[data-testid="plugin-waiting"]')

    expect(document.querySelector('[data-testid="grant-code"]')).toBeNull()
    expect(document.body.textContent ?? "").not.toContain("本页不假设插件已安装")

    const toggle = await waitForSelector('[data-testid="fallback-toggle"]')
    ;(toggle as HTMLButtonElement).click()
    await waitForSelector('[data-testid="grant-code"]')
    const code = document.querySelector('[data-testid="grant-code"]') as HTMLInputElement
    expect(code.value).toBe(PLUGIN_GRANT.claim_code)
    wrapper.unmount()
  })

  it("非弹窗：不阻断，发起后直接展示手动粘贴卡；页面说明授权永久有效与领取码 2 分钟时效", async () => {
    setOpener(null)
    server.use(
      http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", () => json(PLUGIN_GRANT, { status: 201 })),
    )
    const wrapper = mountPage()
    const permanent = await waitForSelector('[data-testid="auth-permanent-note"]')
    expect(permanent.textContent ?? "").toContain("授权一直有效，直到你在网页撤销或解绑")
    expect(permanent.textContent ?? "").toContain("领取码 2 分钟内有效")
    await clickAuthCreate()
    await waitForSelector('[data-testid="grant-code"]')
    expect(document.querySelector('[data-testid="fallback-tips"]')).toBeTruthy()
    expect(document.querySelector('[data-testid="context-blocked"]')).toBeNull()
    expect(document.querySelector('[data-testid="plugin-waiting"]')).toBeNull()
    const grantTips = await waitForSelector('[data-testid="grant-tips"]')
    expect(grantTips.textContent ?? "").toContain("领取码 2 分钟内有效")
    expect(grantTips.textContent ?? "").toContain("授权生效后一直有效")
    expect(document.body.textContent ?? "").not.toContain("有效期至")
    expect(document.body.textContent ?? "").not.toContain("90 天")

    // 手动粘贴提示只给安装页链接，不再让学生手抄脚本地址
    const installLink = document.querySelector(
      '[data-testid="authorize-install-link"]',
    ) as HTMLAnchorElement | null
    expect(installLink?.getAttribute("href")).toBe("/userscript")
    expect(document.body.textContent ?? "").not.toContain(".user.js")
    wrapper.unmount()
  })

  it("成功：插件领取后显示已生效，领取码与手动粘贴卡都消失", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () => json(activeGrantList())),
      http.post("/api/plugin-authorizations", () => json(PLUGIN_GRANT, { status: 201 })),
    )
    const wrapper = mountPage()
    await clickAuthCreate()
    await waitForSelector('[data-testid="plugin-active"]')
    expect(document.querySelector('[data-testid="grant-code"]')).toBeNull()
    expect(document.querySelector('[data-testid="fallback-tips"]')).toBeNull()
    wrapper.unmount()
  })

  it("失败：发起授权 409（同平台已有 ACTIVE）→ 展示 problem.detail", async () => {
    const conflictDetail = "该平台已有生效中的授权，请先撤销。"
    server.use(
      http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", () =>
        problemResponse(409, "ALREADY_EXISTS", conflictDetail),
      ),
    )
    const wrapper = mountPage()
    await clickAuthCreate()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain(conflictDetail))
    wrapper.unmount()
  })

  it("权限：403 时按「无权限」五态呈现（教师无 OJ 段）", async () => {
    const forbiddenDetail = "教师不能发起插件授权。"
    server.use(
      http.get("/api/plugin-authorizations", () =>
        problemResponse(403, "FORBIDDEN", forbiddenDetail),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain(forbiddenDetail))
    expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy()
    wrapper.unmount()
  })

  it("撤销要先确认，确认后调 DELETE 并刷新列表", async () => {
    let deletes = 0
    server.use(
      http.get("/api/plugin-authorizations", () => json(PLUGIN_AUTHORIZATIONS)),
      http.delete("/api/plugin-authorizations/:id", () => {
        deletes += 1
        return noContent()
      }),
    )
    const wrapper = mountPage()
    const revoke = await waitForSelector('[data-testid="revoke-auth"]')
    ;(revoke as HTMLButtonElement).click()
    const confirm = await waitForSelector('[data-testid="confirm-ok"]')
    ;(confirm as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deletes).toBe(1))
    wrapper.unmount()
  })
})
