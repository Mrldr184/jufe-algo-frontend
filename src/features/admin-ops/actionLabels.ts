/**
 * 后台审计动作码 → 中文文案（唯一真相源）。
 *
 * 码值与后端 writeAudit / recordAudit 写入的 action 一一对应，按域分组维护；
 * 未收录的新动作原样返回动作码，绝不吞掉或猜译。原始码仍需在列表 title 与详情里可查。
 */
const ACTION_LABELS: Record<string, string> = {
  // 班级
  "admin.class.create": "班级 · 新建班级",
  "admin.class.update": "班级 · 修改班级",
  "admin.class.delete": "班级 · 归档班级",
  "admin.class.merge": "班级 · 合并班级",
  // 名单
  "admin.roster.import": "名单 · 导入名单",
  "admin.roster.import_failed": "名单 · 导入失败",
  "admin.roster.clear": "名单 · 清理名单",
  "admin.roster.student.create": "名单 · 新增学生",
  "admin.roster.student.update": "名单 · 修改学生",
  "admin.roster.student.delete": "名单 · 删除学生",
  // 用户与登录
  "iam.user.delete": "用户 · 注销用户",
  "iam.user.update_role_status": "用户 · 修改角色或状态",
  "iam.password.reset": "用户 · 重置密码",
  "iam.password.change": "账号 · 修改密码",
  "iam.username.update": "账号 · 修改用户名",
  "iam.teacher.register": "账号 · 教师注册",
  "auth.claim-register": "账号 · 学生认领注册",
  // 团队
  "team.create": "团队 · 创建团队",
  "team.update": "团队 · 修改团队",
  "team.application.review": "团队 · 审核入队申请",
  "team.member.remove": "团队 · 移除成员",
  "team.owner.transfer": "团队 · 转让队长",
  "team.disband": "团队 · 解散团队",
  "admin.team.update": "团队 · 管理员修改团队",
  "admin.team.member.remove": "团队 · 管理员移除成员",
  "admin.team.owner.transfer": "团队 · 管理员转让队长",
  "admin.team.disband": "团队 · 管理员解散团队",
  // 任务
  "task.create": "任务 · 创建任务",
  "task.update": "任务 · 更新任务",
  "task.archive": "任务 · 归档任务",
  "task.manual_check": "任务 · 人工判定",
  "task.delete": "任务 · 删除任务",
  // 文化与内容
  "culture.article.publish_direct": "文化 · 直接发布文章",
  "culture.article.review": "文化 · 审核文章",
  "culture.article.pin": "文化 · 置顶文章",
  "culture.article.unpin": "文化 · 取消置顶",
  "culture.article.delete": "文化 · 删除文章",
  "culture.honor.create": "文化 · 新建荣誉",
  "culture.honor.update": "文化 · 修改荣誉",
  "culture.honor.delete": "文化 · 删除荣誉",
  "culture.asset.upload": "文化 · 上传素材",
  "content.bulletin.create": "公告 · 发布公告",
  "content.bulletin.update": "公告 · 修改公告",
  "content.bulletin.delete": "公告 · 删除公告",
  "content.broadcast.send": "公告 · 发送广播",
  // 导出
  "export.job.create": "导出 · 创建导出作业",
  "export.job.succeed": "导出 · 导出成功",
  "export.job.failed": "导出 · 导出失败",
  "export.job.cleanup": "导出 · 清理导出文件",
  // OJ 绑定与插件授权
  "oj.binding.unbind": "OJ 绑定 · 解绑",
  "oj.binding.rebind": "OJ 绑定 · 换绑",
  "oj.plugin.authorization.create": "插件授权 · 发起授权",
  "oj.plugin.authorization.revoke": "插件授权 · 撤销授权",
  // 系统
  "admin.system_config.update": "系统配置 · 修改配置",
}

/** 动作中文名；未知动作码或空值原样返回，不吞后端新增动作 */
export const actionLabel = (action: unknown): string => {
  const code = typeof action === "string" ? action : ""
  if (!code) return ""
  return ACTION_LABELS[code.trim()] ?? code
}

/** 已收录动作（测试与筛选提示用） */
export const KNOWN_AUDIT_ACTIONS: ReadonlyArray<string> = Object.keys(ACTION_LABELS)
