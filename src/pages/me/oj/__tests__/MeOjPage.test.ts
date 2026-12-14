/**
 * W3e-01/02：OJ 绑定页（成功 / 失败 / 校验 / 权限 4 类 + 同步轮询能停）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import MeOjPage from "@/pages/me/oj/MeOjPage.vue"
import {
  OJ_ACCOUNT_CF,
  OJ_ACCOUNT_LUOGU,
  ojAccountsList,
  PLUGIN_AUTHORIZATIONS,
  problemResponse,
  SYNC_STATE_FAILED,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "MeOj" } },
    }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const mountPage = () =>
  mount(MeOjPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const seed = (role: "STUDENT" | "TEACHER" = "STUDENT") => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000101",
      username: "s20230001",
      name: "张三",
      role,
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
  return auth
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("OJ 绑定页（W3e-01）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：6 个平台都渲染，已绑定的显示用户名，洛谷标「需插件」", async () => {
    seed()
    server.use(http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("tourist"))
    for (const label of ["CodeForces", "AtCoder", "牛客", "力扣", "洛谷", "QOJ"]) {
      expect(wrapper.text()).toContain(label)
    }
    expect(wrapper.text()).toContain("需插件")
    expect(wrapper.text()).toContain("仅支持中国站")
    expect(wrapper.text()).toContain("已绑定 2 / 6")
    wrapper.unmount()
  })

  it("联合口径：只有插件授权、没有 platform_accounts 也算已绑定", async () => {
    seed()
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json({ items: [] })),
      http.get("/api/plugin-authorizations", () =>
        HttpResponse.json({ items: [PLUGIN_AUTHORIZATIONS.items[0]] }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("已绑定 1 / 6"))
    expect(wrapper.text()).not.toContain("已绑定 0 / 6")
    const luogu = wrapper
      .findAll('[data-testid="oj-row"]')
      .find((row) => row.attributes("data-platform") === "LUOGU")
    expect(luogu).toBeTruthy()
    expect(luogu!.text()).toContain("已绑定 · 插件同步")
    expect(luogu!.text()).not.toContain("未绑定")
    expect(luogu!.find('[data-testid="oj-manage-auth"]').exists()).toBe(true)
    expect(luogu!.find('[data-testid="oj-bind"]').exists()).toBe(false)

    // 「管理授权」滚动到下方插件授权卡
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")
    await luogu!.get('[data-testid="oj-manage-auth"]').trigger("click")
    expect(scrollIntoView).toHaveBeenCalled()
    scrollIntoView.mockRestore()
    wrapper.unmount()
  })

  it("授权入口：不再提供「发起授权」卡片，改成说明 + 安装页链接", async () => {
    seed()
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json({ items: [] })),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="plugin-install-hint"]').exists()).toBe(true),
    )
    // 旧的「发起授权」卡片（含创建按钮）不该再出现在绑定页
    expect(wrapper.find('[data-testid="auth-create"]').exists()).toBe(false)
    // 说明指向插件内的真实流程，并给出去安装页的入口
    expect(wrapper.text()).toContain("JUFE 同步")
    // 授权列表空态也不再让人「在下方发起授权」
    expect(wrapper.text()).toContain("连接 JUFE Algo")
    const link = wrapper.find('[data-testid="plugin-install-link"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes("href")).toBe("/userscript")
    wrapper.unmount()
  })

  it("失败：列表 403 → 「无权限」五态（教师无 OJ 段）", async () => {
    seed("TEACHER")
    server.use(
      http.get("/api/oj-accounts", () =>
        problemResponse(403, "FORBIDDEN", "教师不能绑定 OJ 账号。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    wrapper.unmount()
  })

  it("失败：绑定冲突 409 → 弹窗内展示 problem.detail，不关闭弹窗", async () => {
    seed()
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
      http.post("/api/oj-accounts", () =>
        problemResponse(409, "ALREADY_EXISTS", "该用户名已被其他账号绑定。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("tourist"))
    // 点第一个未绑定平台（AtCoder 的「绑定」按钮）
    const bindButtons = wrapper.findAll('[data-testid="oj-bind"]')
    expect(bindButtons.length).toBeGreaterThan(0)
    await bindButtons[0]!.trigger("click")
    await flush()
    const input = document.querySelector('[data-testid="oj-username"]') as HTMLInputElement
    expect(input).toBeTruthy()
    input.value = "someone"
    input.dispatchEvent(new Event("input"))
    await flush()
    ;(document.querySelector('[data-testid="oj-submit"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("该用户名已被其他账号绑定"),
    )
    expect(document.querySelector('[data-testid="oj-submit"]')).toBeTruthy()
    wrapper.unmount()
  })

  it("换绑到另一个账号：先二次确认，取消不发 PATCH，确认后提交新 handle", async () => {
    seed()
    const patched: string[] = []
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
      http.patch("/api/oj-accounts/:id", async ({ request, params }) => {
        const body = (await request.json()) as { username?: string }
        patched.push(String(params.id) + "|" + String(body.username))
        return HttpResponse.json(OJ_ACCOUNT_CF)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("tourist"))
    await wrapper.find('[data-testid="oj-rebind"]').trigger("click")
    await flush()

    const input = document.querySelector('[data-testid="oj-username"]') as HTMLInputElement
    input.value = "someone_else"
    input.dispatchEvent(new Event("input"))
    await flush()
    ;(document.querySelector('[data-testid="oj-submit"]') as HTMLButtonElement).click()
    // 换号后果必须说清（删除旧账号在本站的该平台数据、不可恢复），且确认前不发请求
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("不可恢复"))
    expect(document.body.textContent ?? "").toContain("删除当前账号")
    expect(patched).toEqual([])

    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await flush()
    expect(patched).toEqual([])

    ;(document.querySelector('[data-testid="oj-submit"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(patched).toEqual([OJ_ACCOUNT_CF.id + "|someone_else"]))
    // 保存成功后确认框要跟着关闭，不能把用户留在换号警告上
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").not.toContain("换到另一个账号会删除"),
    )
    wrapper.unmount()
  })

  it("换绑同一 handle 是刷新：不弹换号确认，直接保存", async () => {
    seed()
    let patches = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
      http.patch("/api/oj-accounts/:id", () => {
        patches += 1
        return HttpResponse.json(OJ_ACCOUNT_CF)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="oj-rebind"]').exists()).toBe(true))
    await wrapper.find('[data-testid="oj-rebind"]').trigger("click")
    await flush()
    // 预填的正是当前 handle：同号刷新不该出现换号确认
    const input = document.querySelector('[data-testid="oj-username"]') as HTMLInputElement
    expect(input.value).toBe("tourist")
    ;(document.querySelector('[data-testid="oj-submit"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(patches).toBe(1))
    expect(document.body.textContent ?? "").not.toContain("换到另一个账号会删除")
    wrapper.unmount()
  })

  it("校验：用户名为空时就地拦截，不发 POST", async () => {
    seed()
    let posts = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
      http.post("/api/oj-accounts", () => {
        posts += 1
        return HttpResponse.json(OJ_ACCOUNT_CF, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="oj-bind"]').length).toBeGreaterThan(0),
    )
    await wrapper.findAll('[data-testid="oj-bind"]')[0]!.trigger("click")
    await flush()
    ;(document.querySelector('[data-testid="oj-submit"]') as HTMLButtonElement).click()
    await flush()
    expect(posts).toBe(0)
    expect(document.body.textContent ?? "").toContain("请填写 OJ 用户名")
    wrapper.unmount()
  })

  it("解绑要二次确认：取消不发请求", async () => {
    seed()
    let deletes = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
      http.delete("/api/oj-accounts/:id", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="oj-unbind"]').length).toBeGreaterThan(0),
    )
    await wrapper.findAll('[data-testid="oj-unbind"]')[0]!.trigger("click")
    await flush()
    expect(document.body.textContent ?? "").toContain("无法恢复")
    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await flush()
    expect(deletes).toBe(0)
    wrapper.unmount()
  })

  it("解绑确认的提交条数来自分平台统计；取消不发 DELETE，确认后按账号 id 删除", async () => {
    seed()
    const deleted: string[] = []
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList([OJ_ACCOUNT_LUOGU]))),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
      http.get("/api/users/:id/statistics/platforms", () =>
        HttpResponse.json({
          items: [
            {
              platform: "LUOGU",
              bound: true,
              solved: 300,
              ac_submits: 400,
              submits: 751,
              submit_history_available: true,
              daily_ac_available: true,
              observed_at: null,
            },
          ],
        }),
      ),
      http.delete("/api/oj-accounts/:id", ({ params }) => {
        deleted.push(String(params.id))
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="oj-unbind"]').exists()).toBe(true))
    await wrapper.find('[data-testid="oj-unbind"]').trigger("click")
    // 数量必须来自接口 mock 的 751，而不是页面自己编一个数
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("751"))
    expect(deleted).toEqual([])

    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await flush()
    expect(deleted).toEqual([])

    await wrapper.find('[data-testid="oj-unbind"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deleted).toEqual([OJ_ACCOUNT_LUOGU.id]))
    wrapper.unmount()
  })

  it("分平台统计取不到时不报数字，确认框仍拦住解绑", async () => {
    seed()
    let deletes = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList([OJ_ACCOUNT_LUOGU]))),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
      http.get("/api/users/:id/statistics/platforms", () =>
        problemResponse(500, "INTERNAL", "统计暂不可用"),
      ),
      http.delete("/api/oj-accounts/:id", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="oj-unbind"]').exists()).toBe(true))
    await wrapper.find('[data-testid="oj-unbind"]').trigger("click")
    await flush()
    const text = document.body.textContent ?? ""
    // 取不到数量就不报数字（尤其不能用 0 冒充），但仍要说清会删数据与插件授权会失效
    expect(text).not.toMatch(/\d+ 条提交记录/)
    expect(text).toContain("插件授权")
    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await flush()
    expect(deletes).toBe(0)
    wrapper.unmount()
  })

  it("撤销插件授权要二次确认：取消不发 DELETE，确认后按授权 id 删除", async () => {
    seed()
    const deleted: string[] = []
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json({ items: [] })),
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
      http.delete("/api/plugin-authorizations/:id", ({ params }) => {
        deleted.push(String(params.id))
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="revoke-auth"]').exists()).toBe(true))
    await wrapper.find('[data-testid="revoke-auth"]').trigger("click")
    await flush()
    expect(deleted).toEqual([])
    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await flush()
    expect(deleted).toEqual([])

    await wrapper.find('[data-testid="revoke-auth"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deleted).toEqual([PLUGIN_AUTHORIZATIONS.items[0].id]))
    wrapper.unmount()
  })

  it("同步状态：数据来自 sync-state 接口；失败时显示人话且停止轮询", async () => {
    vi.useFakeTimers()
    seed()
    let calls = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
      http.get("/api/oj-accounts/:id/sync-state", () => {
        calls += 1
        return HttpResponse.json(SYNC_STATE_FAILED)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="oj-sync-state"]').length).toBeGreaterThan(0),
    )
    await wrapper.findAll('[data-testid="oj-sync-state"]')[0]!.trigger("click")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("同步失败"))
    // 失败态是终态：不该继续轮询
    const before = calls
    await vi.advanceTimersByTimeAsync(6000)
    expect(calls).toBe(before)
    expect(document.body.textContent ?? "").toContain("人机验证")
    vi.useRealTimers()
    wrapper.unmount()
  })
})
