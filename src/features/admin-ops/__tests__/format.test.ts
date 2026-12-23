/**
 * 后台审计展示口径：动作码中文映射与回退、目标类型/目标的平台中文、detail 键标签。
 */
import { describe, expect, it } from "vitest"
import {
  AUDIT_TARGET_TYPE_OPTIONS,
  actionLabel,
  detailKeyLabel,
  systemConfigUpdaterText,
  targetText,
  targetTitle,
  targetTypeText,
} from "../format"
import type { OperationLog } from "../api"

const baseLog = (over: Partial<OperationLog>): OperationLog => ({
  id: "01930000-0000-7000-8000-000000000a01",
  actor_id: "01930000-0000-7000-8000-000000000001",
  actor_name: "李老师",
  actor_role: "ADMIN",
  action: "admin.class.create",
  target_type: "class",
  target_id: "01930000-0000-7000-8000-000000000301",
  detail: {},
  request_id: "trace-1",
  created_at: "2026-12-08T10:00:00Z",
  ...over,
})

describe("后台操作日志展示口径", () => {
  it("已知动作码显示中文，未知动作原样返回不吞", () => {
    expect(actionLabel("admin.class.create")).toContain("新建班级")
    expect(actionLabel("admin.roster.import")).toContain("导入名单")
    expect(actionLabel("admin.system_config.update")).toContain("修改配置")
    expect(actionLabel("oj.plugin.authorization.create")).toContain("发起授权")
    expect(actionLabel("oj.plugin.authorization.revoke")).toContain("撤销授权")
    expect(actionLabel("oj.binding.unbind")).toContain("解绑")
    expect(actionLabel("oj.binding.rebind")).toContain("换绑")
    expect(actionLabel("auth.claim-register")).toContain("认领")
    expect(actionLabel("export.job.create")).toContain("创建导出作业")
    expect(actionLabel("admin.class.create")).not.toBe("admin.class.create")
    expect(actionLabel("future.unknown.action")).toBe("future.unknown.action")
    expect(actionLabel("")).toBe("")
    expect(actionLabel(null)).toBe("")
  })

  it("目标类型补齐契约实际写入的新类型，未知类型原样", () => {
    expect(targetTypeText("plugin_authorization")).toBe("插件授权")
    expect(targetTypeText("oj_account")).toBe("OJ 绑定")
    expect(targetTypeText("oj_platform_binding")).toBe("OJ 平台绑定")
    expect(targetTypeText("roster")).toBe("名单")
    expect(targetTypeText("roster_import")).toBe("名单导入")
    expect(targetTypeText("team_application")).toBe("入队申请")
    expect(targetTypeText("culture_honor")).toBe("荣誉")
    expect(targetTypeText("culture_asset")).toBe("文化素材")
    expect(targetTypeText("culture_article")).toBe("文章")
    expect(targetTypeText("bulletin")).toBe("公告")
    expect(targetTypeText("broadcast")).toBe("广播")
    expect(targetTypeText("future_target_type")).toBe("future_target_type")
    const values = AUDIT_TARGET_TYPE_OPTIONS.map((item) => item.value)
    expect(values).toEqual(
      expect.arrayContaining([
        "plugin_authorization",
        "oj_account",
        "oj_platform_binding",
        "roster",
        "system_config",
      ]),
    )
    const pluginOption = AUDIT_TARGET_TYPE_OPTIONS.find(
      (item) => item.value === "plugin_authorization",
    )
    expect(pluginOption?.label).toBe("插件授权")
  })

  it("插件授权目标优先展示平台中文；title 保留原始类型码与完整目标 ID", () => {
    const log = baseLog({
      action: "oj.plugin.authorization.create",
      target_type: "plugin_authorization",
      target_id: "01a297e4-1111-7000-8000-000000000999",
      detail: { platform: "LUOGU", status: "PENDING" },
    })
    expect(targetText(log)).toBe("插件授权 · 洛谷")
    expect(targetText(log)).not.toContain("01a297e4")
    expect(targetTitle(log)).toContain("插件授权 · 洛谷")
    expect(targetTitle(log)).toContain("plugin_authorization")
    expect(targetTitle(log)).toContain("01a297e4-1111-7000-8000-000000000999")
  })

  it("插件授权缺平台/未知平台时回退为类型 · 短 ID，不丢目标", () => {
    const noPlatform = baseLog({
      target_type: "plugin_authorization",
      target_id: "01a297e4-1111-7000-8000-000000000999",
      detail: {},
    })
    expect(targetText(noPlatform)).toBe("插件授权 · 01a297e4…")
    expect(targetTitle(noPlatform)).toContain("plugin_authorization")
    expect(targetTitle(noPlatform)).toContain("01a297e4-1111-7000-8000-000000000999")

    const qoj = baseLog({
      target_type: "plugin_authorization",
      detail: { platform: "QOJ" },
    })
    expect(targetText(qoj)).toBe("插件授权 · QOJ")
  })

  it("普通目标仍是类型 · 短 ID，title 保留完整 ID", () => {
    const log = baseLog({
      target_type: "oj_account",
      target_id: "01930000-0000-7000-8000-000000000123",
    })
    expect(targetText(log)).toBe("OJ 绑定 · 01930000…")
    expect(targetTitle(log)).toBe("OJ 绑定 · 01930000-0000-7000-8000-000000000123")
  })

  it("user 目标主显后端 target_name；缺失才回退类型 · 短 ID", () => {
    const userLog = baseLog({
      target_type: "user",
      target_id: "01930000-0000-7000-8000-000000000123",
      target_name: "张三",
    })
    expect(targetText(userLog)).toBe("张三")
    expect(targetText(userLog)).not.toContain("01930000")
    expect(targetTitle(userLog)).toContain("01930000-0000-7000-8000-000000000123")
    expect(targetText({ ...userLog, target_name: null })).toBe("用户 · 01930000…")
  })

  it("系统配置修改者显示姓名/用户名，系统写入不露 UUID", () => {
    expect(systemConfigUpdaterText({ updated_by: null })).toBe("系统")
    expect(
      systemConfigUpdaterText({
        updated_by: "01930000-0000-7000-8000-000000000001",
        updated_by_name: "张三",
        updated_by_username: "zhangsan",
      }),
    ).toBe("张三 · @zhangsan")
    expect(
      systemConfigUpdaterText({
        updated_by: "01930000-0000-7000-8000-000000000001",
        updated_by_name: null,
        updated_by_username: "zhangsan",
      }),
    ).toBe("zhangsan")
    expect(
      systemConfigUpdaterText({
        updated_by: "01930000-0000-7000-8000-000000000001",
        updated_by_name: null,
        updated_by_username: null,
      }),
    ).toBe("未知用户")
  })

  it("detail 常见键有中文标签，未知键原样返回", () => {
    expect(detailKeyLabel("platform")).toBe("平台")
    expect(detailKeyLabel("handle")).toBe("用户名")
    expect(detailKeyLabel("old_handle")).toBe("原用户名")
    expect(detailKeyLabel("new_handle")).toBe("新用户名")
    expect(detailKeyLabel("status")).toBe("状态")
    expect(detailKeyLabel("deleted_submissions")).toContain("提交")
    expect(detailKeyLabel("deleted_plugin_authorizations")).toContain("插件授权")
    expect(detailKeyLabel("future_key")).toBe("future_key")
    expect(detailKeyLabel("")).toBe("")
  })
})
