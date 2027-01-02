/**
 * 统一总览 → 行视图：只翻译后端事实，不重算过期/绑定，不按平台补按钮。
 */
import { describe, expect, it } from "vitest"
import {
  authorizationSummaryLine,
  bindingStatePresentation,
  toOjSyncRowView,
} from "../syncOverviewView"
import type {
  OjBindingState,
  OjSyncPlatform,
  OjSyncStatus,
  OjSyncSummary,
  PluginAuthorization,
} from "../api"
const baseSync = (over: Partial<OjSyncSummary> = {}): OjSyncSummary => ({
  status: "NEVER",
  last_success_at: null,
  last_attempt_at: null,
  last_finished_at: null,
  pending_full_sync: false,
  needs_rebind: false,
  interrupted: false,
  ...over,
})
const auth = (over: Partial<PluginAuthorization> = {}): PluginAuthorization => ({
  id: "01930000-0000-7000-8000-000000000601",
  platform: "ATCODER",
  status: "ACTIVE",
  effective_status: "ACTIVE",
  scope: "oj.sync",
  created_at: "2026-12-05T02:00:00Z",
  expires_at: null,
  last_used_at: null,
  revoked_at: null,
  client_kind: "userscript",
  client_version: "0.1.5",
  risk_version: null,
  ...over,
})
const item = (over: Partial<OjSyncPlatform> = {}): OjSyncPlatform => ({
  platform: "CODEFORCES",
  channel: "SERVER",
  bound: false,
  binding_state: "UNBOUND",
  account: null,
  public_account: null,
  authorization: null,
  sync: baseSync(),
  failure_code: null,
  failure_message: null,
  submission_count: 0,
  actions: ["BIND_ACCOUNT"],
  ...over,
})
const account = {
  id: "01930000-0000-7000-8000-000000000501",
  username: "tourist",
  bound_at: "2026-12-01T02:00:00Z",
}
describe("绑定状态胶囊", () => {
  it("六种 binding_state 各有诚实文案与色调", () => {
    const states: Array<[OjBindingState, string, string]> = [
      ["BOUND", "已绑定", "ok"],
      ["UNBOUND", "未绑定", "none"],
      ["AUTH_PENDING", "待完成授权", "wait"],
      ["AUTH_EXPIRED", "授权已失效", "bad"],
      ["AUTH_REVOKED", "授权已撤销", "bad"],
      ["LEGACY_ACCOUNT", "历史账号（不可用）", "none"],
    ]
    for (const [state, text, tone] of states) {
      expect(bindingStatePresentation(state)).toEqual({ text, tone })
    }
  })
})
describe("动作模型：完全按后端 actions 顺序映射", () => {
  it("服务端行：同步状态 / 换绑 / 解绑的顺序、外观、标识不变", () => {
    const view = toOjSyncRowView(
      item({
        bound: true,
        binding_state: "BOUND",
        account,
        actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
      }),
    )
    expect(view.actions.map((action) => action.id)).toEqual([
      "VIEW_SYNC",
      "REBIND_ACCOUNT",
      "UNBIND",
    ])
    expect(view.actions.map((action) => action.label)).toEqual(["同步状态", "换绑", "解绑"])
    expect(view.actions.map((action) => action.testId)).toEqual([
      "oj-sync-state",
      "oj-rebind",
      "oj-unbind",
    ])
    expect(view.actions[2]).toMatchObject({ variant: "ghost", danger: true })
    expect(view.actions[0]).toMatchObject({ variant: "ghost", danger: false })
  })
  it("插件行：未绑定引导叫如何绑定、已绑定叫如何同步；动作顺序与空数组不补按钮", () => {
    const unbound = toOjSyncRowView(
      item({
        platform: "ATCODER",
        channel: "PLUGIN",
        binding_state: "AUTH_EXPIRED",
        authorization: auth({ effective_status: "EXPIRED", status: "ACTIVE" }),
        actions: ["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"],
      }),
    )
    expect(unbound.actions.map((action) => action.id)).toEqual([
      "PLUGIN_GUIDE",
      "MANAGE_AUTHORIZATION",
      "UNBIND",
    ])
    expect(unbound.actions[0]).toMatchObject({ label: "如何绑定", testId: "oj-plugin-guide" })
    expect(unbound.actions[1]).toMatchObject({ label: "管理授权", testId: "oj-manage-auth" })

    const bound = toOjSyncRowView(
      item({
        platform: "QOJ",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        authorization: auth({ platform: "QOJ" }),
        actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
      }),
    )
    expect(bound.actions.map((action) => action.id)).toEqual([
      "VIEW_SYNC",
      "MANAGE_AUTHORIZATION",
      "PLUGIN_GUIDE",
      "UNBIND",
    ])
    expect(bound.actions[2]).toMatchObject({ label: "如何同步", testId: "oj-plugin-guide" })
    expect(toOjSyncRowView(item({ actions: [] })).actions).toEqual([])
  })
})
describe("账号 / 授权 / 同步摘要", () => {
  it("服务端渠道公开账号进入标题行数据；无公开账号不提示更新插件", () => {
    const server = toOjSyncRowView(
      item({ bound: true, binding_state: "BOUND", account, public_account: "tourist" }),
    )
    expect(server.publicAccount).toBe("tourist")
    expect(server.publicAccountHint).toBe("")
    expect(server.legacyAccountLabel).toBe("")
    const noPublic = toOjSyncRowView(
      item({ bound: true, binding_state: "BOUND", account, public_account: null }),
    )
    expect(noPublic.publicAccount).toBe("")
    expect(noPublic.publicAccountHint).toBe("")
    expect(noPublic.legacyAccountLabel).toBe("")
  })
  it("插件已绑定且记录公开账号：显示公开账号，不显示提示与历史账号", () => {
    const plugin = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        account,
        public_account: "2325422",
        authorization: auth({ platform: "LUOGU" }),
      }),
    )
    expect(plugin.publicAccount).toBe("2325422")
    expect(plugin.publicAccountHint).toBe("")
    expect(plugin.legacyAccountLabel).toBe("")
  })
  it("插件已绑定但未记录公开账号：提示更新插件并同步一次，历史账号不冒充公开账号", () => {
    const plugin = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        account,
        public_account: null,
        authorization: auth({ platform: "LUOGU" }),
      }),
    )
    expect(plugin.publicAccount).toBe("")
    expect(plugin.publicAccountHint).toBe("主页未显示 · 更新插件并同步一次")
    expect(plugin.legacyAccountLabel).toBe("")
  })
  it("插件未绑定的历史账号保留为历史账号；无账号的未绑定行不显示历史账号", () => {
    const legacy = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        binding_state: "LEGACY_ACCOUNT",
        account,
        public_account: null,
        actions: ["PLUGIN_GUIDE", "UNBIND"],
      }),
    )
    expect(legacy.publicAccount).toBe("")
    expect(legacy.publicAccountHint).toBe("")
    expect(legacy.legacyAccountLabel).toBe("tourist")
    const expired = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        binding_state: "AUTH_EXPIRED",
        account,
        public_account: null,
        authorization: auth({
          platform: "LUOGU",
          status: "ACTIVE",
          effective_status: "EXPIRED",
        }),
      }),
    )
    expect(expired.publicAccountHint).toBe("")
    expect(expired.legacyAccountLabel).toBe("tourist")
    const unbound = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        binding_state: "UNBOUND",
        public_account: null,
      }),
    )
    expect(unbound.legacyAccountLabel).toBe("")
  })
  it("授权行只读 effective_status 且不展示历史有效期：ACTIVE 上次使用、PENDING、REVOKED 撤销时间、EXPIRED 兜底", () => {
    const expired = toOjSyncRowView(
      item({
        platform: "ATCODER",
        channel: "PLUGIN",
        binding_state: "AUTH_EXPIRED",
        authorization: auth({
          status: "ACTIVE",
          effective_status: "EXPIRED",
          expires_at: "2026-12-01T00:00:00Z",
        }),
        actions: ["MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
      }),
    )
    expect(expired.authorizationLine).toBe("已失效")
    expect(expired.authorizationLine).not.toContain("有效期")
    const active = authorizationSummaryLine(
      auth({ expires_at: "2099-12-05T02:00:00Z", last_used_at: "2026-12-08T01:00:00Z" }),
    )
    expect(active).toBe("已生效 · 上次使用 12-08 09:00")
    expect(active).not.toContain("有效期")
    expect(active).not.toContain("2099")
    expect(authorizationSummaryLine(auth())).toBe("已生效")
    expect(
      authorizationSummaryLine(
        auth({ effective_status: "PENDING", status: "PENDING", expires_at: null }),
      ),
    ).toBe("待领取")
    const revoked = authorizationSummaryLine(
      auth({
        effective_status: "REVOKED",
        revoked_at: "2026-12-02T02:00:00Z",
        last_used_at: "2026-12-01T01:00:00Z",
        expires_at: null,
      }),
    )
    expect(revoked).toBe("已撤销 · 撤销于 12-02 10:00")
  })
  it("同步摘要覆盖 NEVER/QUEUED/RUNNING/SUCCEEDED/FAILED", () => {
    const lines = (["NEVER", "QUEUED", "RUNNING", "SUCCEEDED", "FAILED"] as OjSyncStatus[]).map(
      (status) =>
        toOjSyncRowView(
          item({
            sync: baseSync({
              status,
              last_success_at: "2026-12-08T02:00:00Z",
            }),
          }),
        ).syncLine,
    )
    expect(lines).toEqual(["尚未同步", "排队中", "同步中", "上次同步 12-08 10:00", "上次同步失败"])
    expect(toOjSyncRowView(item({ sync: baseSync({ status: "SUCCEEDED" }) })).syncLine).toBe(
      "同步成功",
    )
  })
  it("失败人话只在 FAILED 时出现：已知码优先、未知码带码、可缺 code", () => {
    const known = toOjSyncRowView(
      item({
        sync: baseSync({ status: "FAILED" }),
        failure_code: "FETCH_RATE_LIMITED",
        failure_message: "平台限流",
      }),
    )
    expect(known.failureText).toBe("平台限流，请稍后重试。")
    expect(known.failureCode).toBe("FETCH_RATE_LIMITED")
    const unknown = toOjSyncRowView(
      item({
        sync: baseSync({ status: "FAILED" }),
        failure_code: "FETCH_NEW",
        failure_message: "平台返回了一条新错误，已保留旧数据。",
      }),
    )
    expect(unknown.failureText).toBe("平台返回了一条新错误，已保留旧数据。")
    expect(unknown.failureCode).toBe("FETCH_NEW")
    const messageOnly = toOjSyncRowView(
      item({
        sync: baseSync({ status: "FAILED" }),
        failure_message: "平台返回人机验证，已停止自动重试。",
      }),
    )
    expect(messageOnly.failureText).toBe("平台返回人机验证。")
    expect(messageOnly.failureCode).toBe("")
    const noReason = toOjSyncRowView(item({ sync: baseSync({ status: "FAILED" }) }))
    expect(noReason.failureText).toBe("同步失败，请稍后重试。")
    expect(
      toOjSyncRowView(item({ sync: baseSync({ status: "SUCCEEDED" }), failure_code: "OLD_CODE" }))
        .failureText,
    ).toBe("")
  })
  it("同步中断给中性 hint：有历史成功保留上次同步，从未成功保持尚未同步，均无红字", () => {
    const luogu = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        authorization: auth({ platform: "LUOGU" }),
        sync: baseSync({
          status: "SUCCEEDED",
          interrupted: true,
          last_success_at: "2026-12-08T02:00:00Z",
          last_attempt_at: "2026-12-09T01:00:00Z",
          last_finished_at: "2026-12-09T01:05:00Z",
        }),
      }),
    )
    expect(luogu.syncLine).toBe("上次同步 12-08 10:00")
    expect(luogu.syncHint).toBe(
      "上次同步未完成，不影响授权；下次打开洛谷页面时，如已开启自动同步且到达设定间隔，插件会自动同步；也可在插件面板点「同步」立即继续。",
    )
    expect(luogu.failureText).toBe("")
    expect(luogu.failureCode).toBe("")

    const atcoder = toOjSyncRowView(
      item({
        platform: "ATCODER",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        authorization: auth(),
        sync: baseSync({
          status: "NEVER",
          interrupted: true,
          last_attempt_at: "2026-12-09T01:00:00Z",
          last_finished_at: "2026-12-09T01:05:00Z",
        }),
      }),
    )
    expect(atcoder.syncLine).toBe("尚未同步")
    expect(atcoder.syncHint).toBe(
      "上次同步未完成，不影响授权；下次打开AtCoder页面时，如已开启自动同步且到达设定间隔，插件会自动同步；也可在插件面板点「同步」立即继续。",
    )
    expect(atcoder.failureText).toBe("")
  })
  it("授权撤销后的同步为中性说明而非红字失败；旧缓存缺 interrupted 字段不崩", () => {
    const revoked = toOjSyncRowView(
      item({
        platform: "QOJ",
        channel: "PLUGIN",
        bound: false,
        binding_state: "AUTH_REVOKED",
        authorization: auth({
          platform: "QOJ",
          status: "REVOKED",
          effective_status: "REVOKED",
          revoked_at: "2026-12-02T02:00:00Z",
        }),
        sync: baseSync({
          status: "SUCCEEDED",
          interrupted: true,
          last_success_at: "2026-12-01T01:00:00Z",
          last_attempt_at: "2026-12-02T02:00:00Z",
          last_finished_at: "2026-12-02T02:00:01Z",
        }),
      }),
    )
    expect(revoked.authorizationLine).toBe("已撤销 · 撤销于 12-02 10:00")
    expect(revoked.syncHint).toBe("授权已撤销，同步已停止；重新连接即可恢复，已同步数据保留。")
    expect(revoked.failureText).toBe("")

    const legacySync: Record<string, unknown> = { ...baseSync({ status: "SUCCEEDED" }) }
    delete legacySync.interrupted
    const legacy = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        authorization: auth({ platform: "LUOGU" }),
        sync: legacySync as unknown as OjSyncSummary,
      }),
    )
    expect(legacy.syncHint).toBe("")
    expect(legacy.failureText).toBe("")
    const malformedServer = toOjSyncRowView(
      item({ sync: baseSync({ status: "SUCCEEDED", interrupted: true }) }),
    )
    expect(malformedServer.syncHint).toBe("")
  })
  it("真失败保留红色原因与错误码，不产生中性 hint", () => {
    const failed = toOjSyncRowView(
      item({
        platform: "ATCODER",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        authorization: auth(),
        sync: baseSync({ status: "FAILED", interrupted: false }),
        failure_code: "restart_exceeded",
        failure_message: null,
      }),
    )
    expect(failed.syncLine).toBe("上次同步失败")
    expect(failed.failureText).toBe(
      "页面变化过于频繁，本轮同步已停止；请稍后重试，或在插件面板点「同步」重试。",
    )
    expect(failed.failureCode).toBe("restart_exceeded")
    expect(failed.syncHint).toBe("")
  })
  it("needs_rebind 单独提示；pending_full_sync 只在服务端行标记", () => {
    const view = toOjSyncRowView(
      item({
        bound: true,
        binding_state: "BOUND",
        account,
        sync: baseSync({ status: "FAILED", needs_rebind: true, pending_full_sync: true }),
        failure_code: "FETCH_HANDLE_NOT_FOUND",
        actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
      }),
    )
    expect(view.needsRebindHint).toBe("账号可能已改名或失效，建议换绑后再同步。")
    expect(view.failureText).toBe("平台账号不存在或已改名，请检查绑定的用户名。")
    expect(view.pendingFullSync).toBe(true)
    expect(
      toOjSyncRowView(
        item({
          platform: "LUOGU",
          channel: "PLUGIN",
          sync: baseSync({ pending_full_sync: true }),
        }),
      ).pendingFullSync,
    ).toBe(false)
  })
  it("解绑确认文案按渠道/账号/提交数生成：纯插件无用户名用平台名收尾", () => {
    const server = toOjSyncRowView(
      item({
        bound: true,
        binding_state: "BOUND",
        account,
        submission_count: 12,
        actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
      }),
    )
    expect(server.unbindMessage).toBe(
      "解绑会删除CodeForces在站内的 12 条提交记录（以及 AC、平台统计等其它数据），删除后无法恢复。\n确定解绑 tourist 吗？",
    )
    const plugin = toOjSyncRowView(
      item({
        platform: "ATCODER",
        channel: "PLUGIN",
        bound: true,
        binding_state: "BOUND",
        authorization: auth(),
        submission_count: 0,
        actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
      }),
    )
    expect(plugin.unbindMessage).toBe(
      "解绑会删除AtCoder在站内的全部提交记录（以及 AC、平台统计等其它数据），删除后无法恢复。\n该平台的插件授权也会立即失效，需要重新授权才能继续同步。\n确定解绑 AtCoder 吗？",
    )
    const legacy = toOjSyncRowView(
      item({
        platform: "LUOGU",
        channel: "PLUGIN",
        binding_state: "LEGACY_ACCOUNT",
        account,
        submission_count: 7,
        actions: ["PLUGIN_GUIDE", "UNBIND"],
      }),
    )
    expect(legacy.unbindMessage).toBe(
      "解绑会删除洛谷在站内的 7 条提交记录（以及 AC、平台统计等其它数据），删除后无法恢复。\n该平台的插件授权也会立即失效，需要重新授权才能继续同步。\n确定解绑 tourist 吗？",
    )
  })
  it("行视图保留平台展示目录与原始事实", () => {
    const raw = item({ platform: "LEETCODE", channel: "SERVER", actions: ["BIND_ACCOUNT"] })
    const view = toOjSyncRowView(raw)
    expect(view.label).toBe("力扣")
    expect(view.description).toContain("leetcode.cn")
    expect(view.colorVar).toBe("var(--oj-leetcode)")
    expect(view.channelLabel).toBe("服务端抓取")
    expect(view.raw).toBe(raw)
  })
})
