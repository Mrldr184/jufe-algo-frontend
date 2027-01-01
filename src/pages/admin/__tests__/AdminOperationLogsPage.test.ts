/**
 * 后台「操作日志」页（成功 / 行点击详情 / 空 detail / 筛选入参 / 游标 / 403 / 空态）。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import AdminOperationLogsPage from "@/pages/admin/operation-logs/AdminOperationLogsPage.vue"
import { json, pageOf, problemResponse } from "@/test/msw/handlers"

const ADMIN_LOG = {
  id: "01930000-0000-7000-8000-000000000a01",
  actor_id: "01930000-0000-7000-8000-000000000001",
  actor_name: "李老师",
  actor_role: "ADMIN",
  action: "admin.class.create",
  target_type: "class",
  target_id: "01930000-0000-7000-8000-000000000301",
  detail: { class_name: "2202 班", member_count: 2 },
  request_id: "trace-abc123",
  created_at: "2026-12-08T10:00:00Z",
}

const SYSTEM_LOG = {
  id: "01930000-0000-7000-8000-000000000a02",
  actor_id: null,
  actor_name: "",
  actor_role: null,
  action: "export.job.cleanup",
  target_type: "export_job",
  target_id: null,
  detail: {},
  request_id: null,
  created_at: "2026-12-08T09:30:00Z",
}

const logsPage = (items: unknown[] = [ADMIN_LOG, SYSTEM_LOG], next: string | null = null) =>
  pageOf(items, "/api/operation-logs?limit=20", { next })

const mountPage = () =>
  mount(AdminOperationLogsPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' },
      },
    },
  })

const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("后台操作日志页（W5 ADM/OPS）", () => {
  it("成功：渲染时间/操作者/动作/目标/请求 ID，行点击打开详情抽屉", async () => {
    server.use(http.get("/api/operation-logs", () => json(logsPage())))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="operation-log-row"]')).toHaveLength(2),
    )
    const rows = wrapper.findAll('[data-testid="operation-log-row"]')

    // 时间按 Asia/Shanghai 显示到秒（10:00Z -> 18:00）
    expect(wrapper.text()).toContain("2026-12-08 18:00:00")
    expect(wrapper.text()).toContain(ADMIN_LOG.actor_name)
    const adminRole = rows[0]!.get('[data-testid="log-actor-role"]')
    expect(adminRole.attributes("data-role")).toBe(ADMIN_LOG.actor_role)
    expect(adminRole.text().trim().length).toBeGreaterThan(0)
    const targetCell = rows[0]!.find('[title*="01930000-0000-7000-8000-000000000301"]')
    expect(targetCell.exists()).toBe(true)
    expect(rows[0]!.text()).not.toContain("01930000-0000-7000-8000-000000000301")
    expect(wrapper.text()).toContain("trace-abc123")
    // 主列是动作名；原始动作码保留在可悬停查看的 title 中
    expect(rows[0]!.text()).not.toContain("admin.class.create")
    expect(rows[0]!.find('[title="admin.class.create"]').exists()).toBe(true)
    // 系统动作：无 actor_name/角色，target_id 与 request_id 为 null -> 显示「—」
    expect(rows[1]!.find('[title="export.job.cleanup"]').exists()).toBe(true)
    expect(rows[1]!.text()).not.toContain("export.job.cleanup")
    const systemRole = rows[1]!.get('[data-testid="log-actor-role"]')
    expect(systemRole.attributes("data-role")).toBe(SYSTEM_LOG.actor_role ?? "")
    expect(systemRole.text().trim().length).toBeGreaterThan(0)
    expect(rows[1]!.text()).toContain("—")
    await rows[0]!.trigger("click")

    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="log-detail"]')).toBeTruthy(),
    )
    const drawer = document.querySelector('[data-testid="log-detail"]') as HTMLElement
    expect(drawer.textContent ?? "").toContain("class_name")
    expect(drawer.textContent ?? "").toContain(ADMIN_LOG.detail.class_name)
    // 抽屉保留原始动作码与详情 key，动作名非空且不是原始码
    const actionNode = document.querySelector('[data-testid="log-detail-action"]')
    expect(actionNode?.textContent?.trim().length).toBeGreaterThan(0)
    expect(actionNode?.textContent).not.toContain("admin.class.create")
    expect(
      document.querySelector('[data-testid="log-detail-action-code"]')?.textContent?.trim(),
    ).toBe("admin.class.create")
    wrapper.unmount()
  })

  it("空 detail：详情抽屉里显示「—」而不是空块", async () => {
    server.use(http.get("/api/operation-logs", () => json(logsPage())))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="operation-log-row"]')).toHaveLength(2),
    )

    const rows = wrapper.findAll('[data-testid="operation-log-row"]')
    await rows[1]!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="log-detail-empty"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="log-detail-empty"]')?.textContent?.trim()).toBe(
      "—",
    )
    wrapper.unmount()
  })

  it("筛选：操作者姓名或用户名（actor）/action/target_type/from/to 正确拼进请求 query", async () => {
    const seen: URL[] = []
    server.use(
      http.get("/api/operation-logs", ({ request }) => {
        seen.push(new URL(request.url))
        return json(logsPage())
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0))

    const actorInput = wrapper.find('[data-testid="filter-actor"]')
    expect(actorInput.attributes("placeholder")?.trim().length).toBeGreaterThan(0)
    const actorName = "张三"
    await actorInput.setValue(actorName)
    await wrapper.find('[data-testid="filter-action"]').setValue("admin.class.create")
    await wrapper.find('[data-testid="filter-target-type"]').setValue("class")
    await wrapper.find('[data-testid="filter-from"]').setValue("2026-12-01T08:00")
    await wrapper.find('[data-testid="filter-to"]').setValue("2026-12-09T08:00")

    const before = seen.length
    await wrapper.find('[data-testid="filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(before))

    const last = seen[seen.length - 1]!
    expect(last.searchParams.get("actor")).toBe(actorName)
    expect(last.searchParams.get("actor_id")).toBeNull()
    expect(last.searchParams.get("action")).toBe("admin.class.create")
    expect(last.searchParams.get("target_type")).toBe("class")
    expect(new Date(last.searchParams.get("from") ?? "").getTime()).toBe(
      new Date("2026-12-01T08:00").getTime(),
    )
    expect(new Date(last.searchParams.get("to") ?? "").getTime()).toBe(
      new Date("2026-12-09T08:00").getTime(),
    )
    wrapper.unmount()
  })

  it("user 目标：主显后端 target_name，完整 UUID 仅留在 title 与详情技术字段", async () => {
    const targetName = "张三"
    const USER_LOG = {
      ...ADMIN_LOG,
      id: "01930000-0000-7000-8000-000000000a03",
      action: "admin.user.disable",
      target_type: "user",
      target_id: "01930000-0000-7000-8000-000000000002",
      target_name: targetName,
    }
    const UNKNOWN_USER_LOG = {
      ...USER_LOG,
      id: "01930000-0000-7000-8000-000000000a04",
      target_id: "01930000-0000-7000-8000-000000000003",
      target_name: null,
    }
    server.use(http.get("/api/operation-logs", () => json(logsPage([USER_LOG, UNKNOWN_USER_LOG]))))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="operation-log-row"]')).toHaveLength(2),
    )
    const rows = wrapper.findAll('[data-testid="operation-log-row"]')
    expect(rows[0]!.text()).toContain(targetName)
    expect(rows[0]!.text()).not.toContain("01930000…")
    expect(rows[0]!.find('[title*="01930000-0000-7000-8000-000000000002"]').exists()).toBe(true)
    // 后端没解析到姓名时保留目标 ID 回退，不伪造姓名
    expect(rows[1]!.text()).toContain("01930000…")
    expect(rows[1]!.text()).not.toContain(targetName)
    expect(rows[1]!.find('[title*="01930000-0000-7000-8000-000000000003"]').exists()).toBe(true)

    await rows[0]!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="log-detail-target-name"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="log-detail-target-name"]')?.textContent).toBe(
      targetName,
    )
    wrapper.unmount()
  })

  it("筛选：from >= to 时前端就地拦截，不打请求", async () => {
    let gets = 0
    server.use(
      http.get("/api/operation-logs", () => {
        gets += 1
        return json(logsPage())
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(gets).toBe(1))

    await wrapper.find('[data-testid="filter-from"]').setValue("2026-12-09T10:00")
    await wrapper.find('[data-testid="filter-to"]').setValue("2026-12-08T10:00")
    await wrapper.find('[data-testid="filters"]').trigger("submit")
    await flush()

    const filterError = wrapper.find('[data-testid="filter-error"]')
    expect(filterError.exists()).toBe(true)
    expect(filterError.text().trim().length).toBeGreaterThan(0)
    expect(gets).toBe(1)
    wrapper.unmount()
  })

  it("游标：点「下一页」带上 next 链接里的 cursor", async () => {
    const seen: URL[] = []
    server.use(
      http.get("/api/operation-logs", ({ request }) => {
        const url = new URL(request.url)
        seen.push(url)
        return json(
          logsPage(
            [ADMIN_LOG],
            url.searchParams.get("cursor") ? null : "/api/operation-logs?limit=20&cursor=page2",
          ),
        )
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="operation-log-row"]')).toHaveLength(1),
    )

    const nextButton = wrapper.find('[data-testid="cursor-next"]')
    expect(nextButton.exists()).toBe(true)
    await nextButton.trigger("click")
    await vi.waitFor(() =>
      expect(seen.some((url) => url.searchParams.get("cursor") === "page2")).toBe(true),
    )
    wrapper.unmount()
  })

  it("空态：没有匹配的操作日志", async () => {
    server.use(http.get("/api/operation-logs", () => json(logsPage([], null))))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="operation-logs-empty"]').exists()).toBe(true),
    )
    expect(wrapper.findAll('[data-testid="operation-log-row"]').length).toBe(0)
    wrapper.unmount()
  })

  it("403：按「无权限」五态呈现（不静默回首页）", async () => {
    server.use(
      http.get("/api/operation-logs", () =>
        problemResponse(403, "FORBIDDEN", "只有管理员可以查看操作日志。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="filters"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="operation-log-row"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("插件授权日志：目标列显示平台中文而非 UUID，动作/详情键中文可读且原始码可查", async () => {
    const PLUGIN_LOG = {
      ...ADMIN_LOG,
      id: "01930000-0000-7000-8000-000000000a09",
      action: "oj.plugin.authorization.create",
      target_type: "plugin_authorization",
      target_id: "01a297e4-1111-7000-8000-000000000999",
      detail: { platform: "LUOGU", handle: "luogu_user", status: "PENDING" },
    }
    const UNKNOWN_LOG = {
      ...ADMIN_LOG,
      id: "01930000-0000-7000-8000-000000000a0a",
      action: "future.new_action",
      target_type: "future_target",
      target_id: "biz-key-42",
      detail: { future_key: "保留原样" },
    }
    server.use(http.get("/api/operation-logs", () => json(logsPage([PLUGIN_LOG, UNKNOWN_LOG]))))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="operation-log-row"]')).toHaveLength(2),
    )

    const rows = wrapper.findAll('[data-testid="operation-log-row"]')
    // 主列是动作名；原始动作码在 title 里可对照日志
    expect(rows[0]!.text()).not.toContain("oj.plugin.authorization.create")
    expect(rows[0]!.find('[title="oj.plugin.authorization.create"]').exists()).toBe(true)
    // 目标列：插件授权不露完整 UUID；完整原始值留在 title
    expect(rows[0]!.text()).not.toContain("01a297e4")
    const targetCell = rows[0]!.find('[title*="plugin_authorization"]')
    expect(targetCell.exists()).toBe(true)
    expect(targetCell.attributes("title")).toContain("01a297e4-1111-7000-8000-000000000999")
    // 未收录的动作与目标类型原样显示，不吞不空白
    expect(rows[1]!.text()).toContain("future.new_action")
    expect(rows[1]!.text()).toContain("future_target · biz-key-42")

    await rows[0]!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="log-detail"]')).toBeTruthy(),
    )
    const drawer = document.querySelector('[role="dialog"]') as HTMLElement
    const drawerText = drawer.textContent ?? ""
    expect(drawerText).toContain("01a297e4-1111-7000-8000-000000000999")
    expect(
      document.querySelector('[data-testid="log-detail-action-code"]')?.textContent?.trim(),
    ).toBe("oj.plugin.authorization.create")
    // 常见 detail 键保留原始 key 便于和后端 JSON 对照，值原样展示
    expect(drawerText).toContain("platform")
    expect(drawerText).toContain("LUOGU")
    expect(drawerText).toContain("handle")
    expect(drawerText).toContain("luogu_user")
    wrapper.unmount()
  })

  it("筛选：目标类型下拉含插件授权/OJ绑定/名单等新类型；动作输入提示可填代码", async () => {
    server.use(http.get("/api/operation-logs", () => json(logsPage())))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="operation-log-row"]').length).toBeGreaterThan(0),
    )
    const select = wrapper.get('[data-testid="filter-target-type"]')
    const options = select.findAll("option")
    const values = options.map((option) => option.attributes("value"))
    expect(values).toEqual(
      expect.arrayContaining([
        "user",
        "class",
        "team",
        "task",
        "export_job",
        "system_config",
        "plugin_authorization",
        "oj_account",
        "roster",
      ]),
    )
    const pluginOption = options.find(
      (option) => option.attributes("value") === "plugin_authorization",
    )
    expect(pluginOption).toBeTruthy()
    expect(pluginOption?.text().trim().length).toBeGreaterThan(0)
    const actionInput = wrapper.get('[data-testid="filter-action"]')
    expect(actionInput.attributes("placeholder")?.trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })
})
