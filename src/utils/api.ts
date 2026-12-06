/**
 * 集成API请求，通过类似API.user.auth.login(request)的方法进行API请求
 * 统一响应结构(stdResponse)，简化错误处理
 */

import { httpClient, logApiError } from "./http"
import Validate from "../utils/validate"
import { useUserStore } from "@/stores/user"
import { hashPassword } from "@/utils/hash"
import Link from "./link"
import {
  normalizePluginAuthorizationList,
  normalizePluginAuthorizeCodeResult,
  type PluginAuthorizationInfo,
  type PluginAuthorizeCodeRequest,
  type PluginAuthorizeCodeResult,
} from "./pluginSync"
import { normalizePageSize } from "./pagination"
import {
  buildExportParams,
  EXPORT_PLATFORMS,
  fallbackFilename,
  normalizeExportPlatforms,
  toEpochSeconds,
  type ExportFormat,
  type ExportJobStatus,
  type ExportQuery,
  type ExportScope,
} from "./exportQuery"
import type { User as UserProfileGetByIdResponse, platform } from "./type"

const recordLocalPasswordChangeSuccess = (userId: number) => {
  if (typeof window === "undefined" || !userId) return
  const key = `wust-password-change-count:${Number(userId)}`
  const current = Number(localStorage.getItem(key) || 0)
  localStorage.setItem(key, String(Number.isFinite(current) ? current + 1 : 1))
}

export interface stdResponse<T = any> {
  message: string
  success: boolean
  data: T
  [property: string]: any
}

export function normalizeApiError(error: any, fallback: string): string {
  const data = error?.response?.data
  if (typeof data === "string" && data.trim()) {
    return data.trim()
  }

  const candidates = [data?.message, data?.error, data?.reason, data?.code, error?.message]
  const message = candidates.find((value) => typeof value === "string" && value.trim())
  if (message) {
    const normalized = String(message).trim()
    if (/jwt|token/i.test(normalized) && /parse|expired|invalid|unauthorized/i.test(normalized)) {
      return "登录状态已失效，请重新登录"
    }
    return normalized
  }

  const status = Number(error?.response?.status || 0)
  if (status === 401) {
    return "登录状态已失效，请重新登录"
  }
  if (status === 403) return "权限不足，无法完成操作"
  if (status === 404) return "请求资源不存在"
  if (status >= 500) return "服务器开小差了，请稍后再试"
  return fallback
}

/**
 * 教师注册（POST /api/user/auth/register，二期起只认教师邀请码）。
 * 学生认领走 claimRegister；这里不再收邮箱（后端也不再使用）。
 */
export interface UserAuthRegisterRequest {
  inviteCode: string
  name: string
  password: string
  passwordConfirm: string
  username: string
  [property: string]: any
}

export interface UserAuthRegisterResponse {
  message: string
  success: boolean
  [property: string]: any
}

/** 学生认领注册（POST /api/user/auth/claim-register）：学号 + 姓名匹配已导入名单。 */
export interface UserAuthClaimRegisterRequest {
  /** 7 位或 10 位学号，两种格式都接受（入库双写） */
  studentNo: string
  /** 名单中的真实姓名（trim 后精确匹配） */
  name: string
  username: string
  password: string
  passwordConfirm: string
}

/** 认领成功结果：班级是否已从名单带出（缺选班班时提示待补录）。 */
export interface UserAuthClaimRegisterResult {
  userId: number
  classAssigned: boolean
  electiveAssigned: boolean
}

export interface UserAuthLoginRequest {
  password: string
  username: string
  [property: string]: any
}

export interface UserAuthLoginResponse {
  /** @deprecated 路线 A 后后端恒返回空串，前端不得再依赖 */
  jwtToken?: string
  message: string
  success: boolean
  [property: string]: any
}

/** GET /api/user/auth/me 返回的当前会话用户信息（二期扩展学籍与班级字段） */
export interface UserAuthMeData {
  userId: number
  username: string
  name: string
  email: string
  avatar: string
  roleId: number
  /** 7 位学号（教师 / 管理员可为空） */
  studentId7: string
  /** 10 位学号（教师 / 管理员可为空） */
  studentId10: string
  /** 当前行政班 */
  classId: number
  className: string
  classCollege: string
  classMajor: string
  /** 当前选班班 */
  electiveClassId: number
  electiveClassName: string
  /** 账号状态：active / left / graduated / disabled */
  status: string
  isTest: boolean
  [property: string]: any
}

export interface UserProfileUpdateRequest {
  avatar: string
  email: string
  name: string
  userId: number
  password?: string
  [property: string]: any
}

export interface UserProfileUpdateResponse {
  code: string
  message: string
  [property: string]: any
}

export interface UserProfileChangePasswordRequest {
  userId: number
  oldPassword?: string
  newPassword: string
  newPasswordConfirm?: string
}

export interface UserProfileChangePasswordResponse {
  success: boolean
  message: string
}

export interface UserProfileDeleteResponse {
  success: boolean
  message: string
}

export interface UserProfileListResponse {
  list: List[]
  total: number
  totalPage: number
  currentPage: number
  [property: string]: any
}

export interface List {
  avatar: string
  lastSubmit: string
  name: string
  roleId?: number
  userId: number
  username: string
  [property: string]: any
}

export interface CoreSubmitLogGetByIdResponse {
  data: CoreSubmitLogGetByIdData[]
  [property: string]: any
}

export interface CoreSubmitLogGetByIdData {
  contest: string
  id: number
  lang: string
  platform: platform
  problem: string
  status: string
  submitId: string
  time: string
  userId: number
  [property: string]: any
}

export interface CodeSpiderSetRequest {
  platform: platform
  userId: number
  username: string
  [property: string]: any
}

export interface CodeSpiderSetResponse {
  code: number
  message: string
  [property: string]: any
}

export interface CodeSpiderUpdateResponse {
  code: string
  message: string
  jobId?: number
  platform?: string
  [property: string]: any
}

export interface SpiderJobInfo {
  jobId: number
  userId: number
  requesterId: number
  source: "manual" | "cron" | "bind" | string
  status: "queued" | "running" | "success" | "failed" | string
  needAll: boolean
  currentPlatform: string
  totalPlatforms: number
  finishedPlatforms: number
  error: string
  createdAt: number
  startedAt: number
  finishedAt: number
  updatedAt: number
  [property: string]: any
}

export interface SpiderJobResponse {
  code: number
  message: string
  data: SpiderJobInfo
  [property: string]: any
}

export interface SpiderRetryResponse {
  code: number
  message: string
  jobId: number
  [property: string]: any
}

export interface SpiderJobsResponse {
  code: number
  message: string
  data: SpiderJobInfo[]
  total: number
  [property: string]: any
}

export interface SpiderHealthResponse {
  code: number
  message: string
  status: "ok" | "warn" | "failed" | string
  queued: number
  running: number
  failedToday: number
  generatedAt: number
  [property: string]: any
}

export interface SpiderSyncStatusInfo {
  platform: platform
  username: string
  status: "never" | "queued" | "running" | "success" | "failed" | string
  lastStartedAt: number
  lastFinishedAt: number
  lastSuccessAt: number
  lastError: string
  lastFetchedCount: number
  lastSkippedCount?: number
  isStale: boolean
  canViewError: boolean
  updatedAt: number
  [property: string]: any
}

/** POST /core/spider/unbind 响应：彻底删除该平台绑定与抓取数据 */
export interface SpiderUnbindResponse {
  code: number
  message: string
  userId: number
  platform: string
  removed: boolean
  [property: string]: any
}

export interface SpiderAuditItem {
  platform: platform
  username: string
  status: string
  lastStartedAt: number
  lastFinishedAt: number
  lastSuccessAt: number
  lastRawFetchedCount: number
  lastFetchedCount: number
  lastSkippedCount: number
  lastError: string
  rawSubmitCount: number
  distinctSubmitCount: number
  acceptedSubmitCount: number
  distinctAcCount: number
  invalidRowCount: number
  filteredDuplicateCount: number
  filteredAbnormalCount: number
  countPolicy: string[]
  filterReasons: string[]
  auditNotes: string[]
  isStale: boolean
}

export interface SpiderAuditResponse {
  code: number
  message: string
  userId: number
  staleAfterSeconds: number
  data: SpiderAuditItem[]
}

export interface StatisticExplanationResponse {
  code: number
  message: string
  title: string
  summary: string
  bullets: string[]
  generatedAt: number
}

export interface StatisticPlatformDetailRecord {
  id: number
  submitId: string
  platform: platform
  problem: string
  problemKey: string
  contest: string
  lang: string
  status: string
  time: number
  includedInAc: boolean
  auditReason: string
}

export interface StatisticProblemRecord {
  problemKey: string
  problem: string
  firstAcAt: number
  acceptedSubmits: number
  totalSubmits: number
}

export interface StatisticPlatformDetailResponse {
  code: number
  message: string
  userId: number
  platform: platform
  mode: "ac" | "submit" | string
  page: number
  pageSize: number
  total: number
  summary: {
    rawSubmits: number
    acceptedSubmits: number
    distinctSubmitted: number
    distinctAc: number
    filteredDuplicate: number
    filteredInvalid: number
  }
  policy: string[]
  records: StatisticPlatformDetailRecord[]
  problems: StatisticProblemRecord[]
}

export interface StatisticCacheStatusResponse {
  code: number
  message: string
  userId: number
  generatedAt: number
  keys: {
    key: string
    exists: boolean
    ttl: number
  }[]
}

export interface StatisticCacheClearResponse {
  code: number
  message: string
  userId: number
  deletedKeys: number
}

export interface SpiderStatusResponse {
  code: number
  message: string
  data: SpiderSyncStatusInfo[]
  staleAfterSeconds: number
  generatedAt: number
  [property: string]: any
}

export interface CoreStatisticHeatmapRequest {
  endDate: string
  isAc: boolean
  startDate: string
  userId?: number
  [property: string]: any
}

export interface CoreStatisticHeatmapResponse {
  code: string
  data: Datum[]
  [property: string]: any
}

export interface Datum {
  count: number
  date: string
  [property: string]: any
}

export interface CoreStatisticPeriodResponse {
  code: string
  data: CoreStatisticPeriodData
  [property: string]: any
}

export interface CoreStatisticPlatformPeriodResponse {
  code: string
  data: CoreStatisticPlatformPeriodItem[]
  [property: string]: any
}

export interface CoreStatisticTeamPeriodResponse {
  code: number
  message: string
  members: CoreStatisticTeamPeriodItem[]
  total: CoreStatisticTeamPeriodItem
}

export interface CoreStatisticTeamPeriodItem {
  userId: number
  ac: CoreStatisticPeriodItem
  submit: CoreStatisticPeriodItem
  waTotal: number
}

export interface CoreStatisticPlatformPeriodItem {
  platform: platform
  ac: CoreStatisticPeriodItem
  submit: CoreStatisticPeriodItem
  [property: string]: any
}

export interface CoreStatisticPeriodData {
  ac: CoreStatisticPeriodItem
  submit: CoreStatisticPeriodItem
  [property: string]: any
}

export interface CoreStatisticPeriodItem {
  lastMonth: number
  lastWeek: number
  lastYear: number
  thisMonth: number
  thisWeek: number
  thisYear: number
  today: number
  total: number
  [property: string]: any
}

/** 排行榜模式：用户 / 班级 / 团队（B5 重写，spec §10.2）。 */
export type RankingMode = "user" | "class" | "team"

/**
 * 批量排行榜请求（GET /core/statistic/ranking，后端一次聚合 + 内存分页，pageSize ≤50）。
 * mode=user 支持 classId（班级内用户榜）或 teamId（团队内用户榜），二者不能同时指定；
 * mode=class/team 时对应 id 作为单对象过滤。
 */
export interface CoreStatisticRankingRequest {
  mode?: RankingMode | string
  classId?: number
  teamId?: number
  page?: number
  pageSize?: number
  /** 排序时间窗：life=生涯（缺省） / week=本周；由后端 C2 排序（前端不再本地重排全局榜） */
  sort?: "life" | "week"
  [property: string]: any
}

/**
 * 排行榜行（B5 契约）：
 * - user 行：userId/username/name/avatar/acCount/submitCount/lastSubmitTime/period；
 * - class 行：classId/className(=name)/classType/members/totalAc/avgAc/weekAc（v1 起已移除该维度字段）；
 * - team 行：teamId/teamName(=name)/members/totalAc/avgAc/weekAc。
 */
export interface CoreStatisticRankingItem {
  id: number
  userId?: number
  username?: string
  name: string
  avatar: string
  describe?: string
  classId?: number
  className?: string
  electiveClassId?: number
  electiveClassName?: string
  classType?: "admin" | "elective" | string
  teamId?: number
  teamName?: string
  totalAc?: number
  avgAc?: number
  weekAc?: number
  acCount: number
  submitCount: number
  lastSubmitTime: number
  members: number
  period?: CoreStatisticPeriodData
  [property: string]: any
}

export interface CoreStatisticRankingData {
  mode: RankingMode | string
  page: number
  pageSize: number
  total: number
  list: CoreStatisticRankingItem[]
  [property: string]: any
}

export interface CoreStatisticRankingResponse {
  code: number
  message: string
  data: CoreStatisticRankingData
  [property: string]: any
}

/** 班级详情 — 汇总条（GET /core/statistic/class-detail，spec §10.4）。 */
export interface CoreStatisticClassDetailSummary {
  classId: number
  className: string
  /** admin=行政班 / elective=选班班 */
  classType: string
  members: number
  totalAc: number
  /** 人均生涯 AC（向下取整） */
  avgAc: number
  weekAc: number
}

/** 班级成员行（同时作为班内榜，按生涯 AC 降序；不返回学号） */
export interface CoreStatisticClassMemberRow {
  rank: number
  userId: number
  username: string
  name: string
  avatar: string
  totalAc: number
  weekAc: number
  /** 最近提交 Unix 秒（无提交为 0） */
  lastSubmitTime: number
}

/** 每日序列点（热力图 / 活跃曲线用，上海自然日 YYYY-MM-DD） */
export interface CoreStatisticDailyPoint {
  date: string
  count: number
}

export interface CoreStatisticClassDetailData {
  summary: CoreStatisticClassDetailSummary
  /** 成员表 = 班内榜；按生涯 AC 降序 */
  members: CoreStatisticClassMemberRow[]
  /** 近 365 天每日 AC 合计（力扣无历史逐日 AC，只含 submit_logs 明细） */
  dailyAc: CoreStatisticDailyPoint[]
  /** 近 365 天每日活跃人数（任意提交 ∪ 力扣日汇总，按用户去重） */
  dailyActive: CoreStatisticDailyPoint[]
}

export interface CoreStatisticClassDetailResponse {
  code: number
  message: string
  data: CoreStatisticClassDetailData
  [property: string]: any
}

/** 本班团队行（队长当前属于该班的 active 团队，class-teams） */
export interface CoreStatisticClassTeamRow {
  teamId: number
  teamName: string
  leaderId: number
  leaderName: string
  members: number
  totalAc: number
  avgAc: number
  weekAc: number
}

export interface CoreStatisticClassTeamsData {
  classId: number
  className: string
  classType: string
  teams: CoreStatisticClassTeamRow[]
}

export interface CoreStatisticClassTeamsResponse {
  code: number
  message: string
  data: CoreStatisticClassTeamsData
  [property: string]: any
}

/* ------------------------------------------------------------------------- */
/* 二期团队（申请制，spec §7；后端 B2 已重写，契约以 openapi Team / AdminTeam 为准） */
/* 响应为扁平结构 { code, message, ...字段 }，这里统一转成 stdResponse.data。      */
/* ------------------------------------------------------------------------- */

/** 团队基础信息（详情 / 我的团队共用） */
export interface TeamInfo {
  id: number
  name: string
  intro: string
  announcement: string
  leaderId: number
  leaderName: string
  status: "active" | "disbanded" | string
  members: number
  createdAt: number
  updatedAt: number
}

/** 团队成员行：含生涯 AC 与本周 AC，供队内成员表直接渲染（B5 前不接团队排行） */
export interface TeamMemberInfo {
  userId: number
  username: string
  name: string
  avatar: string
  role: "leader" | "member" | string
  joinedAt: number
  totalAc: number
  weekAc: number
}

/** 团队统计：本周 AC 合计 / 人均 AC / 本周活跃成员 / 成员生涯 AC 合计 */
export interface TeamStatsInfo {
  weekAc: number
  avgAc: number
  activeMembers: number
  totalAc: number
  members: number
}

/** 当前用户对某团队的加入状态：未申请 / 已申请待审批 / 成员 / 组长 */
export type TeamMyStatus = "none" | "applied" | "member" | "leader"

/** 入队申请状态 */
export type TeamApplicationStatus = "pending" | "approved" | "rejected" | "cancelled"

/** 入队申请（我的申请 / 组长待审批共用） */
export interface TeamApplicationInfo {
  id: number
  teamId: number
  teamName: string
  userId: number
  userName: string
  reason: string
  status: TeamApplicationStatus | string
  /** 学生端红点：结果是否已被申请人查看 */
  viewedByApplicant: boolean
  /** 学生端红点：结果未读 */
  unread: boolean
  createdAt: number
  reviewedAt: number
}

/** 团队列表行 */
export interface TeamListItem {
  id: number
  name: string
  intro: string
  leaderId: number
  leaderName: string
  /** 含队长 */
  members: number
  myStatus: TeamMyStatus | string
  createdAt: number
}

export interface TeamListRequest {
  keyword?: string
  sort?: "created" | "members"
  page?: number
  pageSize?: number
}

export interface TeamListData {
  page: number
  pageSize: number
  total: number
  list: TeamListItem[]
}

/** 团队详情（组长 / 管理员额外拿到 pendingApplications） */
export interface TeamDetailData {
  team: TeamInfo
  members: TeamMemberInfo[]
  stats: TeamStatsInfo
  myStatus: TeamMyStatus | string
  myApplication: TeamApplicationInfo | null
  pendingApplications: TeamApplicationInfo[]
  pendingCount: number
}

/** 我的团队 + 我的申请状态 + 组长待审批数（侧栏空间位 / 红点共用） */
export interface TeamMyData {
  team: TeamInfo | null
  myRole: "" | "leader" | "member" | string
  stats: TeamStatsInfo
  applications: TeamApplicationInfo[]
  pendingReviewCount: number
  unreadResults: number
}

export interface TeamApplicationsRequest {
  page?: number
  pageSize?: number
}

export interface TeamApplicationsData {
  page: number
  pageSize: number
  total: number
  unreadCount: number
  list: TeamApplicationInfo[]
}

/** 团队红点：组长=待审批数；其他人=我的申请结果未读数；count 为侧栏显示值 */
export interface TeamBadgeData {
  count: number
  pendingReview: number
  unreadResults: number
}

export interface TeamCreateRequest {
  name: string
  intro?: string
}

export interface TeamCreateResult {
  teamId: number
  name: string
}

export interface TeamApplyRequest {
  teamId: number
  reason?: string
}

export interface TeamReviewRequest {
  applicationId: number
  approve: boolean
}

export interface TeamReviewResult {
  applicationId: number
  status: string
}

export interface TeamMemberRemoveRequest {
  teamId: number
  userId: number
}

export interface TeamLeaveRequest {
  teamId: number
}

export interface TeamTransferRequest {
  teamId: number
  userId: number
}

export interface TeamDisbandRequest {
  teamId: number
  /** 二次确认：必须等于当前队名 */
  confirmName: string
}

export interface TeamUpdateRequest {
  teamId: number
  name?: string
  intro?: string
  announcement?: string
}

/** 管理员后台团队行（含已解散团队，供 F6 治理页复用） */
export interface AdminTeamListItem {
  id: number
  name: string
  intro: string
  leaderId: number
  leaderName: string
  members: number
  status: "active" | "disbanded" | string
  createdAt: number
}

export interface AdminTeamListRequest {
  keyword?: string
  status?: "active" | "disbanded"
  page?: number
  pageSize?: number
}

export interface AdminTeamListData {
  page: number
  pageSize: number
  total: number
  list: AdminTeamListItem[]
}

/* ------------------------------------------------------------------------- */
/* 二期后台（B1/B6）：班级 / 后台用户 / 名单导入 / 用户当前团队映射            */
/* 响应为扁平 { code, message, ... }（B1/B6 手写接口），这里统一封装成 data。  */
/* ------------------------------------------------------------------------- */

export type ClassType = "admin" | "elective"
export type RosterKind = ClassType
export type RosterBatchStatus = "previewed" | "committed" | "failed"
export type AdminUserStatus = "active" | "left" | "graduated" | "disabled"

/** 班级行（GET /api/user/classes；staff 可读；v1 已精简为 类型/名称/学院/专业） */
export interface ClassListItem {
  id: number
  type: ClassType | string
  name: string
  college: string
  major: string
  /** 当前引用该班的未删除用户数（含离校/毕业，用于删除保护） */
  members: number
}

export interface ClassListData {
  list: ClassListItem[]
}

export interface ClassListRequest {
  type?: ClassType | ""
}

/** 用户当前团队只读映射（GET /api/user/team/of-user；未加入团队 team=null） */
export interface TeamOfUserData {
  team: { teamId: number; teamName: string } | null
}

/** 后台用户行（邮箱仅管理员可见） */
export interface AdminUserItem {
  userId: number
  username: string
  name: string
  email: string
  avatar: string
  roleId: number
  roleName: string
  studentId7: string
  studentId10: string
  classId: number
  className: string
  electiveClassId: number
  electiveClassName: string
  status: AdminUserStatus | string
  isTest: boolean
  createdAt: number
}

export interface AdminUserListRequest {
  page?: number
  pageSize?: number
  keyword?: string
  classId?: number
  /** "0" / "1" / "2" / "3"；不传为全部 */
  roleId?: string
  status?: AdminUserStatus | ""
}

export interface AdminUserListData {
  page: number
  pageSize: number
  total: number
  list: AdminUserItem[]
}

/** 修改用户学号/班级/角色/状态/is_test（后端按字段是否存在做更新） */
export interface AdminUserUpdateOrgRequest {
  userId: number
  studentId7?: string
  studentId10?: string
  /** 0 表示清空行政班 */
  classId?: number
  /** 0 表示清空选班班 */
  electiveClassId?: number
  status?: AdminUserStatus | string
  roleId?: number
  isTest?: boolean
}

export interface AdminUserResetPasswordData {
  /** 一次性临时密码，仅本次响应可见 */
  tempPassword: string
}

export interface AdminClassCreateRequest {
  type: ClassType | string
  name: string
  college?: string
  major?: string
}

export interface AdminClassUpdateRequest {
  classId: number
  name?: string
  college?: string
  major?: string
}

export interface AdminClassActionData {
  classId: number
  /** merge 时迁移的成员数 */
  movedUsers: number
}

/** 名单预览差异行（新增 / 变更共用；v1 无移除分组） */
export interface RosterPreviewRow {
  rowNo: number
  /** 7 位学号：由单列 student_id 的 DB 生成列派生，只读 */
  studentId7: string
  /** 10 位学号：v1 单列 student_id 原值，只读 */
  studentId10: string
  name: string
  college?: string
  major?: string
  className: string
  /** 变更行附旧值 */
  oldName?: string
  oldCollege?: string
  oldMajor?: string
  oldClassName?: string
}

export interface RosterPreviewData {
  batchId: number
  kind: RosterKind | string
  fileName: string
  total: number
  added: number
  updated: number
  /** 与最近一条 committed 记录完全一致的行数（只给计数） */
  unchanged: number
  /** 文件内重复学号行号（整批拒绝时后端返回 400） */
  duplicates: number[]
  addedRows: RosterPreviewRow[]
  updatedRows: RosterPreviewRow[]
}

export interface RosterCommitRequest {
  batchId: number
}

export interface RosterCommitData {
  added: number
  updated: number
  unchanged: number
}

export interface RosterBatchItem {
  id: number
  kind: RosterKind | string
  fileName: string
  uploadedBy: number
  totalRows: number
  addedRows: number
  updatedRows: number
  status: RosterBatchStatus | string
  createdAt: number
  committedAt: number
}

/** 批次详情元信息（GET /user/admin/roster/batch） */
export interface RosterBatchMeta {
  id: number
  kind: RosterKind | string
  fileName: string
  fileSha256: string
  templateVersion: string
  parserVersion: string
  status: RosterBatchStatus | string
  total: number
  added: number
  updated: number
  unchanged: number
  createdAt: number
  committedAt: number
}

export interface RosterBatchDiff {
  addedRows: RosterPreviewRow[]
  updatedRows: RosterPreviewRow[]
}

/** diff=null 表示该批次没有 diff_json（解析失败/早期批次），需重新上传预览 */
export interface RosterBatchDetailData {
  batch: RosterBatchMeta
  diff: RosterBatchDiff | null
}

export interface RosterBatchListRequest {
  page?: number
  pageSize?: number
  status?: RosterBatchStatus | ""
  /** 名单类型（admin/elective）；空=全部。与 status 取交集，非法值后端 400（前端只发白名单值） */
  kind?: RosterKind | ""
}

export interface RosterBatchListData {
  page: number
  pageSize: number
  total: number
  list: RosterBatchItem[]
}

/* ------------------------------------------------------------------------- */
/* 二期文化板块（spec §9 / openapi Culture；后端 B4 已实现）                      */
/* 响应为 { code, message, data }，这里统一转成 stdResponse.data。               */
/* ------------------------------------------------------------------------- */

/** 5 栏目：新闻活动 / 题解心得 / 图集照片 / 荣誉墙 / 社团介绍 */
export type CultureCategory = "news" | "note" | "gallery" | "honor" | "club"
/** 文章状态：draft|pending|published|rejected|archived（archived 预留未使用） */
export type CultureStatus = "draft" | "pending" | "published" | "rejected" | "archived"

/** 文化文章列表行（列表不返回正文；我的投稿 / 审核列表带 contentMd 与驳回理由） */
export interface CultureArticleItemInfo {
  id: number
  category: CultureCategory | string
  title: string
  summary: string
  contentMd?: string
  coverAssetId: number
  /** /api/core/culture/asset?id= 相对地址（空=无封面） */
  coverUrl: string
  tags: string[]
  status: CultureStatus | string
  pinned: boolean
  authorId: number
  authorName: string
  authorAvatar: string
  /** unix 秒；0=未发布 */
  publishedAt: number
  createdAt: number
  updatedAt: number
  viewCount: number
  likeCount: number
  favoriteCount: number
  liked: boolean
  favorited: boolean
  /** 仅我的投稿 / 审核列表返回 */
  rejectReason: string
}

/** 文章详情：列表字段 + 当前用户可执行动作 */
export interface CultureArticleDetailInfo extends CultureArticleItemInfo {
  reviewerId: number
  canEdit: boolean
  canDelete: boolean
  /** 仅待审且当前用户为教师/助教/管理员 */
  canReview: boolean
  canPin: boolean
}

export interface CultureListRequest {
  /** 空 / all = 全部（honor 不在普通列表，前端不要传 honor） */
  category?: CultureCategory | "all" | ""
  page?: number
  pageSize?: number
}

export interface CultureStatusListRequest {
  /** 默认全部；all/draft/pending/published/rejected/archived */
  status?: CultureStatus | "all" | ""
  page?: number
  pageSize?: number
}

export interface CultureListData {
  page: number
  pageSize: number
  total: number
  list: CultureArticleItemInfo[]
}

/** 投稿 / 发布入参（学生投稿 → pending；教师/助教/管理员直接 published） */
export interface CultureCreateRequest {
  category: CultureCategory | string
  title: string
  summary?: string
  /** Markdown 源（≤200KB，后端只存不渲染） */
  contentMd?: string
  /** 封面图 assetId（0=无封面） */
  coverAssetId?: number
  tags?: string[]
  /** 仅教师/管理员可置顶，且最多 3 篇 */
  pinned?: boolean
}

/** 编辑入参：只提交出现的字段（后端按指针做局部更新） */
export interface CultureUpdateRequest {
  id: number
  category?: CultureCategory | string
  title?: string
  summary?: string
  contentMd?: string
  coverAssetId?: number
  tags?: string[]
  pinned?: boolean
}

export interface CultureMutationData {
  id: number
  status: CultureStatus | string
}

export interface CultureReviewRequest {
  id: number
  approve: boolean
  /** approve=false 时必填（≤500 字） */
  reason?: string
}

export interface CultureLikeData {
  liked: boolean
  likeCount: number
}

export interface CultureFavoriteData {
  favorited: boolean
  favoriteCount: number
}

/** 文化待审红点（教师/助教/管理员；学生 403） */
export interface CultureBadgeData {
  count: number
}

export interface CultureHonorMemberInfo {
  userId: number
  name: string
  username: string
  avatar: string
}

/** 荣誉墙记录（结构化获奖记录） */
export interface CultureHonorInfo {
  id: number
  contestName: string
  awardLevel: string
  memberUserIds: number[]
  members: CultureHonorMemberInfo[]
  /** YYYY-MM-DD（空=未填） */
  awardDate: string
  certificateAssetId: number
  certificateUrl: string
  /** 关联荣誉长文 ID（0=无） */
  articleId: number
  articleTitle: string
  link: string
  createdBy: number
  createdAt: number
  updatedAt: number
}

export interface CultureHonorListRequest {
  page?: number
  pageSize?: number
}

export interface CultureHonorListData {
  page: number
  pageSize: number
  total: number
  list: CultureHonorInfo[]
}

/** 荣誉记录创建 / 修改入参（仅教师/管理员） */
export interface CultureHonorInput {
  id?: number
  contestName: string
  awardLevel: string
  memberUserIds?: number[]
  /** YYYY-MM-DD，空=不填 */
  awardDate?: string
  certificateAssetId?: number
  articleId?: number
  link?: string
}

export interface CultureHonorMutationData {
  id: number
}

/** 图片上传结果（url 为 /api/core/culture/asset?id= 相对地址） */
export interface CultureAssetUploadData {
  assetId: number
  url: string
}

const emptyCultureArticle = (): CultureArticleItemInfo => ({
  id: 0,
  category: "news",
  title: "",
  summary: "",
  contentMd: "",
  coverAssetId: 0,
  coverUrl: "",
  tags: [],
  status: "published",
  pinned: false,
  authorId: 0,
  authorName: "",
  authorAvatar: "",
  publishedAt: 0,
  createdAt: 0,
  updatedAt: 0,
  viewCount: 0,
  likeCount: 0,
  favoriteCount: 0,
  liked: false,
  favorited: false,
  rejectReason: "",
})

const emptyCultureListData = (page = 1, pageSize = 10): CultureListData => ({
  page,
  pageSize,
  total: 0,
  list: [],
})

const normalizeCultureArticle = (raw: unknown): CultureArticleItemInfo => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    ...emptyCultureArticle(),
    id: Number(record.id) || 0,
    category: String(record.category || "news"),
    title: String(record.title || ""),
    summary: String(record.summary || ""),
    contentMd: String(record.contentMd || ""),
    coverAssetId: Number(record.coverAssetId) || 0,
    coverUrl: String(record.coverUrl || ""),
    tags: Array.isArray(record.tags) ? record.tags.map((tag: unknown) => String(tag)) : [],
    status: String(record.status || "published"),
    pinned: Boolean(record.pinned),
    authorId: Number(record.authorId) || 0,
    authorName: String(record.authorName || ""),
    authorAvatar: String(record.authorAvatar || ""),
    publishedAt: Number(record.publishedAt) || 0,
    createdAt: Number(record.createdAt) || 0,
    updatedAt: Number(record.updatedAt) || 0,
    viewCount: Number(record.viewCount) || 0,
    likeCount: Number(record.likeCount) || 0,
    favoriteCount: Number(record.favoriteCount) || 0,
    liked: Boolean(record.liked),
    favorited: Boolean(record.favorited),
    rejectReason: String(record.rejectReason || ""),
  }
}

const normalizeCultureListData = (
  raw: unknown,
  page: number,
  pageSize: number,
): CultureListData => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    page: Number(record.page) || page,
    pageSize: Number(record.pageSize) || pageSize,
    total: Number(record.total) || 0,
    list: Array.isArray(record.list) ? record.list.map(normalizeCultureArticle) : [],
  }
}

/** B6 班级行归一化（字段缺失时给安全默认值） */
const normalizeClassItem = (raw: unknown): ClassListItem => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    id: Number(record.id) || 0,
    type: String(record.type || "admin"),
    name: String(record.name || ""),
    college: String(record.college || ""),
    major: String(record.major || ""),
    members: Number(record.members) || 0,
  }
}

/** 后台用户行归一化 */
const normalizeAdminUserItem = (raw: unknown): AdminUserItem => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    userId: Number(record.userId) || 0,
    username: String(record.username || ""),
    name: String(record.name || ""),
    email: String(record.email || ""),
    avatar: String(record.avatar || ""),
    roleId: Number(record.roleId) || 0,
    roleName: String(record.roleName || ""),
    studentId7: String(record.studentId7 || ""),
    studentId10: String(record.studentId10 || ""),
    classId: Number(record.classId) || 0,
    className: String(record.className || ""),
    electiveClassId: Number(record.electiveClassId) || 0,
    electiveClassName: String(record.electiveClassName || ""),
    status: String(record.status || "active"),
    isTest: Boolean(record.isTest),
    createdAt: Number(record.createdAt) || 0,
  }
}

/** 名单预览差异行归一化（v1：新增/变更共用；无移除） */
const normalizeRosterRow = (raw: unknown): RosterPreviewRow => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    rowNo: Number(record.rowNo) || 0,
    studentId7: String(record.studentId7 || ""),
    studentId10: String(record.studentId10 || ""),
    name: String(record.name || ""),
    college: String(record.college || ""),
    major: String(record.major || ""),
    className: String(record.className || ""),
    oldName: String(record.oldName || ""),
    oldCollege: String(record.oldCollege || ""),
    oldMajor: String(record.oldMajor || ""),
    oldClassName: String(record.oldClassName || ""),
  }
}

/** 名单预览响应归一化（扁平结构；v1 已精简字段） */
const normalizeRosterPreview = (body: any): RosterPreviewData => ({
  batchId: Number(body?.batchId) || 0,
  kind: String(body?.kind || ""),
  fileName: String(body?.fileName || ""),
  total: Number(body?.total) || 0,
  added: Number(body?.added) || 0,
  updated: Number(body?.updated) || 0,
  unchanged: Number(body?.unchanged) || 0,
  duplicates: Array.isArray(body?.duplicates)
    ? body.duplicates.map((row: unknown) => Number(row) || 0)
    : [],
  addedRows: Array.isArray(body?.addedRows) ? body.addedRows.map(normalizeRosterRow) : [],
  updatedRows: Array.isArray(body?.updatedRows) ? body.updatedRows.map(normalizeRosterRow) : [],
})

/** 名单批次行归一化（v1：仅保留有效计数） */
const normalizeRosterBatch = (raw: unknown): RosterBatchItem => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    id: Number(record.id) || 0,
    kind: String(record.kind || ""),
    fileName: String(record.fileName || ""),
    uploadedBy: Number(record.uploadedBy) || 0,
    totalRows: Number(record.totalRows) || 0,
    addedRows: Number(record.addedRows) || 0,
    updatedRows: Number(record.updatedRows) || 0,
    status: String(record.status || "previewed"),
    createdAt: Number(record.createdAt) || 0,
    committedAt: Number(record.committedAt) || 0,
  }
}

/** 批次详情元信息归一化 */
const normalizeRosterBatchMeta = (raw: unknown): RosterBatchMeta => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    id: Number(record.id) || 0,
    kind: String(record.kind || ""),
    fileName: String(record.fileName || ""),
    fileSha256: String(record.fileSha256 || ""),
    templateVersion: String(record.templateVersion || ""),
    parserVersion: String(record.parserVersion || ""),
    status: String(record.status || "previewed"),
    total: Number(record.total) || 0,
    added: Number(record.added) || 0,
    updated: Number(record.updated) || 0,
    unchanged: Number(record.unchanged) || 0,
    createdAt: Number(record.createdAt) || 0,
    committedAt: Number(record.committedAt) || 0,
  }
}

/** 从 Blob 错误体里解析后端中文 message（导出/模板下载用） */
const messageFromBlobError = async (error: any, fallback: string): Promise<string> => {
  const data = error?.response?.data
  if (data instanceof Blob) {
    try {
      const text = await data.text()
      const parsed = JSON.parse(text)
      if (parsed?.message) return String(parsed.message)
    } catch {
      // 非 JSON 时保留兜底文案
    }
  }
  return normalizeApiError(error, fallback)
}

/** 导出/下载响应头里的文件名：优先 RFC 5987 filename*，回落 filename，最后用兜底名 */
const filenameFromDisposition = (disposition: unknown, fallback: string): string => {
  const raw = String(disposition || "")
  const encoded = raw.match(/filename\*\s*=\s*(?:UTF-8'')?"?([^";]+)"?/i)
  if (encoded?.[1]) {
    const value = encoded[1].trim().replace(/^"|"$/g, "")
    try {
      const decoded = decodeURIComponent(value)
      if (decoded) return decoded
    } catch {
      // 非法百分号编码时回退到普通 filename 或兜底名
    }
  }
  const plain = raw.match(/filename\s*=\s*"?([^";]+)"?/i)
  if (plain?.[1]) {
    const value = plain[1].trim()
    if (value) return value
  }
  return fallback
}

/**
 * 导出文件传输（CSV/TXT/ZIP）单独放宽超时：大包下载避免被全局 15s 超时打断（P2-11）。
 * 创建/状态/列表仍是小 JSON 请求，继续用 httpClient 默认 15s。
 */
const EXPORT_TRANSFER_TIMEOUT_MS = 60000

/** 导出接口错误：HTTP 状态码（网络错误/超时为 0），供弹窗与下载中心分流 */
const exportErrorStatus = (error: any): number => Number(error?.response?.status) || 0

/** 429 的 Retry-After 秒数（缺省 0，由前端按 60s 兜底） */
const exportRetryAfter = (error: any): number => {
  const raw = error?.response?.headers?.["retry-after"]
  const seconds = Number(raw)
  return Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
}

/** 导出错误文案：Blob / JSON 错误体都交给 messageFromBlobError；断网单独说人话 */
const exportErrorMessage = async (error: any, fallback: string): Promise<string> => {
  if (exportErrorStatus(error) === 0) return "网络异常，请检查网络后重试"
  return messageFromBlobError(error, fallback)
}

/** 手写接口响应体兼容 {data:{...}} 信封与裸 JSON（03 §6.3） */
const exportPayload = (body: any): any => {
  if (body && typeof body === "object" && !Array.isArray(body)) {
    if (body.data && typeof body.data === "object" && !Array.isArray(body.data)) return body.data
    return body
  }
  return {}
}

/** 归一化导出任务字段：时间字段兼容 unix 秒 / RFC3339（03 §6.3） */
const normalizeExportJob = (raw: unknown): ExportJobInfo => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  const scope = String(record.scope || record.targetType || "class") as ExportScope
  return {
    jobId: String(record.jobId || record.id || ""),
    scope,
    targetType: String(record.targetType || record.scope || ""),
    targetId: Math.max(0, Number(record.targetId) || 0),
    targetName: String(record.targetName || ""),
    format: String(record.format || "csv") === "txt" ? "txt" : "csv",
    status: String(record.status || "queued") as ExportJobStatus,
    rows: Math.max(0, Number(record.rows) || 0),
    students: Math.max(0, Number(record.students) || 0),
    bytes: Math.max(0, Number(record.bytes) || 0),
    createdAt: toEpochSeconds(record.createdAt),
    finishedAt: toEpochSeconds(record.finishedAt),
    expiresAt: toEpochSeconds(record.expiresAt),
    errorCode: String(record.errorCode || ""),
    errorMessage: String(record.errorMessage || ""),
  }
}

/** 投稿 / 发布请求体归一化：trim 文本、过滤空标签、数字归零 */
const normalizeCultureCreatePayload = (request: CultureCreateRequest): Record<string, unknown> => ({
  category: String(request?.category || "").trim(),
  title: String(request?.title || "").trim(),
  summary: String(request?.summary || "").trim(),
  contentMd: String(request?.contentMd || ""),
  coverAssetId: Number(request?.coverAssetId) || 0,
  tags: Array.isArray(request?.tags)
    ? request.tags.map((tag) => String(tag ?? "").trim()).filter((tag) => tag !== "")
    : [],
  pinned: Boolean(request?.pinned),
})

/** 编辑请求体归一化：只提交出现的字段（后端按指针做局部更新） */
const normalizeCultureUpdatePayload = (request: CultureUpdateRequest): Record<string, unknown> => {
  const payload: Record<string, unknown> = { id: Number(request?.id) || 0 }
  if (request?.category !== undefined) payload.category = String(request.category || "").trim()
  if (request?.title !== undefined) payload.title = String(request.title || "").trim()
  if (request?.summary !== undefined) payload.summary = String(request.summary || "").trim()
  if (request?.contentMd !== undefined) payload.contentMd = String(request.contentMd || "")
  if (request?.coverAssetId !== undefined) payload.coverAssetId = Number(request.coverAssetId) || 0
  if (request?.tags !== undefined) {
    payload.tags = Array.isArray(request.tags)
      ? request.tags.map((tag) => String(tag ?? "").trim()).filter((tag) => tag !== "")
      : []
  }
  if (request?.pinned !== undefined) payload.pinned = Boolean(request.pinned)
  return payload
}

/** 荣誉记录请求体归一化：trim 文本、成员 ID 去重过滤非正数 */
const normalizeCultureHonorPayload = (request: CultureHonorInput): Record<string, unknown> => {
  const memberUserIds = Array.from(
    new Set(
      (Array.isArray(request?.memberUserIds) ? request.memberUserIds : [])
        .map((id) => Number(id) || 0)
        .filter((id) => id > 0),
    ),
  )
  return {
    ...(Number(request?.id) > 0 ? { id: Number(request.id) } : {}),
    contestName: String(request?.contestName || "").trim(),
    awardLevel: String(request?.awardLevel || "").trim(),
    memberUserIds,
    awardDate: String(request?.awardDate || "").trim(),
    certificateAssetId: Number(request?.certificateAssetId) || 0,
    articleId: Number(request?.articleId) || 0,
    link: String(request?.link || "").trim(),
  }
}

const normalizeCultureHonor = (raw: unknown): CultureHonorInfo => {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  return {
    id: Number(record.id) || 0,
    contestName: String(record.contestName || ""),
    awardLevel: String(record.awardLevel || ""),
    memberUserIds: Array.isArray(record.memberUserIds)
      ? record.memberUserIds.map((id: unknown) => Number(id) || 0)
      : [],
    members: Array.isArray(record.members)
      ? record.members.map((member: any) => ({
          userId: Number(member?.userId) || 0,
          name: String(member?.name || ""),
          username: String(member?.username || ""),
          avatar: String(member?.avatar || ""),
        }))
      : [],
    awardDate: String(record.awardDate || ""),
    certificateAssetId: Number(record.certificateAssetId) || 0,
    certificateUrl: String(record.certificateUrl || ""),
    articleId: Number(record.articleId) || 0,
    articleTitle: String(record.articleTitle || ""),
    link: String(record.link || ""),
    createdBy: Number(record.createdBy) || 0,
    createdAt: Number(record.createdAt) || 0,
    updatedAt: Number(record.updatedAt) || 0,
  }
}

/* ------------------------------------------------------------------------- */
/* 二期任务（spec §8；后端 B3 已实现，契约以 openapi Task / AdminTask 为准）      */
/* 响应为 { code, message, data }，这里统一转成 stdResponse.data。               */
/* ------------------------------------------------------------------------- */

/** 布置对象类型：班级 / 团队 / 个人（可多选混选，spec §8.3） */
export type TaskTargetType = "class" | "team" | "user"
/** 任务项类型：指定题 / 刷题量 / 手动项（spec §8.2） */
export type TaskItemType = "problem" | "count" | "manual"
/** 任务状态：进行中 / 已归档（只能归档，不物理删除） */
export type TaskStatus = "active" | "archived"
/** 完成来源：自动判定 / 人工确认 / 未完成 */
export type TaskItemSource = "auto" | "manual" | "none"

/** 任务布置对象（列表 / 详情 / 统计共用） */
export interface TaskTargetInfo {
  targetType: TaskTargetType | string
  targetId: number
  targetName: string
  members: number
}

/** 单个任务项的完成状态 */
export interface TaskItemProgressInfo {
  itemId: number
  done: boolean
  source: TaskItemSource | string
}

/** 某人的任务进度（自动判定 + 人工确认 OR 关系，人工优先） */
export interface TaskProgressInfo {
  totalItems: number
  doneItems: number
  done: boolean
  items: TaskItemProgressInfo[]
}

/** 任务项（三类字段按 itemType 使用，title 是后端拼好的展示标题） */
export interface TaskItemInfo {
  id: number
  itemType: TaskItemType | string
  sort: number
  platform: string
  problemKey: string
  problemName: string
  problemUrl: string
  targetCount: number
  manualTitle: string
  manualDesc: string
  title: string
}

/** 任务主体信息 */
export interface TaskInfo {
  id: number
  title: string
  description: string
  creatorId: number
  creatorName: string
  creatorRole: number
  startAt: number
  dueAt: number
  status: TaskStatus | string
  archivedAt: number
  createdAt: number
  updatedAt: number
}

/** 任务列表行（后端把 TaskInfo 扁平展开，另加过期/进度/对象） */
export interface TaskListItemInfo extends TaskInfo {
  expired: boolean
  itemCount: number
  targetCount: number
  targets: TaskTargetInfo[]
  myProgress: TaskProgressInfo | null
}

export interface TaskListRequest {
  /** mine=我收到的（默认）；created=我布置的 */
  scope?: "mine" | "created"
  /** 仅 scope=created 有效；默认 active */
  status?: "active" | "archived" | "all"
  page?: number
  pageSize?: number
}

export interface TaskListData {
  page: number
  pageSize: number
  total: number
  /** 数据同步至（最近一次成功同步时间，unix 秒；0=暂无） */
  dataSyncedAt: number
  list: TaskListItemInfo[]
}

/** 任务详情：items + 我的进度 + 当前用户可执行的动作 */
export interface TaskDetailData {
  task: TaskInfo
  items: TaskItemInfo[]
  targets: TaskTargetInfo[]
  myProgress: TaskProgressInfo | null
  canManage: boolean
  canManualCheck: boolean
  dataSyncedAt: number
}

/** 建任务入参（spec §8.8 / openapi Task_Create） */
export interface TaskTargetInput {
  targetType: TaskTargetType | string
  targetId: number
}

export interface TaskItemInput {
  itemType: TaskItemType | string
  platform?: string
  problemKey?: string
  problemName?: string
  problemUrl?: string
  targetCount?: number
  manualTitle?: string
  manualDesc?: string
}

export interface TaskCreateRequest {
  title: string
  description?: string
  /** unix 秒 */
  startAt: number
  /** unix 秒；必须晚于 startAt，跨度 ≤366 天 */
  dueAt: number
  targets: TaskTargetInput[]
  items: TaskItemInput[]
}

export interface TaskCreateResult {
  taskId: number
}

/** 修改任务 = 旧任务归档（写快照）+ 新建任务（spec §8.4） */
export interface TaskUpdateRequest extends TaskCreateRequest {
  taskId: number
}

export interface TaskUpdateResult {
  /** 新建的任务 */
  taskId: number
}

export interface TaskArchiveResult {
  taskId: number
  /** 重复归档时为 true（幂等） */
  alreadyArchived: boolean
}

export interface TaskManualCheckRequest {
  taskId: number
  itemId: number
  userId: number
  /** true=确认完成；false=撤销人工确认（回自动判定） */
  done: boolean
  /** 备注 ≤200 字，仅 done=true 时记录 */
  note?: string
}

export interface TaskManualCheckResult {
  taskId: number
  itemId: number
  userId: number
  /** 操作后的实际完成状态（撤销后可能仍由自动判定完成） */
  done: boolean
  source: TaskItemSource | string
}

/** 侧栏任务红点：别人布置给我且未完成的任务数 */
export interface TaskBadgeData {
  count: number
}

export interface TaskStatsRequest {
  taskId: number
  targetType?: TaskTargetType | string
  targetId?: number
}

export interface TaskStatsItemInfo {
  itemId: number
  itemType: TaskItemType | string
  title: string
  doneCount: number
}

export interface TaskMissingItemInfo {
  itemId: number
  itemType: TaskItemType | string
  title: string
}

export interface TaskUnfinishedMemberInfo {
  userId: number
  username: string
  name: string
  avatar: string
  /** 7 位学号（DB 生成列派生，只读；兼容字段） */
  studentId7: string
  /** 10 位学号（v1 单列 student_id 原值，只读） */
  studentId10: string
  doneItems: number
  totalItems: number
  missingItems: TaskMissingItemInfo[]
}

export interface TaskTargetStatInfo {
  targetType: TaskTargetType | string
  targetId: number
  targetName: string
  members: number
  completed: number
  /** 百分比，保留两位小数 */
  completionRate: number
}

/** 任务统计（管理角色）：完成率 / 未完成名单 / 分项 / 按对象对比 */
export interface TaskStatsData {
  totalMembers: number
  completedMembers: number
  completionRate: number
  items: TaskStatsItemInfo[]
  unfinished: TaskUnfinishedMemberInfo[]
  byTarget: TaskTargetStatInfo[]
  dataSyncedAt: number
}

/** 班级/团队任务完成汇总（B7 target-summary；登录可读，只给计数） */
export interface TaskTargetSummaryRow {
  taskId: number
  title: string
  dueAt: number
  itemCount: number
  /** 该对象当前成员数（仅 status=active，实时解析） */
  totalMembers: number
  /** 完成全部任务项的成员数 */
  doneMembers: number
  /** 完成百分比（0–100，保留两位小数；无成员为 0） */
  completionRate: number
}

export interface TaskTargetSummaryData {
  targetType: TaskTargetType | string
  targetId: number
  targetName: string
  total: number
  list: TaskTargetSummaryRow[]
}

export interface TaskTargetSummaryRequest {
  targetType: TaskTargetType | string
  targetId: number
  /** 任务状态过滤，缺省 active */
  status?: "active" | "archived" | "all"
}

/** 归档快照里的任务项（与 TaskItemInfo 字段一致，JSON 快照自带 title） */
export interface TaskArchiveSnapshotItem {
  id: number
  itemType: TaskItemType | string
  platform: string
  problemKey: string
  problemName: string
  problemUrl: string
  targetCount: number
  manualTitle: string
  manualDesc: string
  title: string
}

/** 归档快照里的单个成员某项完成记录 */
export interface TaskArchiveSnapshotMemberItem {
  itemId: number
  done: boolean
  source: TaskItemSource | string
}

/** 归档快照成员（含学号，仅管理角色 / 本人可见） */
export interface TaskArchiveSnapshotMember {
  userId: number
  username: string
  name: string
  studentId7: string
  studentId10: string
  done: boolean
  doneItems: number
  totalItems: number
  items: TaskArchiveSnapshotMemberItem[]
}

/** 归档快照任务主体（冻结归档时字段） */
export interface TaskArchiveSnapshotTask {
  id: number
  title: string
  description: string
  creatorId: number
  creatorName: string
  creatorRole: number
  startAt: number
  dueAt: number
  createdAt: number
  archivedAt: number
}

/** 归档快照汇总（普通成员也能看） */
export interface TaskArchiveSnapshotSummary {
  totalMembers: number
  completedMembers: number
  completionRate: number
  items: TaskStatsItemInfo[]
}

/**
 * 归档快照（GET /api/core/task/archive/detail）。
 * 管理角色：全量（members）；普通成员：裁剪视图（只含自己的 member）。
 * targets 仍保留：归档回退视图（detail 403 时）用它展示布置对象。
 */
export interface TaskArchiveSnapshotData {
  archivedAt: number
  task: TaskArchiveSnapshotTask
  items: TaskArchiveSnapshotItem[]
  targets: TaskTargetInfo[]
  summary: TaskArchiveSnapshotSummary
  members?: TaskArchiveSnapshotMember[]
  member?: TaskArchiveSnapshotMember | null
}

export interface TaskArchiveDetailData {
  task: TaskInfo
  archivedAt: number
  snapshot: TaskArchiveSnapshotData
}

export interface TaskAdminListRequest {
  status?: "active" | "archived" | "all"
  keyword?: string
  page?: number
  pageSize?: number
}

export type TaskAdminListData = TaskListData

/* ------------------------------------------------------------------------- */
/* 历史做题记录导出（03 §6 / 05 §2）：单人同步 CSV/TXT + 班级/队伍异步 ZIP。   */
/* 类型以 utils/exportQuery.ts 为唯一真相源，这里只做转出与接口结果包装。      */
/* ------------------------------------------------------------------------- */

/** 导出范围/格式/平台/时间快捷/查询条件（纯函数层定义，api 与组件共用） */
export type {
  ExportFormat,
  ExportJobStatus,
  ExportPlatform,
  ExportQuery,
  ExportScope,
  ExportTimeRange,
} from "./exportQuery"

/** 异步导出任务（24h TTL，仅发起人可见；状态 queued/running/success/failed） */
export interface ExportJobInfo {
  jobId: string
  scope: ExportScope
  targetType: string
  targetId: number
  targetName: string
  format: ExportFormat
  status: ExportJobStatus
  /** 完成后填充；排队/生成中为 0 */
  rows: number
  students: number
  bytes: number
  createdAt: number
  finishedAt: number
  expiresAt: number
  errorCode: string
  errorMessage: string
}

export interface ExportJobListData {
  list: ExportJobInfo[]
  total: number
}

/** 同步导出结果：filename 来自 Content-Disposition，rows 来自 X-Jufe-Export-Rows */
export interface ExportRecordsData {
  filename: string
  rows: number
  students: number
  /** 失败时保留 HTTP 状态码（网络错误为 0），供弹窗区分 413/429/403/断网 */
  httpStatus: number
  /** 429 的 Retry-After 秒数（0 = 未知，前端按 60s 兜底） */
  retryAfterSec: number
}

/** 创建异步任务结果；失败时 httpStatus 供弹窗区分 409/413/429/503 */
export interface ExportCreateJobData {
  jobId: string
  status: string
  httpStatus: number
  retryAfterSec: number
}

/** 下载结果；httpStatus 供「我的导出」把 404 置为已过期 */
export interface ExportDownloadData {
  filename: string
  httpStatus: number
}

/* ------------------------------------------------------------------------- */
/* 题目链接解析（Phase 2 / POST /api/core/problem/resolve）：把 OJ 题目链接    */
/* 批量归一成平台 / 题号 / 题名；失败行用 errorCode/errorMessage 返回，不抛错。 */
/* ------------------------------------------------------------------------- */

/** 批量解析请求：lines ≤20（前端 splitLines 已截断，这里再兜一层） */
export interface CoreProblemResolveRequest {
  lines: string[]
}

/** 单条解析结果：ok=false 时看 errorCode/errorMessage */
export interface CoreProblemResolveItem {
  raw: string
  ok: boolean
  platform: string
  problemKey: string
  problemName: string
  problemUrl: string
  /** 题目元数据是否已确认（false 时题名/链接可能为空） */
  known: boolean
  /** 当前用户是否已 AC 过这道题 */
  mySolved: boolean
  solvers: number
  /** 解析来源（如 url / manual / metadata） */
  source: string
  errorCode: string
  errorMessage: string
}

export interface CoreProblemResolveData {
  items: CoreProblemResolveItem[]
  /** 成功解析条数 */
  resolved: number
  /** 失败条数 */
  failed: number
}

export interface MessageUser {
  userId: number
  username: string
  name: string
  avatar: string
  deleted: boolean
}

export interface MessageConversation {
  threadId: number
  otherUser: MessageUser
  lastMessagePreview: string
  lastSenderId: number
  lastSentAt: number
  unreadCount: number
}

export interface MessageConversationListResponse {
  success: boolean
  list: MessageConversation[]
  total: number
  page: number
  pageSize: number
  unreadCount: number
}

export interface DirectMessage {
  id: number
  threadId: number
  senderId: number
  receiverId: number
  content: string
  isRead: boolean
  createdAt: number
}

export interface MessageThreadResponse {
  success: boolean
  otherUser: MessageUser
  list: DirectMessage[]
  total: number
  page: number
  pageSize: number
}

export interface MessageSendResponse {
  success: boolean
  message: string
  data: DirectMessage
}

export interface MessageUnreadCountResponse {
  success: boolean
  unreadCount: number
}

export interface MessageBroadcastResponse {
  success: boolean
  message: string
  count: number
}

export interface UserSystemRegisterInviteCodeRequest {
  inviteCode: string
}

export interface UserSystemRegisterInviteCodeResponse {
  success: boolean
  message: string
  inviteCode: string
}

export interface OperationLogItem {
  id: number
  service: "user" | "core-data" | string
  operatorId: number
  operatorRole: number
  action: string
  targetType: string
  targetId: number
  detail: Record<string, any>
  createdAt: number
}

export interface OperationLogResponse {
  code: number
  message: string
  data: OperationLogItem[]
  total: number
}

export interface FeatureSnapshotResponse<T = any> {
  code: number
  message: string
  userId: number
  kind: "weekly_report" | "achievement" | string
  sourceHash: string
  payload: T
  exists: boolean
  stale: boolean
  generatedAt: number
}

export interface AchievementGlobalRate {
  unlocked: number
  total: number
  rate: number
}

export interface AchievementGlobalSnapshotResponse {
  code: number
  message: string
  rates: Record<string, AchievementGlobalRate>
  nightPercentiles: Record<string, number>
  siteContexts: Record<string, Record<string, number | boolean>>
  generatedAt: number
}

export interface UserRoleListResponse {
  roles: UserRole[]
  [property: string]: any
}

export interface UserRole {
  roleId: number
  name: string
  [property: string]: any
}

export interface UserRoleSetRequest {
  userId: number
  roleId: number
}

export interface UserRoleSetResponse {
  code: number
  message: string
  [property: string]: any
}

export interface UserProfileGetByNameResponse {
  list: UserProfileGetByNameList[]
  [property: string]: any
}

export interface UserProfileGetByNameList {
  name: string
  userId: number
  [property: string]: any
}

export interface CoreContestListRequest {
  limit: number
  offset: number
  /**
   * 用户id
   * -1 表示所有比赛
   * 其他用户id表示该用户参加过的比赛
   */
  userId: number
  [property: string]: any
}

export interface CoreContestListResponse {
  code: string
  message: string
  data: CoreContestListData[]
  total: number
  [property: string]: any
}

export interface CoreContestListData {
  id: number
  platform: platform
  userId: number
  contestId: string
  contestName: string
  contestUrl: string
  rank: number
  totalCount: number
  acCount: number
  time: string
  /** 原始开始时间（秒级时间戳），供前端计算「即将开始 / 已结束」与相对时间；time 仍保留人读字符串 */
  timeRaw?: number
}

export interface CoreContestRankingRequest {
  contestId: string
  limit: number
  offset: number
}

export interface CoreContestRankingResponse {
  code: string
  message: string
  contest: {
    id: number
    platform: platform
    contestId: string
    contestName: string
    avatar: string
    contestUrl: string
    totalCount: number
    time: string
    endTime: string
    /** 原始开始 / 结束时间（秒级时间戳），倒计时与相对时间用；time / endTime 仍是人读字符串 */
    timeRaw?: number
    endTimeRaw?: number
  }
  data: CoreContestRankingData[]
  total: number
  problems: CoreContestProblemColumn[]
  degradedReason: string
}

export interface CoreContestRankingData {
  rank: number
  userId: number
  username: string
  name: string
  avatar: string
  score: number
  acCount: number
  totalCount: number
  penalty: number
  problemResults: CoreContestProblemResult[]
}

export interface CoreContestProblemColumn {
  index: string
  name: string
  problemKey: string
  problemUrl: string
  contestAccepted: number
  contestAttempted: number
  upsolveAccepted: number
}

export interface CoreContestProblemResult {
  problemKey: string
  status: "contest_ac" | "contest_failed" | "upsolve_ac" | "none" | string
  acceptedMinute: number
  wrongBeforeAc: number
  wrongAttempts: number
  upsolved: boolean
}

/* ------------------------------------------------------------------------- */
/* 平台赛历（C3 / 10 §2.6）：GET /core/contest/calendar；时间一律 unix 秒。      */
/* phase 由服务端按 now 计算并返回，前端不自行推算；lastSyncedAt 无数据为 0。   */
/* ------------------------------------------------------------------------- */

/** 赛程时间窗 / 状态（phase=all 或缺省表示全部） */
export type ContestCalendarPhase = "upcoming" | "ongoing" | "finished" | "all"

export interface CoreContestCalendarRequest {
  /** 只要 endAt >= from（unix 秒）；0/缺省由后端取 now-7d */
  from?: number
  /** 只要 startAt <= to（unix 秒）；0/缺省由后端取 now+30d */
  to?: number
  /** 平台 CSV（如 CodeForces,AtCoder）；空=全部 */
  platform?: string
  phase?: ContestCalendarPhase | ""
  limit?: number
  offset?: number
}

/** 赛程行：字段与 10 §2.6 / contest_calendar v1 契约一致 */
export interface CoreContestCalendarItem {
  id: number
  platform: platform | string
  platformContestId: string
  title: string
  url: string
  startAt: number
  durationSeconds: number
  endAt: number
  ruleType: string
  kind: string
  phase: ContestCalendarPhase | string
  source: string
}

export interface CoreContestCalendarData {
  items: CoreContestCalendarItem[]
  total: number
  /** 本次筛选平台集合的 MAX(last_seen_at)（unix 秒）；无数据为 0 */
  lastSyncedAt: number
}

export interface CoreContestCalendarResponse {
  code: number | string
  message: string
  data: CoreContestCalendarData
  [property: string]: any
}

// Bulletin types
export interface BulletinInfo {
  id: number
  title: string
  content: string
  authorId: number
  authorName: string
  isPinned: boolean
  createdAt: number // Unix seconds
  updatedAt: number // Unix seconds
}

export interface BulletinListResponse {
  data: BulletinInfo[]
  total: number
  page: number
  pageSize: number
}

/** 团队接口的空默认值：保证详情页在字段缺失时也能安全渲染 */
const emptyTeamInfo = (): TeamInfo => ({
  id: 0,
  name: "",
  intro: "",
  announcement: "",
  leaderId: 0,
  leaderName: "",
  status: "active",
  members: 0,
  createdAt: 0,
  updatedAt: 0,
})

const emptyTeamStats = (): TeamStatsInfo => ({
  weekAc: 0,
  avgAc: 0,
  activeMembers: 0,
  totalAc: 0,
  members: 0,
})

const emptyTaskInfo = (): TaskInfo => ({
  id: 0,
  title: "",
  description: "",
  creatorId: 0,
  creatorName: "",
  creatorRole: 0,
  startAt: 0,
  dueAt: 0,
  status: "active",
  archivedAt: 0,
  createdAt: 0,
  updatedAt: 0,
})

const emptyTaskListData = (page = 1, pageSize = 10): TaskListData => ({
  page,
  pageSize,
  total: 0,
  dataSyncedAt: 0,
  list: [],
})

const emptyTaskStatsData = (): TaskStatsData => ({
  totalMembers: 0,
  completedMembers: 0,
  completionRate: 0,
  items: [],
  unfinished: [],
  byTarget: [],
  dataSyncedAt: 0,
})

const emptyTaskTargetSummary = (): TaskTargetSummaryData => ({
  targetType: "class",
  targetId: 0,
  targetName: "",
  total: 0,
  list: [],
})

const emptyTaskArchiveSnapshot = (): TaskArchiveSnapshotData => ({
  archivedAt: 0,
  task: {
    id: 0,
    title: "",
    description: "",
    creatorId: 0,
    creatorName: "",
    creatorRole: 0,
    startAt: 0,
    dueAt: 0,
    createdAt: 0,
    archivedAt: 0,
  },
  items: [],
  targets: [],
  summary: { totalMembers: 0, completedMembers: 0, completionRate: 0, items: [] },
  members: [],
  member: null,
})

/** 任务对象数组归一化：空数组不返回 null（openapi 约定） */
const normalizeTaskTargetInfos = (raw: unknown): TaskTargetInfo[] =>
  Array.isArray(raw)
    ? raw.map((item: any) => ({
        targetType: String(item?.targetType || ""),
        targetId: Number(item?.targetId) || 0,
        targetName: String(item?.targetName || ""),
        members: Number(item?.members) || 0,
      }))
    : []

/** 我的任务进度归一化；没有进度（创建者/非对象成员）返回 null */
const normalizeTaskProgress = (raw: unknown): TaskProgressInfo | null => {
  if (!raw || typeof raw !== "object") return null
  const record = raw as any
  return {
    totalItems: Number(record.totalItems) || 0,
    doneItems: Number(record.doneItems) || 0,
    done: Boolean(record.done),
    items: Array.isArray(record.items)
      ? record.items.map((item: any) => ({
          itemId: Number(item?.itemId) || 0,
          done: Boolean(item?.done),
          source: String(item?.source || "none"),
        }))
      : [],
  }
}

/** 统计响应归一化：数组缺省给空数组，数值缺省给 0 */
const normalizeTaskStatsData = (raw: unknown): TaskStatsData => {
  const record = (raw && typeof raw === "object" ? raw : {}) as any
  return {
    ...emptyTaskStatsData(),
    totalMembers: Number(record.totalMembers) || 0,
    completedMembers: Number(record.completedMembers) || 0,
    completionRate: Number(record.completionRate) || 0,
    items: Array.isArray(record.items) ? record.items : [],
    unfinished: Array.isArray(record.unfinished) ? record.unfinished : [],
    byTarget: Array.isArray(record.byTarget) ? record.byTarget : [],
    dataSyncedAt: Number(record.dataSyncedAt) || 0,
  }
}

/** 建 / 改任务请求体归一化：trim 文本，并按 itemType 只提交对应字段（避免三类字段互相污染） */
const normalizeTaskWritePayload = (request: any): TaskCreateRequest => {
  const targets = Array.isArray(request?.targets)
    ? request.targets.map((target: any) => ({
        targetType: String(target?.targetType || ""),
        targetId: Number(target?.targetId) || 0,
      }))
    : []
  const items: TaskItemInput[] = Array.isArray(request?.items)
    ? request.items.map((item: any) => {
        const itemType = String(item?.itemType || "")
        if (itemType === "problem") {
          return {
            itemType,
            platform: String(item?.platform || "").trim(),
            problemKey: String(item?.problemKey || "").trim(),
            problemName: String(item?.problemName || "").trim(),
            problemUrl: String(item?.problemUrl || "").trim(),
          }
        }
        if (itemType === "count") {
          return { itemType, targetCount: Math.floor(Number(item?.targetCount) || 0) }
        }
        if (itemType === "manual") {
          return {
            itemType,
            manualTitle: String(item?.manualTitle || "").trim(),
            manualDesc: String(item?.manualDesc || "").trim(),
          }
        }
        return { itemType }
      })
    : []
  return {
    title: String(request?.title || "").trim(),
    description: String(request?.description || "").trim(),
    startAt: Math.floor(Number(request?.startAt) || 0),
    dueAt: Math.floor(Number(request?.dueAt) || 0),
    targets,
    items,
  }
}

/** 题目链接解析结果归一化：缺字段给安全默认值，失败行保留 errorCode/errorMessage */
const normalizeResolvedProblemItem = (raw: unknown): CoreProblemResolveItem => {
  const item = (raw && typeof raw === "object" ? raw : {}) as any
  return {
    raw: String(item.raw || ""),
    ok: Boolean(item.ok),
    platform: String(item.platform || ""),
    problemKey: String(item.problemKey || ""),
    problemName: String(item.problemName || ""),
    problemUrl: String(item.problemUrl || ""),
    known: Boolean(item.known),
    mySolved: Boolean(item.mySolved),
    solvers: Math.max(0, Number(item.solvers) || 0),
    source: String(item.source || ""),
    errorCode: String(item.errorCode || ""),
    errorMessage: String(item.errorMessage || ""),
  }
}

/** 触发浏览器下载 Blob（CSV 导出用；不新增依赖） */
const triggerBrowserDownload = (blob: Blob, filename: string): void => {
  if (typeof window === "undefined" || typeof document === "undefined") return
  const url = window.URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.style.display = "none"
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.setTimeout(() => window.URL.revokeObjectURL(url), 0)
}

/** 业务成功码：0 / "0" / 空串（历史接口默认值），其余视为业务失败（FE-02） */
const isSuccessBusinessCode = (code: unknown): boolean => code === 0 || code === "0" || code === ""

/**
 * 解析响应体的业务失败信息（FE-02）。
 * 后端 1A 起统一返回 `{code: 0}`；模块化单体新接口失败时返回 `{code: 4xx, message}`，
 * 旧接口则可能返回 `{success: false, message}`。
 */
const readBusinessFailure = (body: unknown): { failed: boolean; message: string } => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { failed: false, message: "" }
  }
  const record = body as Record<string, unknown>
  const failedByCode =
    record.code !== undefined && record.code !== null && !isSuccessBusinessCode(record.code)
  const failedBySuccess = record.success === false
  if (!failedByCode && !failedBySuccess) {
    return { failed: false, message: "" }
  }
  const candidates = [record.message, record.msg, record.error, record.reason]
  const message = candidates.find((value) => typeof value === "string" && value.trim())
  return { failed: true, message: message ? String(message).trim() : "" }
}

// 通用 API 请求辅助函数
export async function apiCall<T>(
  request: () => Promise<any>,
  onSuccess: (response: any) => { data?: T; message?: string },
  errorMsg: string,
  defaultData: T,
): Promise<stdResponse<T>> {
  const stdRes: stdResponse<T> = {
    message: "",
    success: false,
    data: defaultData,
  }
  try {
    const response = await request()
    const failure = readBusinessFailure(response?.data)
    let result: { data?: T; message?: string } = {}
    try {
      result = onSuccess(response) || {}
    } catch (callbackError) {
      // 业务失败时后端可能没有可解析数据（例如 AI 总结仍在生成），回调异常不应覆盖业务错误
      if (!failure.failed) throw callbackError
    }

    if (failure.failed) {
      // FE-02：HTTP 2xx 但业务码非 0 / success=false 时同样判失败，并透传后端 message
      stdRes.success = false
      stdRes.message = failure.message || result.message || errorMsg
    } else {
      stdRes.success = true
      stdRes.message = result.message || ""
    }
    if (result.data !== undefined) {
      stdRes.data = result.data
    }
  } catch (error: any) {
    logApiError(error)
    stdRes.message = normalizeApiError(error, errorMsg)
  }
  return stdRes
}

export default class API {
  static user = {
    auth: {
      login: async (request: UserAuthLoginRequest): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }
        if (useUserStore().isLogin) {
          stdRes.message = "用户已登录"
          return stdRes
        }
        try {
          const response = await httpClient.post<UserAuthLoginResponse>(
            "/api/user/auth/login",
            request,
          )
          if (response.data.success) {
            stdRes.success = true
            stdRes.message = response.data.message || "登录成功"
            // 路线 A：会话由 HttpOnly Cookie 维护，登录成功后重新拉取当前用户
            await useUserStore().ensureInitialized(true)
          } else {
            stdRes.message = response.data.message || "登录失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "登录失败")
        }
        return stdRes
      },
      /**
       * 教师注册（二期起 register 只服务教师邀请码，role3）。
       * 学生请走 claimRegister；旧学生邀请码已作废，后端会拒绝。
       */
      register: async (request: UserAuthRegisterRequest): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }

        if (useUserStore().isLogin) {
          stdRes.message = "用户已登录"
          return stdRes
        }

        const username = String(request.username || "").trim()
        const name = String(request.name || "").trim()
        const inviteCode = String(request.inviteCode || "").trim()

        if (
          username === "" ||
          name === "" ||
          request.password === "" ||
          request.passwordConfirm === "" ||
          inviteCode === ""
        ) {
          stdRes.message = "请填写所有必填项"
          return stdRes
        }

        if (!Validate.checkPassword(request.password)) {
          stdRes.message = "密码长度至少为 8 位"
          return stdRes
        }

        if (request.password !== request.passwordConfirm) {
          stdRes.message = "两次输入的密码不一致"
          return stdRes
        }

        const payload = {
          username,
          password: hashPassword(request.password),
          name,
          inviteCode,
        }

        try {
          const response = await httpClient.post<UserAuthRegisterResponse>(
            "/api/user/auth/register",
            payload,
          )
          if (response.data.success) {
            stdRes.success = true
            stdRes.message = response.data.message || "注册成功"
          } else {
            stdRes.message = response.data.message || "注册失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "注册失败")
        }
        return stdRes
      },
      /**
       * 学生认领注册：学号（7/10 位）+ 姓名匹配管理员导入的名单，成功后建 role0 账号。
       * 公开接口，后端 per-IP 5 次/分钟；错误文案（名单无此人 / 姓名不符 / 已认领）由后端透传。
       */
      claimRegister: async (
        request: UserAuthClaimRegisterRequest,
      ): Promise<stdResponse<UserAuthClaimRegisterResult>> => {
        const stdRes: stdResponse<UserAuthClaimRegisterResult> = {
          message: "",
          success: false,
          data: { userId: 0, classAssigned: false, electiveAssigned: false },
        }

        if (useUserStore().isLogin) {
          stdRes.message = "用户已登录"
          return stdRes
        }

        const studentNo = String(request.studentNo || "").trim()
        const name = String(request.name || "").trim()
        const username = String(request.username || "").trim()

        if (!Validate.checkStudentNo(studentNo)) {
          stdRes.message = "学号应为 7 位或 10 位数字"
          return stdRes
        }

        if (name === "") {
          stdRes.message = "请输入姓名"
          return stdRes
        }

        if (username === "") {
          stdRes.message = "请输入用户名"
          return stdRes
        }

        if (!Validate.checkPassword(request.password)) {
          stdRes.message = "密码长度至少为 8 位"
          return stdRes
        }

        if (request.password !== request.passwordConfirm) {
          stdRes.message = "两次输入的密码不一致"
          return stdRes
        }

        // 后端对拿到的字符串再做 bcrypt；与其他登录/注册链路一致，先做一次 SHA-256。
        const payload = {
          studentNo,
          name,
          username,
          password: hashPassword(request.password),
          passwordConfirm: hashPassword(request.passwordConfirm),
        }

        try {
          const response = await httpClient.post("/api/user/auth/claim-register", payload)
          const body = response.data || {}
          if (Number(body.code) === 0) {
            stdRes.success = true
            stdRes.message = body.message || "认领成功"
            stdRes.data = {
              userId: Number(body.userId) || 0,
              classAssigned: Boolean(body.classAssigned),
              electiveAssigned: Boolean(body.electiveAssigned),
            }
          } else {
            stdRes.message = body.message || "认领失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "认领失败")
        }
        return stdRes
      },
      /** 拉取当前会话用户（路线 A：HttpOnly Cookie + Redis Session） */
      me: async (): Promise<stdResponse<UserAuthMeData>> => {
        const stdRes: stdResponse<UserAuthMeData> = {
          message: "",
          success: false,
          data: null as any,
        }
        try {
          const response = await httpClient.get("/api/user/auth/me")
          const body = response.data || {}
          const payload = body.data ?? body
          if (response.status === 200 && Number(payload?.userId) > 0) {
            stdRes.success = true
            stdRes.message = body.message || ""
            stdRes.data = payload as UserAuthMeData
          } else {
            stdRes.message = body.message || "获取登录状态失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "获取登录状态失败")
        }
        return stdRes
      },
      /** 退出登录：服务端销毁会话并清除 Cookie */
      logout: async (): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }
        try {
          const response = await httpClient.post("/api/user/auth/logout")
          const body = response.data || {}
          stdRes.success = body.success !== false
          stdRes.message = body.message || "已退出登录"
          stdRes.data = body.data ?? null
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "退出登录失败")
        }
        return stdRes
      },
    },
    profile: {
      getById: async (id: number): Promise<stdResponse<UserProfileGetByIdResponse>> => {
        const result = await apiCall<UserProfileGetByIdResponse>(
          () =>
            httpClient.get<UserProfileGetByIdResponse>("/api/user/profile/get-by-id", {
              params: { userId: id },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取用户信息失败" }
            response.data.links = {
              AtCoder: "",
              CodeForces: "",
              NowCoder: "",
              LuoGu: "",
              LeetCode: "",
              QOJ: "",
            }
            response.data.spiders.forEach((spider: any) => {
              response.data.links[spider.platform] = Link.getPlatformHomeLink(
                spider.platform,
                spider.username,
              )
            })
            return {
              data: response.data,
              message: response.data.message || "获取用户信息成功",
            }
          },
          "获取用户信息失败",
          {
            avatar: "",
            email: "",
            name: "",
            spiders: [],
            links: {
              AtCoder: "",
              CodeForces: "",
              NowCoder: "",
              LuoGu: "",
              LeetCode: "",
              QOJ: "",
            },
            userId: 0,
            username: "",
          },
        )
        return result
      },
      getByName: async (name: string): Promise<stdResponse<UserProfileGetByNameResponse>> => {
        return apiCall<UserProfileGetByNameResponse>(
          () =>
            httpClient.get<UserProfileGetByNameResponse>("/api/user/profile/get-by-name", {
              params: { name },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取用户信息失败" }
            return {
              data: response.data,
              message: response.data.message || "获取用户信息成功",
            }
          },
          "获取用户信息失败",
          { list: [] },
        )
      },
      update: async (request: UserProfileUpdateRequest): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }

        if (!useUserStore().isLogin) {
          stdRes.message = "用户未登录"
          return stdRes
        }

        if (!Validate.checkEmail(request.email)) {
          stdRes.message = "请输入有效邮箱"
          return stdRes
        }

        // 不检查头像，空表示移除头像
        if (request.email === "" || request.name === "") {
          stdRes.message = "输入不能为空"
          return stdRes
        }

        const payload = request.password
          ? { ...request, password: hashPassword(request.password) }
          : { ...request }

        try {
          const response = await httpClient.post<UserProfileGetByIdResponse>(
            "/api/user/profile/update",
            payload,
          )
          if (response.status === 200) {
            const userStore = useUserStore()
            void userStore.refreshProfile()
            stdRes.success = true
            stdRes.message = response.data.message || "更新用户资料成功"
            stdRes.data = response.data
          } else {
            stdRes.message = response.data.message || "更新用户资料失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "更新用户资料失败")
        }

        return stdRes
      },
      updateNickname: async (request: UserProfileUpdateRequest): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }

        if (!useUserStore().isLogin) {
          stdRes.message = "用户未登录"
          return stdRes
        }

        if (!request.userId || request.name.trim() === "") {
          stdRes.message = "昵称不能为空"
          return stdRes
        }

        try {
          const response = await httpClient.post<UserProfileUpdateResponse>(
            "/api/user/profile/update",
            {
              userId: Number(request.userId),
              name: request.name.trim(),
              email: request.email || "",
              avatar: request.avatar || "",
            },
          )
          if (response.status === 200) {
            stdRes.success = true
            stdRes.message = response.data.message || "昵称已更新"
            stdRes.data = response.data
          } else {
            stdRes.message = response.data.message || "更新昵称失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "更新昵称失败")
        }

        return stdRes
      },
      changePassword: async (request: UserProfileChangePasswordRequest): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }

        if (!useUserStore().isLogin) {
          stdRes.message = "用户未登录"
          return stdRes
        }

        if (!request.userId || !request.newPassword) {
          stdRes.message = "请填写新密码"
          return stdRes
        }

        if (
          request.newPasswordConfirm !== undefined &&
          request.newPassword !== request.newPasswordConfirm
        ) {
          stdRes.message = "两次输入的新密码不一致"
          return stdRes
        }

        const payload = {
          userId: Number(request.userId),
          oldPassword: request.oldPassword ? hashPassword(request.oldPassword) : "",
          newPassword: hashPassword(request.newPassword),
        }

        try {
          const response = await httpClient.post<UserProfileChangePasswordResponse>(
            "/api/user/profile/change-password",
            payload,
          )
          if (response.status === 200 && response.data.success) {
            stdRes.success = true
            stdRes.message = response.data.message || "密码已更新"
            if (request.oldPassword) {
              recordLocalPasswordChangeSuccess(Number(request.userId))
            }
          } else {
            stdRes.message = response.data.message || "修改密码失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "修改密码失败")
        }

        return stdRes
      },
      delete: async (userId: number | string): Promise<stdResponse> => {
        return apiCall<UserProfileDeleteResponse>(
          () =>
            httpClient.post<UserProfileDeleteResponse>("/api/user/profile/delete", {
              userId: Number(userId),
            }),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "删除用户失败" }
            }
            return { data: response.data, message: "删除用户成功" }
          },
          "删除用户失败",
          { success: false, message: "" },
        )
      },
      list: async (page: number): Promise<stdResponse<UserProfileListResponse>> => {
        return apiCall<UserProfileListResponse>(
          () =>
            httpClient.get<UserProfileListResponse>("/api/user/profile/list", {
              params: { pageNum: page, pageSize: 10 },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取用户列表失败" }
            response.data.currentPage = page
            return {
              data: response.data,
              message: response.data.message || "获取用户列表成功",
            }
          },
          "获取用户列表失败",
          { total: 0, totalPage: 0, currentPage: page, list: [] },
        )
      },
    },
    role: {
      list: async (): Promise<stdResponse<UserRoleListResponse>> => {
        return apiCall<UserRoleListResponse>(
          () => httpClient.get<UserRoleListResponse>("/api/user/role/list", {}),
          (response) => {
            if (response.status !== 200) return { message: "获取角色列表失败" }
            return { data: response.data, message: "" }
          },
          "获取角色列表失败",
          { roles: [] },
        )
      },
      setUserRole: async (request: UserRoleSetRequest): Promise<stdResponse> => {
        return apiCall(
          () => httpClient.post<UserRoleSetResponse>("/api/user/role/set-user-role", request, {}),
          (response) => {
            if (response.status !== 200) return { message: "设置角色失败" }
            return { message: response.data.message || "设置角色成功" }
          },
          "设置角色失败",
          null,
        )
      },
    },
    /**
     * 二期团队（申请制，spec §7）：路径以 openapi Team / AdminTeam 为准。
     * 后端返回扁平 { code, message, ...字段 }（不是 { data }），这里统一封装成 stdResponse.data；
     * HTTP 4xx/5xx 与业务码非 0 的失败由 apiCall / normalizeApiError 透传中文 message。
     */
    team: {
      list: async (request: TeamListRequest = {}): Promise<stdResponse<TeamListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 12, 50)
        const params: Record<string, string | number> = { page, pageSize }
        const keyword = String(request.keyword || "").trim()
        if (keyword) params.keyword = keyword
        if (request.sort) params.sort = request.sort
        return apiCall<TeamListData>(
          () => httpClient.get("/api/user/team/list", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                page: Number(body.page) || page,
                pageSize: Number(body.pageSize) || pageSize,
                total: Number(body.total) || 0,
                list: Array.isArray(body.list) ? body.list : [],
              },
              message: body.message || "获取团队列表成功",
            }
          },
          "获取团队列表失败",
          { page, pageSize, total: 0, list: [] },
        )
      },
      /** 团队详情：成员（含 totalAc/weekAc）/ 统计 / 公告 / 我的申请状态；组长/管理员额外有待审批列表 */
      detail: async (id: number): Promise<stdResponse<TeamDetailData>> => {
        return apiCall<TeamDetailData>(
          () => httpClient.get("/api/user/team/detail", { params: { id } }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                team: body.team || emptyTeamInfo(),
                members: Array.isArray(body.members) ? body.members : [],
                stats: body.stats || emptyTeamStats(),
                myStatus: body.myStatus || "none",
                myApplication: body.myApplication || null,
                pendingApplications: Array.isArray(body.pendingApplications)
                  ? body.pendingApplications
                  : [],
                pendingCount: Number(body.pendingCount) || 0,
              },
              message: body.message || "获取团队详情成功",
            }
          },
          "获取团队详情失败",
          {
            team: emptyTeamInfo(),
            members: [],
            stats: emptyTeamStats(),
            myStatus: "none",
            myApplication: null,
            pendingApplications: [],
            pendingCount: 0,
          },
        )
      },
      /** 我的团队 + 我的申请状态 + 组长待审批数（侧栏空间位 / 红点共用） */
      my: async (): Promise<stdResponse<TeamMyData>> => {
        return apiCall<TeamMyData>(
          () => httpClient.get("/api/user/team/my"),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                team: body.team || null,
                myRole: body.myRole || "",
                stats: body.stats || emptyTeamStats(),
                applications: Array.isArray(body.applications) ? body.applications : [],
                pendingReviewCount: Number(body.pendingReviewCount) || 0,
                unreadResults: Number(body.unreadResults) || 0,
              },
              message: body.message || "获取我的团队成功",
            }
          },
          "获取我的团队失败",
          {
            team: null,
            myRole: "",
            stats: emptyTeamStats(),
            applications: [],
            pendingReviewCount: 0,
            unreadResults: 0,
          },
        )
      },
      applications: async (
        request: TeamApplicationsRequest = {},
      ): Promise<stdResponse<TeamApplicationsData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 20, 50)
        return apiCall<TeamApplicationsData>(
          () => httpClient.get("/api/user/team/applications", { params: { page, pageSize } }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                page: Number(body.page) || page,
                pageSize: Number(body.pageSize) || pageSize,
                total: Number(body.total) || 0,
                unreadCount: Number(body.unreadCount) || 0,
                list: Array.isArray(body.list) ? body.list : [],
              },
              message: body.message || "获取申请列表成功",
            }
          },
          "获取申请列表失败",
          { page, pageSize, total: 0, unreadCount: 0, list: [] },
        )
      },
      /** 学生打开「我的申请」时清结果未读红点；applicationIds 为空 = 全部未读 */
      applicationsViewed: async (
        applicationIds: number[] = [],
      ): Promise<stdResponse<{ updated: number; unreadCount: number }>> => {
        return apiCall<{ updated: number; unreadCount: number }>(
          () => httpClient.post("/api/user/team/applications/viewed", { applicationIds }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                updated: Number(body.updated) || 0,
                unreadCount: Number(body.unreadCount) || 0,
              },
              message: body.message || "已标记为已读",
            }
          },
          "标记已读失败",
          { updated: 0, unreadCount: 0 },
        )
      },
      /** 团队红点：组长=待审批数；其他人=我的申请结果未读数；count 为侧栏显示值 */
      badge: async (): Promise<stdResponse<TeamBadgeData>> => {
        return apiCall<TeamBadgeData>(
          () => httpClient.get("/api/user/team/badge"),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                count: Number(body.count) || 0,
                pendingReview: Number(body.pendingReview) || 0,
                unreadResults: Number(body.unreadResults) || 0,
              },
              message: body.message || "获取团队红点成功",
            }
          },
          "获取团队红点失败",
          { count: 0, pendingReview: 0, unreadResults: 0 },
        )
      },
      create: async (request: TeamCreateRequest): Promise<stdResponse<TeamCreateResult>> => {
        const name = String(request.name || "").trim()
        const intro = String(request.intro || "").trim()
        return apiCall<TeamCreateResult>(
          () => httpClient.post("/api/user/team/create", { name, intro }),
          (response) => {
            const body = response.data || {}
            return {
              data: { teamId: Number(body.teamId) || 0, name: String(body.name || name) },
              message: body.message || "团队创建成功",
            }
          },
          "创建团队失败",
          { teamId: 0, name: "" },
        )
      },
      apply: async (request: TeamApplyRequest): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post("/api/user/team/apply", {
              teamId: Number(request.teamId) || 0,
              reason: String(request.reason || "").trim(),
            }),
          (response) => ({ message: response.data?.message || "申请已提交" }),
          "申请加入团队失败",
          null,
        )
      },
      review: async (request: TeamReviewRequest): Promise<stdResponse<TeamReviewResult>> => {
        return apiCall<TeamReviewResult>(
          () =>
            httpClient.post("/api/user/team/apply/review", {
              applicationId: Number(request.applicationId) || 0,
              approve: Boolean(request.approve),
            }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                applicationId: Number(body.applicationId) || 0,
                status: String(body.status || ""),
              },
              message: body.message || "审批完成",
            }
          },
          "审批入队申请失败",
          { applicationId: 0, status: "" },
        )
      },
      removeMember: async (request: TeamMemberRemoveRequest): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post("/api/user/team/member/remove", {
              teamId: Number(request.teamId) || 0,
              userId: Number(request.userId) || 0,
            }),
          (response) => ({ message: response.data?.message || "成员已移出团队" }),
          "移除成员失败",
          null,
        )
      },
      leave: async (request: TeamLeaveRequest): Promise<stdResponse> => {
        return apiCall(
          () => httpClient.post("/api/user/team/leave", { teamId: Number(request.teamId) || 0 }),
          (response) => ({ message: response.data?.message || "已退出团队" }),
          "退出团队失败",
          null,
        )
      },
      transferOwner: async (request: TeamTransferRequest): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post("/api/user/team/owner/transfer", {
              teamId: Number(request.teamId) || 0,
              userId: Number(request.userId) || 0,
            }),
          (response) => ({ message: response.data?.message || "组长已转让" }),
          "转让组长失败",
          null,
        )
      },
      disband: async (request: TeamDisbandRequest): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post("/api/user/team/disband", {
              teamId: Number(request.teamId) || 0,
              confirmName: String(request.confirmName || ""),
            }),
          (response) => ({ message: response.data?.message || "团队已解散" }),
          "解散团队失败",
          null,
        )
      },
      /** 改队名 / 简介 / 公告：未传字段不改（后端指针语义） */
      update: async (request: TeamUpdateRequest): Promise<stdResponse> => {
        const body: Record<string, unknown> = { teamId: Number(request.teamId) || 0 }
        if (request.name !== undefined) body.name = String(request.name).trim()
        if (request.intro !== undefined) body.intro = String(request.intro).trim()
        if (request.announcement !== undefined)
          body.announcement = String(request.announcement).trim()
        return apiCall(
          () => httpClient.post("/api/user/team/update", body),
          (response) => ({ message: response.data?.message || "团队资料已更新" }),
          "更新团队失败",
          null,
        )
      },
      /** B6：用户当前团队只读映射（他人主页展示；未加入团队 team=null） */
      ofUser: async (userId: number): Promise<stdResponse<TeamOfUserData>> => {
        const id = Number(userId) || 0
        return apiCall<TeamOfUserData>(
          () => httpClient.get("/api/user/team/of-user", { params: { userId: id } }),
          (response) => {
            const body = response.data || {}
            const rawTeam = body.team
            const team =
              rawTeam && Number(rawTeam.teamId) > 0
                ? { teamId: Number(rawTeam.teamId), teamName: String(rawTeam.teamName || "") }
                : null
            return { data: { team }, message: body.message || "获取用户团队成功" }
          },
          "获取用户团队失败",
          { team: null },
        )
      },
    },
    /**
     * B6 班级读接口（v1）：教师/助教/管理员可读（学生 403），只按 type 过滤、只返回 active。
     * 任务建任务对象下拉与后台班级页共用；返回扁平 { code, message, list }（无该维度）。
     */
    classes: {
      list: async (request: ClassListRequest = {}): Promise<stdResponse<ClassListData>> => {
        const params: Record<string, string> = {}
        if (request.type) params.type = request.type
        return apiCall<ClassListData>(
          () => httpClient.get("/api/user/classes", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                list: Array.isArray(body.list) ? body.list.map(normalizeClassItem) : [],
              },
              message: body.message || "获取班级列表成功",
            }
          },
          "获取班级列表失败",
          { list: [] },
        )
      },
    },
    message: {
      conversations: async (
        page = 1,
        pageSize = 20,
      ): Promise<stdResponse<MessageConversationListResponse>> => {
        return apiCall<MessageConversationListResponse>(
          () =>
            httpClient.get<MessageConversationListResponse>("/api/user/message/conversations", {
              params: { page, pageSize },
            }),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "获取私信失败" }
            }
            return { data: response.data, message: "获取私信成功" }
          },
          "获取私信失败",
          {
            success: false,
            list: [],
            total: 0,
            page,
            pageSize,
            unreadCount: 0,
          },
        )
      },
      thread: async (
        userId: number,
        page = 1,
        pageSize = 30,
      ): Promise<stdResponse<MessageThreadResponse>> => {
        return apiCall<MessageThreadResponse>(
          () =>
            httpClient.get<MessageThreadResponse>("/api/user/message/thread", {
              params: { userId, page, pageSize },
            }),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "获取聊天记录失败" }
            }
            return { data: response.data, message: "获取聊天记录成功" }
          },
          "获取聊天记录失败",
          {
            success: false,
            otherUser: {
              userId,
              username: "",
              name: "",
              avatar: "",
              deleted: false,
            },
            list: [],
            total: 0,
            page,
            pageSize,
          },
        )
      },
      send: async (
        receiverId: number,
        content: string,
      ): Promise<stdResponse<MessageSendResponse>> => {
        return apiCall<MessageSendResponse>(
          () =>
            httpClient.post<MessageSendResponse>("/api/user/message/send", { receiverId, content }),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "发送私信失败" }
            }
            return {
              data: response.data,
              message: response.data.message || "发送成功",
            }
          },
          "发送私信失败",
          {
            success: false,
            message: "",
            data: {
              id: 0,
              threadId: 0,
              senderId: 0,
              receiverId,
              content: "",
              isRead: false,
              createdAt: 0,
            },
          },
        )
      },
      markRead: async (userId: number): Promise<stdResponse> => {
        return apiCall(
          () => httpClient.post("/api/user/message/read", { userId }),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "标记已读失败" }
            }
            return { data: response.data, message: "已读" }
          },
          "标记已读失败",
          null,
        )
      },
      unreadCount: async (): Promise<stdResponse<MessageUnreadCountResponse>> => {
        return apiCall<MessageUnreadCountResponse>(
          () => httpClient.get<MessageUnreadCountResponse>("/api/user/message/unread-count", {}),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "获取未读消息失败" }
            }
            return { data: response.data, message: "获取未读消息成功" }
          },
          "获取未读消息失败",
          { success: false, unreadCount: 0 },
        )
      },
      broadcast: async (content: string): Promise<stdResponse<MessageBroadcastResponse>> => {
        return apiCall<MessageBroadcastResponse>(
          () =>
            httpClient.post<MessageBroadcastResponse>("/api/user/message/broadcast", { content }),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "群发消息失败" }
            }
            return {
              data: response.data,
              message: response.data.message || `已发送给 ${response.data.count} 人`,
            }
          },
          "群发消息失败",
          { success: false, message: "", count: 0 },
        )
      },
    },
    system: {
      getRegisterInviteCode: async (): Promise<
        stdResponse<UserSystemRegisterInviteCodeResponse>
      > => {
        return apiCall<UserSystemRegisterInviteCodeResponse>(
          () => httpClient.get("/api/user/system/register-invite-code", {}),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "获取邀请码失败" }
            }
            return {
              data: response.data,
              message: response.data.message || "获取邀请码成功",
            }
          },
          "获取邀请码失败",
          { success: false, message: "", inviteCode: "" },
        )
      },
      updateRegisterInviteCode: async (
        request: UserSystemRegisterInviteCodeRequest,
      ): Promise<stdResponse<UserSystemRegisterInviteCodeResponse>> => {
        return apiCall<UserSystemRegisterInviteCodeResponse>(
          () => httpClient.post("/api/user/system/register-invite-code", request, {}),
          (response) => {
            if (response.status !== 200 || !response.data.success) {
              return { message: response.data.message || "更新邀请码失败" }
            }
            return {
              data: response.data,
              message: response.data.message || "邀请码已更新",
            }
          },
          "更新邀请码失败",
          { success: false, message: "", inviteCode: "" },
        )
      },
      operationLogs: async (
        request: { page?: number; pageSize?: number; action?: string } = {},
      ): Promise<stdResponse<OperationLogResponse>> => {
        return apiCall<OperationLogResponse>(
          () =>
            httpClient.get<OperationLogResponse>("/api/user/system/operation-logs", {
              params: request,
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取用户操作日志失败" }
            return {
              data: response.data,
              message: response.data.message || "获取用户操作日志成功",
            }
          },
          "获取用户操作日志失败",
          { code: 0, message: "", data: [], total: 0 },
        )
      },
    },
    plugin: {
      /** 授权页确认后换取一次性授权码（Cookie 会话鉴权） */
      authorizeCode: async (
        request: PluginAuthorizeCodeRequest,
      ): Promise<stdResponse<PluginAuthorizeCodeResult>> => {
        return apiCall<PluginAuthorizeCodeResult>(
          () => httpClient.post("/api/user/plugin/luogu/authorize-code", request, {}),
          (response) => {
            // 后端手写 Kratos 路由直接返回 {code,state,expiresAt,scope}；
            // 旧式包装则是 {code:0,data:{...}}，两种都兼容。
            const body = response.data ?? {}
            return {
              data: normalizePluginAuthorizeCodeResult(body.data ?? body),
              message: body.message || "授权成功",
            }
          },
          "发起授权失败",
          { code: "", state: "", expiresAt: 0, scope: "" },
        )
      },
      /** 本人已授权的插件设备列表 */
      listAuthorizations: async (): Promise<stdResponse<PluginAuthorizationInfo[]>> => {
        return apiCall<PluginAuthorizationInfo[]>(
          () => httpClient.get("/api/user/plugin/luogu/authorizations"),
          (response) => {
            // 后端返回 {authorizations:[...]}；兼容 {code:0,data:[...]} 与 {data:{items:[]}}。
            const body = response.data ?? {}
            const payload = body.data ?? body
            const rows = Array.isArray(payload)
              ? payload
              : Array.isArray(payload?.authorizations)
                ? payload.authorizations
                : Array.isArray(payload?.items)
                  ? payload.items
                  : []
            return {
              data: normalizePluginAuthorizationList(rows),
              message: body.message || "获取授权设备成功",
            }
          },
          "获取授权设备失败",
          [],
        )
      },
      /** 撤销单个设备（authorizationId）或全部设备（all=true），只能撤本人 */
      revoke: async (request: {
        authorizationId?: number
        all?: boolean
      }): Promise<stdResponse> => {
        return apiCall(
          () => httpClient.post("/api/user/plugin/luogu/revoke", request, {}),
          (response) => ({
            message:
              response.data?.message || (request.all ? "已撤销全部设备授权" : "已撤销该设备授权"),
          }),
          "撤销设备授权失败",
          null,
        )
      },
    },
  }

  /**
   * 后台管理接口（二期）：本轮只有团队治理三件套（仅管理员；F6 后台团队页复用）。
   * 班级 / 用户 / 名单 / 文化 / 任务 / 教师账号等 admin 接口由后续 PR 追加。
   */
  static admin = {
    team: {
      list: async (request: AdminTeamListRequest = {}): Promise<stdResponse<AdminTeamListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 20, 50)
        const params: Record<string, string | number> = { page, pageSize }
        const keyword = String(request.keyword || "").trim()
        if (keyword) params.keyword = keyword
        if (request.status) params.status = request.status
        return apiCall<AdminTeamListData>(
          () => httpClient.get("/api/user/admin/team/list", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                page: Number(body.page) || page,
                pageSize: Number(body.pageSize) || pageSize,
                total: Number(body.total) || 0,
                list: Array.isArray(body.list) ? body.list : [],
              },
              message: body.message || "获取后台团队列表成功",
            }
          },
          "获取后台团队列表失败",
          { page, pageSize, total: 0, list: [] },
        )
      },
      /** 管理员强制解散（confirmName 二次确认） */
      disband: async (request: TeamDisbandRequest): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post("/api/user/admin/team/disband", {
              teamId: Number(request.teamId) || 0,
              confirmName: String(request.confirmName || ""),
            }),
          (response) => ({ message: response.data?.message || "团队已强制解散" }),
          "强制解散团队失败",
          null,
        )
      },
      /** 管理员踢人（不能踢组长，组长问题走强制解散） */
      memberRemove: async (request: TeamMemberRemoveRequest): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post("/api/user/admin/team/member/remove", {
              teamId: Number(request.teamId) || 0,
              userId: Number(request.userId) || 0,
            }),
          (response) => ({ message: response.data?.message || "成员已被移出团队" }),
          "移出团队成员失败",
          null,
        )
      },
    },
    /**
     * 后台全站任务列表（仅管理员，openapi AdminTask_List）。
     * F6 后台任务页复用；status=active/archived/all（默认 all）。
     */
    task: {
      list: async (request: TaskAdminListRequest = {}): Promise<stdResponse<TaskAdminListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 20, 50)
        const params: Record<string, string | number> = { page, pageSize }
        if (request.status) params.status = request.status
        const keyword = String(request.keyword || "").trim()
        if (keyword) params.keyword = keyword
        return apiCall<TaskAdminListData>(
          () => httpClient.get("/api/core/admin/task/list", { params }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                page: Number(data.page) || page,
                pageSize: Number(data.pageSize) || pageSize,
                total: Number(data.total) || 0,
                dataSyncedAt: Number(data.dataSyncedAt) || 0,
                list: Array.isArray(data.list) ? data.list : [],
              },
              message: body.message || "获取后台任务列表成功",
            }
          },
          "获取后台任务列表失败",
          emptyTaskListData(page, pageSize),
        )
      },
    },
    /** B1/B6 后台用户管理（仅管理员）：列表 / 改组织信息 / 重置密码 */
    user: {
      list: async (request: AdminUserListRequest = {}): Promise<stdResponse<AdminUserListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 20, 100)
        const params: Record<string, string | number> = { page, pageSize }
        const keyword = String(request.keyword || "").trim()
        if (keyword) params.keyword = keyword
        if (Number(request.classId) > 0) params.classId = Number(request.classId)
        if (request.roleId) params.roleId = String(request.roleId)
        if (request.status) params.status = request.status
        return apiCall<AdminUserListData>(
          () => httpClient.get("/api/user/admin/user/list", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                page: Number(body.page) || page,
                pageSize: Number(body.pageSize) || pageSize,
                total: Number(body.total) || 0,
                list: Array.isArray(body.list) ? body.list.map(normalizeAdminUserItem) : [],
              },
              message: body.message || "获取用户列表成功",
            }
          },
          "获取用户列表失败",
          { page, pageSize, total: 0, list: [] },
        )
      },
      /** 改学号/班级/角色/状态/is_test（角色或状态变化后端强制重登） */
      updateOrg: async (request: AdminUserUpdateOrgRequest): Promise<stdResponse> => {
        const body: Record<string, unknown> = { userId: Number(request?.userId) || 0 }
        if (request?.studentId7 !== undefined) body.studentId7 = String(request.studentId7).trim()
        if (request?.studentId10 !== undefined)
          body.studentId10 = String(request.studentId10).trim()
        if (request?.classId !== undefined) body.classId = Number(request.classId) || 0
        if (request?.electiveClassId !== undefined)
          body.electiveClassId = Number(request.electiveClassId) || 0
        if (request?.status !== undefined) body.status = request.status
        if (request?.roleId !== undefined) body.roleId = Number(request.roleId) || 0
        if (request?.isTest !== undefined) body.isTest = Boolean(request.isTest)
        return apiCall(
          () => httpClient.post("/api/user/admin/user/update-org", body),
          (response) => ({ message: response.data?.message || "用户信息已更新" }),
          "更新用户信息失败",
          null,
        )
      },
      /** 重置密码：返回一次性临时密码（仅本次可见） */
      resetPassword: async (userId: number): Promise<stdResponse<AdminUserResetPasswordData>> => {
        const id = Number(userId) || 0
        return apiCall<AdminUserResetPasswordData>(
          () => httpClient.post("/api/user/admin/user/reset-password", { userId: id }),
          (response) => {
            const body = response.data || {}
            return {
              data: { tempPassword: String(body.tempPassword || "") },
              message: body.message || "密码已重置",
            }
          },
          "重置密码失败",
          { tempPassword: "" },
        )
      },
    },
    /** B6 班级管理写接口（仅管理员；读接口复用 API.user.classes.list） */
    classes: {
      create: async (
        request: AdminClassCreateRequest,
      ): Promise<stdResponse<AdminClassActionData>> => {
        const body: Record<string, unknown> = {
          type: String(request?.type || "admin"),
          name: String(request?.name || "").trim(),
          college: String(request?.college || "").trim(),
          major: String(request?.major || "").trim(),
        }
        return apiCall<AdminClassActionData>(
          () => httpClient.post("/api/user/admin/classes/create", body),
          (response) => {
            const data = response.data || {}
            return {
              data: {
                classId: Number(data.classId) || 0,
                movedUsers: Number(data.movedUsers) || 0,
              },
              message: data.message || "班级已创建",
            }
          },
          "创建班级失败",
          { classId: 0, movedUsers: 0 },
        )
      },
      update: async (
        request: AdminClassUpdateRequest,
      ): Promise<stdResponse<AdminClassActionData>> => {
        const body: Record<string, unknown> = { classId: Number(request?.classId) || 0 }
        if (request?.name !== undefined) body.name = String(request.name).trim()
        if (request?.college !== undefined) body.college = String(request.college).trim()
        if (request?.major !== undefined) body.major = String(request.major).trim()
        return apiCall<AdminClassActionData>(
          () => httpClient.post("/api/user/admin/classes/update", body),
          (response) => {
            const data = response.data || {}
            return {
              data: {
                classId: Number(data.classId) || Number(request?.classId) || 0,
                movedUsers: 0,
              },
              message: data.message || "班级已更新",
            }
          },
          "更新班级失败",
          { classId: Number(request?.classId) || 0, movedUsers: 0 },
        )
      },
      /** 软删班级（有成员引用时后端 409「班级仍有成员」） */
      remove: async (classId: number): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post("/api/user/admin/classes/delete", { classId: Number(classId) || 0 }),
          (response) => ({ message: response.data?.message || "班级已归档" }),
          "删除班级失败",
          null,
        )
      },
      /** 合并班级（仅同类型；成员迁到目标班后归档源班） */
      merge: async (
        sourceClassId: number,
        targetClassId: number,
      ): Promise<stdResponse<AdminClassActionData>> => {
        const body = {
          sourceClassId: Number(sourceClassId) || 0,
          targetClassId: Number(targetClassId) || 0,
        }
        return apiCall<AdminClassActionData>(
          () => httpClient.post("/api/user/admin/classes/merge", body),
          (response) => {
            const data = response.data || {}
            return {
              data: {
                classId: Number(data.classId) || 0,
                movedUsers: Number(data.movedUsers) || 0,
              },
              message: data.message || "班级已合并",
            }
          },
          "合并班级失败",
          { classId: 0, movedUsers: 0 },
        )
      },
    },
    /** B1/B6 名单导入（仅管理员，v1 精简字段）：模板 / 上传预览 / 确认 / 记录 / 批次详情 */
    roster: {
      preview: async (file: File, kind: RosterKind): Promise<stdResponse<RosterPreviewData>> => {
        const form = new FormData()
        form.append("file", file, file?.name || "roster.xlsx")
        form.append("kind", String(kind || "admin"))
        return apiCall<RosterPreviewData>(
          () => httpClient.post("/api/user/admin/roster/preview", form),
          (response) => {
            const body = response.data || {}
            return {
              data: normalizeRosterPreview(body),
              message: body.message || "名单预览成功",
            }
          },
          "上传名单失败",
          normalizeRosterPreview({}),
        )
      },
      /** 确认导入（只传 batchId；后端事务内重算 diff 并覆盖 diff_json） */
      commit: async (request: RosterCommitRequest): Promise<stdResponse<RosterCommitData>> => {
        const body = { batchId: Number(request?.batchId) || 0 }
        return apiCall<RosterCommitData>(
          () => httpClient.post("/api/user/admin/roster/commit", body),
          (response) => {
            const data = response.data || {}
            return {
              data: {
                added: Number(data.added) || 0,
                updated: Number(data.updated) || 0,
                unchanged: Number(data.unchanged) || 0,
              },
              message: data.message || "名单导入成功",
            }
          },
          "确认导入失败",
          { added: 0, updated: 0, unchanged: 0 },
        )
      },
      /** 批次详情回读（刷新/后退重建预览页；无 diff_json 时 diff=null） */
      batch: async (batchId: number): Promise<stdResponse<RosterBatchDetailData>> => {
        const id = Math.floor(Number(batchId) || 0)
        return apiCall<RosterBatchDetailData>(
          () =>
            httpClient.get("/api/user/admin/roster/batch", {
              params: { batchId: id },
            }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            const rawDiff = data.diff
            const diff =
              rawDiff && typeof rawDiff === "object"
                ? {
                    addedRows: Array.isArray(rawDiff.addedRows)
                      ? rawDiff.addedRows.map(normalizeRosterRow)
                      : [],
                    updatedRows: Array.isArray(rawDiff.updatedRows)
                      ? rawDiff.updatedRows.map(normalizeRosterRow)
                      : [],
                  }
                : null
            return {
              data: { batch: normalizeRosterBatchMeta(data.batch), diff },
              message: body.message || "获取批次详情成功",
            }
          },
          "获取批次详情失败",
          { batch: normalizeRosterBatchMeta({}), diff: null },
        )
      },
      /** 导入批次分页（status=previewed/committed/failed） */
      batches: async (
        request: RosterBatchListRequest = {},
      ): Promise<stdResponse<RosterBatchListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 10, 50)
        const params: Record<string, string | number> = { page, pageSize }
        if (request.status) params.status = request.status
        // kind 只发白名单值，空=全部（与 status 取交集；非法值后端 400，前端不允许发出）
        if (request.kind === "admin" || request.kind === "elective") {
          params.kind = request.kind
        }
        return apiCall<RosterBatchListData>(
          () => httpClient.get("/api/user/admin/roster/batches", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                page: Number(body.page) || page,
                pageSize: Number(body.pageSize) || pageSize,
                total: Number(body.total) || 0,
                list: Array.isArray(body.list) ? body.list.map(normalizeRosterBatch) : [],
              },
              message: body.message || "获取导入记录成功",
            }
          },
          "获取导入记录失败",
          { page, pageSize, total: 0, list: [] },
        )
      },
      /** 下载名单模板（CSV 流；带 Cookie） */
      template: async (kind: RosterKind): Promise<stdResponse<{ filename: string }>> => {
        const value = kind === "elective" ? "elective" : "admin"
        try {
          const response = await httpClient.get("/api/user/admin/roster/template", {
            params: { kind: value },
            responseType: "blob",
          })
          const blob = response.data as Blob
          const disposition = String(response.headers?.["content-disposition"] || "")
          const matched = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
          const filename =
            decodeURIComponent(matched?.[1] || "") ||
            (value === "elective" ? "roster-elective-template.csv" : "roster-admin-template.csv")
          triggerBrowserDownload(blob, filename)
          return { message: "模板已开始下载", success: true, data: { filename } }
        } catch (error: any) {
          const message = await messageFromBlobError(error, "下载名单模板失败")
          logApiError(error)
          return { message, success: false, data: { filename: "" } }
        }
      },
    },
  }

  static core = {
    /**
     * 二期文化板块（spec §9 / openapi Culture）：全部登录态，响应 { code, message, data }。
     * 时间字段一律 unix 秒；分页 page/pageSize（pageSize ≤50）；图片走 multipart。
     */
    culture: {
      /** 已发布文章列表（置顶优先；category 空/all=全部；honor 不在普通列表） */
      list: async (request: CultureListRequest = {}): Promise<stdResponse<CultureListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 10, 50)
        const params: Record<string, string | number> = { page, pageSize }
        const category = String(request.category || "").trim()
        if (category && category !== "all") params.category = category
        return apiCall<CultureListData>(
          () => httpClient.get("/api/core/culture/list", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: normalizeCultureListData(body.data, page, pageSize),
              message: body.message || "获取文章列表成功",
            }
          },
          "获取文章列表失败",
          emptyCultureListData(page, pageSize),
        )
      },
      /** 文章详情（含正文、点赞/收藏状态、权限标记；阅读数由后端 +1） */
      article: async (id: number): Promise<stdResponse<CultureArticleDetailInfo>> => {
        const articleId = Number(id) || 0
        return apiCall<CultureArticleDetailInfo>(
          () => httpClient.get("/api/core/culture/article", { params: { id: articleId } }),
          (response) => {
            const body = response.data || {}
            const record = (body.data && typeof body.data === "object" ? body.data : {}) as any
            return {
              data: {
                ...normalizeCultureArticle(record),
                reviewerId: Number(record.reviewerId) || 0,
                canEdit: Boolean(record.canEdit),
                canDelete: Boolean(record.canDelete),
                canReview: Boolean(record.canReview),
                canPin: Boolean(record.canPin),
              },
              message: body.message || "获取文章详情成功",
            }
          },
          "获取文章详情失败",
          {
            ...emptyCultureArticle(),
            reviewerId: 0,
            canEdit: false,
            canDelete: false,
            canReview: false,
            canPin: false,
          },
        )
      },
      /** 我的收藏（仅已发布文章，按收藏时间倒序） */
      favorites: async (
        request: CultureStatusListRequest = {},
      ): Promise<stdResponse<CultureListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 10, 50)
        return apiCall<CultureListData>(
          () => httpClient.get("/api/core/culture/favorites", { params: { page, pageSize } }),
          (response) => {
            const body = response.data || {}
            return {
              data: normalizeCultureListData(body.data, page, pageSize),
              message: body.message || "获取我的收藏成功",
            }
          },
          "获取我的收藏失败",
          emptyCultureListData(page, pageSize),
        )
      },
      /** 我的投稿（含待审/驳回，返回 contentMd 与 rejectReason 供编辑页回填/提示） */
      myArticles: async (
        request: CultureStatusListRequest = {},
      ): Promise<stdResponse<CultureListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 10, 50)
        const params: Record<string, string | number> = { page, pageSize }
        if (request.status) params.status = request.status
        return apiCall<CultureListData>(
          () => httpClient.get("/api/core/culture/my-articles", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: normalizeCultureListData(body.data, page, pageSize),
              message: body.message || "获取我的投稿成功",
            }
          },
          "获取我的投稿失败",
          emptyCultureListData(page, pageSize),
        )
      },
      /** 审核列表（教师/助教/管理员；默认 pending，status=all 查全部） */
      reviewList: async (
        request: CultureStatusListRequest = {},
      ): Promise<stdResponse<CultureListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 10, 50)
        const params: Record<string, string | number> = { page, pageSize }
        if (request.status) params.status = request.status
        return apiCall<CultureListData>(
          () => httpClient.get("/api/core/culture/review/list", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: normalizeCultureListData(body.data, page, pageSize),
              message: body.message || "获取审核列表成功",
            }
          },
          "获取审核列表失败",
          emptyCultureListData(page, pageSize),
        )
      },
      /** 待审红点（教师/助教/管理员；学生 403） */
      badge: async (): Promise<stdResponse<CultureBadgeData>> => {
        return apiCall<CultureBadgeData>(
          () => httpClient.get("/api/core/culture/badge"),
          (response) => {
            const body = response.data || {}
            return {
              data: { count: Number(body.data?.count) || 0 },
              message: body.message || "获取文化待审数成功",
            }
          },
          "获取文化待审数失败",
          { count: 0 },
        )
      },
      /** 投稿 / 发布（学生 pending；教师/助教/管理员直接 published） */
      create: async (request: CultureCreateRequest): Promise<stdResponse<CultureMutationData>> => {
        const payload = normalizeCultureCreatePayload(request)
        return apiCall<CultureMutationData>(
          () => httpClient.post("/api/core/culture/article/create", payload),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                id: Number(body.data?.id) || 0,
                status: String(body.data?.status || ""),
              },
              message: body.message || "保存成功",
            }
          },
          "保存文章失败",
          { id: 0, status: "" },
        )
      },
      /** 编辑（局部更新；学生改已发布/驳回文章会重新进入待审） */
      update: async (request: CultureUpdateRequest): Promise<stdResponse<CultureMutationData>> => {
        const payload = normalizeCultureUpdatePayload(request)
        return apiCall<CultureMutationData>(
          () => httpClient.post("/api/core/culture/article/update", payload),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                id: Number(body.data?.id) || Number(request?.id) || 0,
                status: String(body.data?.status || ""),
              },
              message: body.message || "保存成功",
            }
          },
          "保存文章失败",
          { id: Number(request?.id) || 0, status: "" },
        )
      },
      /** 删除文章（作者本人或教师/管理员；后端物理删除并级联清理点赞/收藏） */
      remove: async (id: number): Promise<stdResponse> => {
        return apiCall(
          () => httpClient.post("/api/core/culture/article/delete", { id: Number(id) || 0 }),
          (response) => ({ message: response.data?.message || "删除成功" }),
          "删除文章失败",
          null,
        )
      },
      /** 审核（通过/驳回；仅教师/助教/管理员；驳回必填理由） */
      review: async (request: CultureReviewRequest): Promise<stdResponse<CultureMutationData>> => {
        return apiCall<CultureMutationData>(
          () =>
            httpClient.post("/api/core/culture/article/review", {
              id: Number(request?.id) || 0,
              approve: Boolean(request?.approve),
              reason: String(request?.reason || "").trim(),
            }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                id: Number(body.data?.id) || Number(request?.id) || 0,
                status: String(body.data?.status || ""),
              },
              message: body.message || "审核完成",
            }
          },
          "审核文章失败",
          { id: Number(request?.id) || 0, status: "" },
        )
      },
      /** 点赞 toggle（仅已发布文章） */
      like: async (id: number): Promise<stdResponse<CultureLikeData>> => {
        return apiCall<CultureLikeData>(
          () => httpClient.post("/api/core/culture/article/like", { id: Number(id) || 0 }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                liked: Boolean(body.data?.liked),
                likeCount: Number(body.data?.likeCount) || 0,
              },
              message: body.message || "操作成功",
            }
          },
          "点赞失败",
          { liked: false, likeCount: 0 },
        )
      },
      /** 收藏 toggle（仅已发布文章） */
      favorite: async (id: number): Promise<stdResponse<CultureFavoriteData>> => {
        return apiCall<CultureFavoriteData>(
          () => httpClient.post("/api/core/culture/article/favorite", { id: Number(id) || 0 }),
          (response) => {
            const body = response.data || {}
            return {
              data: {
                favorited: Boolean(body.data?.favorited),
                favoriteCount: Number(body.data?.favoriteCount) || 0,
              },
              message: body.message || "操作成功",
            }
          },
          "收藏失败",
          { favorited: false, favoriteCount: 0 },
        )
      },
      /** 荣誉墙列表（所有登录用户只读；按获奖时间倒序） */
      honors: async (
        request: CultureHonorListRequest = {},
      ): Promise<stdResponse<CultureHonorListData>> => {
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 20, 50)
        return apiCall<CultureHonorListData>(
          () => httpClient.get("/api/core/culture/honors", { params: { page, pageSize } }),
          (response) => {
            const body = response.data || {}
            const data = (body.data && typeof body.data === "object" ? body.data : {}) as any
            return {
              data: {
                page: Number(data.page) || page,
                pageSize: Number(data.pageSize) || pageSize,
                total: Number(data.total) || 0,
                list: Array.isArray(data.list) ? data.list.map(normalizeCultureHonor) : [],
              },
              message: body.message || "获取荣誉墙成功",
            }
          },
          "获取荣誉墙失败",
          { page, pageSize, total: 0, list: [] },
        )
      },
      /** 新增荣誉记录（仅教师/管理员） */
      honorCreate: async (
        request: CultureHonorInput,
      ): Promise<stdResponse<CultureHonorMutationData>> => {
        return apiCall<CultureHonorMutationData>(
          () =>
            httpClient.post(
              "/api/core/culture/honors/create",
              normalizeCultureHonorPayload(request),
            ),
          (response) => {
            const body = response.data || {}
            return {
              data: { id: Number(body.data?.id) || 0 },
              message: body.message || "荣誉记录已保存",
            }
          },
          "保存荣誉记录失败",
          { id: 0 },
        )
      },
      /** 修改荣誉记录（仅教师/管理员） */
      honorUpdate: async (
        request: CultureHonorInput,
      ): Promise<stdResponse<CultureHonorMutationData>> => {
        return apiCall<CultureHonorMutationData>(
          () =>
            httpClient.post(
              "/api/core/culture/honors/update",
              normalizeCultureHonorPayload(request),
            ),
          (response) => {
            const body = response.data || {}
            return {
              data: { id: Number(body.data?.id) || Number(request?.id) || 0 },
              message: body.message || "荣誉记录已保存",
            }
          },
          "保存荣誉记录失败",
          { id: Number(request?.id) || 0 },
        )
      },
      /** 删除荣誉记录（仅教师/管理员） */
      honorDelete: async (id: number): Promise<stdResponse> => {
        return apiCall(
          () => httpClient.post("/api/core/culture/honors/delete", { id: Number(id) || 0 }),
          (response) => ({ message: response.data?.message || "删除成功" }),
          "删除荣誉记录失败",
          null,
        )
      },
      /**
       * 图片上传（multipart 字段 file；后端 ≤2MB、仅 jpg/png/webp）。
       * 413 单独映射成「图片过大」提示；其余错误透传后端中文 message。
       */
      assetUpload: async (file: File): Promise<stdResponse<CultureAssetUploadData>> => {
        const form = new FormData()
        form.append("file", file, file?.name || "image")
        try {
          const response = await httpClient.post("/api/core/culture/asset/upload", form)
          const body = response.data || {}
          const businessFailed =
            (body.code !== undefined && String(body.code) !== "0") || body.success === false
          if (businessFailed) {
            return {
              message: String(body.message || "图片上传失败"),
              success: false,
              data: { assetId: 0, url: "" },
            }
          }
          return {
            data: {
              assetId: Number(body.data?.assetId) || 0,
              url: String(body.data?.url || ""),
            },
            message: body.message || "上传成功",
            success: true,
          }
        } catch (error: any) {
          const status = Number(error?.response?.status || 0)
          const data = error?.response?.data
          let message = ""
          if (data && typeof data === "object" && typeof data.message === "string") {
            message = data.message
          }
          if (!message && status === 413) message = "图片过大，请压缩到 2MB 以内"
          if (!message) message = normalizeApiError(error, "图片上传失败")
          logApiError(error)
          return { message, success: false, data: { assetId: 0, url: "" } }
        }
      },
    },
    /**
     * 二期任务（spec §8 / openapi Task）：全部登录态，响应 { code, message, data }。
     * 时间字段一律 unix 秒；分页 page/pageSize（pageSize ≤50）。
     */
    task: {
      /** 任务列表：scope=mine 我收到的 / scope=created 我布置的（含归档状态筛选） */
      list: async (request: TaskListRequest = {}): Promise<stdResponse<TaskListData>> => {
        const scope = request.scope === "created" ? "created" : "mine"
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 10, 50)
        const params: Record<string, string | number> = { scope, page, pageSize }
        if (scope === "created" && request.status) params.status = request.status
        return apiCall<TaskListData>(
          () => httpClient.get("/api/core/task/list", { params }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                page: Number(data.page) || page,
                pageSize: Number(data.pageSize) || pageSize,
                total: Number(data.total) || 0,
                dataSyncedAt: Number(data.dataSyncedAt) || 0,
                list: Array.isArray(data.list) ? data.list : [],
              },
              message: body.message || "获取任务列表成功",
            }
          },
          "获取任务列表失败",
          emptyTaskListData(page, pageSize),
        )
      },
      /** 任务详情：items / targets / 我的进度 / 当前用户可执行动作 */
      detail: async (id: number): Promise<stdResponse<TaskDetailData>> => {
        const taskId = Number(id) || 0
        return apiCall<TaskDetailData>(
          () => httpClient.get("/api/core/task/detail", { params: { id: taskId } }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                task: data.task || emptyTaskInfo(),
                items: Array.isArray(data.items) ? data.items : [],
                targets: normalizeTaskTargetInfos(data.targets),
                myProgress: normalizeTaskProgress(data.myProgress),
                canManage: Boolean(data.canManage),
                canManualCheck: Boolean(data.canManualCheck),
                dataSyncedAt: Number(data.dataSyncedAt) || 0,
              },
              message: body.message || "获取任务详情成功",
            }
          },
          "获取任务详情失败",
          {
            task: emptyTaskInfo(),
            items: [],
            targets: [],
            myProgress: null,
            canManage: false,
            canManualCheck: false,
            dataSyncedAt: 0,
          },
        )
      },
      /** 建任务：title/description/startAt/dueAt/targets/items（多对象 + 三类 item） */
      create: async (request: TaskCreateRequest): Promise<stdResponse<TaskCreateResult>> => {
        const payload = normalizeTaskWritePayload(request)
        return apiCall<TaskCreateResult>(
          () => httpClient.post("/api/core/task/create", payload),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: { taskId: Number(data.taskId) || 0 },
              message: body.message || "任务创建成功",
            }
          },
          "创建任务失败",
          { taskId: 0 },
        )
      },
      /** 修改任务 = 旧任务归档（写快照）+ 新建任务（spec §8.4，新任务 creator=操作者） */
      update: async (request: TaskUpdateRequest): Promise<stdResponse<TaskUpdateResult>> => {
        const payload = {
          taskId: Number(request?.taskId) || 0,
          ...normalizeTaskWritePayload(request),
        }
        return apiCall<TaskUpdateResult>(
          () => httpClient.post("/api/core/task/update", payload),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                taskId: Number(data.taskId) || 0,
              },
              message: body.message || "任务已修改（旧任务已归档）",
            }
          },
          "修改任务失败",
          { taskId: 0 },
        )
      },
      /** 归档任务（写 task_snapshots 快照；幂等；只能归档不物理删除） */
      archive: async (taskId: number): Promise<stdResponse<TaskArchiveResult>> => {
        const id = Number(taskId) || 0
        return apiCall<TaskArchiveResult>(
          () => httpClient.post("/api/core/task/archive", { taskId: id }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                taskId: Number(data.taskId) || id,
                alreadyArchived: Boolean(data.alreadyArchived),
              },
              message: body.message || "任务已归档",
            }
          },
          "归档任务失败",
          { taskId: id, alreadyArchived: false },
        )
      },
      /** 人工确认 / 覆盖（done=false 撤销后回自动判定；助教仅自己选班班） */
      manualCheck: async (
        request: TaskManualCheckRequest,
      ): Promise<stdResponse<TaskManualCheckResult>> => {
        const payload = {
          taskId: Number(request?.taskId) || 0,
          itemId: Number(request?.itemId) || 0,
          userId: Number(request?.userId) || 0,
          done: Boolean(request?.done),
          note: String(request?.note || "").trim(),
        }
        return apiCall<TaskManualCheckResult>(
          () => httpClient.post("/api/core/task/manual-check", payload),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                taskId: Number(data.taskId) || payload.taskId,
                itemId: Number(data.itemId) || payload.itemId,
                userId: Number(data.userId) || payload.userId,
                done: Boolean(data.done),
                source: String(data.source || "none"),
              },
              message: body.message || "操作成功",
            }
          },
          "人工确认失败",
          {
            taskId: payload.taskId,
            itemId: payload.itemId,
            userId: payload.userId,
            done: false,
            source: "none",
          },
        )
      },
      /** 任务统计（教师/助教/管理员）：完成率 / 未完成名单 / 分项 / 按对象对比 */
      stats: async (request: TaskStatsRequest): Promise<stdResponse<TaskStatsData>> => {
        const taskId = Number(request?.taskId) || 0
        const params: Record<string, string | number> = { taskId }
        if (request?.targetType) params.targetType = request.targetType
        if (Number(request?.targetId) > 0) params.targetId = Number(request.targetId)
        return apiCall<TaskStatsData>(
          () => httpClient.get("/api/core/task/stats", { params }),
          (response) => {
            const body = response.data || {}
            return {
              data: normalizeTaskStatsData(body.data),
              message: body.message || "获取任务统计成功",
            }
          },
          "获取任务统计失败",
          emptyTaskStatsData(),
        )
      },
      /** 班级/团队任务完成汇总（B7 target-summary：只给计数，登录可读；班级详情「任务完成情况」用） */
      targetSummary: async (
        request: TaskTargetSummaryRequest,
      ): Promise<stdResponse<TaskTargetSummaryData>> => {
        const targetType = request?.targetType === "team" ? "team" : "class"
        const targetId = Number(request?.targetId) || 0
        const params: Record<string, string | number> = { targetType, targetId }
        if (request?.status) params.status = request.status
        return apiCall<TaskTargetSummaryData>(
          () => httpClient.get("/api/core/task/target-summary", { params }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                targetType: String(data.targetType || targetType),
                targetId: Number(data.targetId) || targetId,
                targetName: String(data.targetName || ""),
                total: Number(data.total) || 0,
                list: Array.isArray(data.list)
                  ? data.list.map((item: any) => ({
                      taskId: Number(item?.taskId) || 0,
                      title: String(item?.title || ""),
                      dueAt: Number(item?.dueAt) || 0,
                      itemCount: Number(item?.itemCount) || 0,
                      totalMembers: Number(item?.totalMembers) || 0,
                      doneMembers: Number(item?.doneMembers) || 0,
                      completionRate: Number(item?.completionRate) || 0,
                    }))
                  : [],
              },
              message: body.message || "获取任务完成汇总成功",
            }
          },
          "获取任务完成汇总失败",
          emptyTaskTargetSummary(),
        )
      },
      /**
       * CSV 导出（带 Cookie 的 Blob 下载；后端已写 UTF-8 BOM）。
       * 失败时尽量从 Blob 里解析后端 JSON 错误文案，避免只显示「导出失败」。
       */
      export: async (request: TaskStatsRequest): Promise<stdResponse<{ filename: string }>> => {
        const taskId = Number(request?.taskId) || 0
        const params: Record<string, string | number> = { taskId }
        if (request?.targetType) params.targetType = request.targetType
        if (Number(request?.targetId) > 0) params.targetId = Number(request.targetId)
        try {
          const response = await httpClient.get("/api/core/task/export", {
            params,
            responseType: "blob",
          })
          const blob = response.data as Blob
          const disposition = String(response.headers?.["content-disposition"] || "")
          const matched = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
          const filename = decodeURIComponent(matched?.[1] || "") || "task-" + taskId + ".csv"
          triggerBrowserDownload(blob, filename)
          return {
            message: "任务 CSV 已开始下载",
            success: true,
            data: { filename },
          }
        } catch (error: any) {
          let message = "导出任务 CSV 失败"
          const data = error?.response?.data
          if (data instanceof Blob) {
            try {
              const text = await data.text()
              const parsed = JSON.parse(text)
              if (parsed?.message) message = String(parsed.message)
            } catch {
              // 非 JSON 错误体时保留兜底文案
            }
          } else {
            message = normalizeApiError(error, message)
          }
          logApiError(error)
          return { message, success: false, data: { filename: "" } }
        }
      },
      /** 侧栏红点：别人布置给我且未完成的任务数（自建 / 归档不计） */
      badge: async (): Promise<stdResponse<TaskBadgeData>> => {
        return apiCall<TaskBadgeData>(
          () => httpClient.get("/api/core/task/badge"),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: { count: Number(data.count) || 0 },
              message: body.message || "获取任务红点成功",
            }
          },
          "获取任务红点失败",
          { count: 0 },
        )
      },
      /** 归档任务快照（转班/离校后旧完成记录仍可查；普通成员只看本人记录） */
      archiveDetail: async (id: number): Promise<stdResponse<TaskArchiveDetailData>> => {
        const taskId = Number(id) || 0
        return apiCall<TaskArchiveDetailData>(
          () => httpClient.get("/api/core/task/archive/detail", { params: { id: taskId } }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            const snapshot = data.snapshot && typeof data.snapshot === "object" ? data.snapshot : {}
            return {
              data: {
                task: data.task || emptyTaskInfo(),
                archivedAt: Number(data.archivedAt) || 0,
                snapshot: {
                  ...emptyTaskArchiveSnapshot(),
                  ...snapshot,
                  items: Array.isArray(snapshot.items) ? snapshot.items : [],
                  targets: normalizeTaskTargetInfos(snapshot.targets),
                  summary: {
                    totalMembers: Number(snapshot.summary?.totalMembers) || 0,
                    completedMembers: Number(snapshot.summary?.completedMembers) || 0,
                    completionRate: Number(snapshot.summary?.completionRate) || 0,
                    items: Array.isArray(snapshot.summary?.items) ? snapshot.summary.items : [],
                  },
                  members: Array.isArray(snapshot.members) ? snapshot.members : [],
                  member: snapshot.member || null,
                },
              },
              message: body.message || "获取归档任务成功",
            }
          },
          "获取归档任务失败",
          {
            task: emptyTaskInfo(),
            archivedAt: 0,
            snapshot: emptyTaskArchiveSnapshot(),
          },
        )
      },
    },
    /**
     * 历史做题记录导出（03 §6 / 05 §2）：
     * - 单人（self/user）同步下载：records() 直接触发浏览器下载，不进「我的导出」；
     * - 班级/队伍异步：createJob() → 轮询 job()/jobs() → downloadJob() 取 ZIP。
     * 错误一律返回 success=false + 中文 message，并把 httpStatus 带给调用方分流。
     */
    exportRecords: {
      /**
       * 单人同步导出 GET /core/export/records（03 §6.2）。
       * 成功即触发浏览器下载（后端已写 UTF-8 BOM），返回文件名与行数（X-Jufe-Export-Rows）。
       */
      records: async (query: ExportQuery): Promise<stdResponse<ExportRecordsData>> => {
        const params = buildExportParams(query)
        const fallbackName = fallbackFilename(query.scope, query.format, new Date())
        try {
          const response = await httpClient.get("/api/core/export/records", {
            params,
            responseType: "blob",
            timeout: EXPORT_TRANSFER_TIMEOUT_MS,
          })
          const filename = filenameFromDisposition(
            response.headers?.["content-disposition"],
            fallbackName,
          )
          const rows = Math.max(0, Number(response.headers?.["x-jufe-export-rows"]) || 0)
          const students = Math.max(0, Number(response.headers?.["x-jufe-export-students"]) || 0)
          triggerBrowserDownload(response.data as Blob, filename)
          return {
            message: "",
            success: true,
            data: { filename, rows, students, httpStatus: 200, retryAfterSec: 0 },
          }
        } catch (error: any) {
          logApiError(error)
          const status = exportErrorStatus(error)
          const message = await exportErrorMessage(error, "导出失败，请稍后重试")
          return {
            message,
            success: false,
            data: {
              filename: "",
              rows: 0,
              students: 0,
              httpStatus: status,
              retryAfterSec: exportRetryAfter(error),
            },
          }
        }
      },
      /** 创建班级/队伍异步导出任务 POST /core/export/job（202 + jobId，03 §6.3） */
      createJob: async (query: ExportQuery): Promise<stdResponse<ExportCreateJobData>> => {
        const body: Record<string, unknown> = {
          scope: query.scope,
          targetId: Math.floor(Number(query.targetId) || 0),
          format: query.format === "txt" ? "txt" : "csv",
          onlyAc: Boolean(query.onlyAc),
        }
        const from = Math.max(0, Math.floor(Number(query.from) || 0))
        const to = Math.max(0, Math.floor(Number(query.to) || 0))
        if (from > 0) body.from = from
        if (to > 0) body.to = to
        const platforms = normalizeExportPlatforms(query.platforms)
        // 空 = 全部平台；全选 6 平台也不传，避免与后端默认值重复（03 §6.3）
        if (platforms.length > 0 && platforms.length < EXPORT_PLATFORMS.length) {
          body.platforms = platforms
        }
        try {
          const response = await httpClient.post("/api/core/export/job", body)
          const payload = exportPayload(response.data)
          const jobId = String(payload.jobId || "")
          if (!jobId) {
            return {
              message: "创建导出任务失败",
              success: false,
              data: { jobId: "", status: "", httpStatus: response.status || 0, retryAfterSec: 0 },
            }
          }
          return {
            message: "",
            success: true,
            data: {
              jobId,
              status: String(payload.status || "queued"),
              httpStatus: response.status || 202,
              retryAfterSec: 0,
            },
          }
        } catch (error: any) {
          logApiError(error)
          const status = exportErrorStatus(error)
          // 503 + 业务码 50000：EXPORT_ENABLED=false 或消费者不可用，用后端文案兜底
          const fallback = status === 503 ? "导出功能暂不可用，请稍后再试" : "创建导出任务失败"
          const message = await exportErrorMessage(error, fallback)
          return {
            message,
            success: false,
            data: {
              jobId: "",
              status: "",
              httpStatus: status,
              retryAfterSec: exportRetryAfter(error),
            },
          }
        }
      },
      /** 任务状态 GET /core/export/job?id=（仅发起人；列表轮询兜底用） */
      job: async (id: string): Promise<stdResponse<ExportJobInfo>> => {
        return apiCall<ExportJobInfo>(
          () => httpClient.get("/api/core/export/job", { params: { id } }),
          (response) => {
            const payload = exportPayload(response.data)
            const raw = payload.job && typeof payload.job === "object" ? payload.job : payload
            return { data: normalizeExportJob(raw), message: "" }
          },
          "获取导出任务失败",
          normalizeExportJob(null),
        )
      },
      /** 我的导出列表 GET /core/export/jobs?limit=（24h 内，仅发起人；03 §6.3） */
      jobs: async (limit: number = 20): Promise<stdResponse<ExportJobListData>> => {
        const safeLimit = Math.min(50, Math.max(1, Math.floor(Number(limit) || 20)))
        return apiCall<ExportJobListData>(
          () => httpClient.get("/api/core/export/jobs", { params: { limit: safeLimit } }),
          (response) => {
            const body = response.data || {}
            const payload = exportPayload(body)
            // 列表响应体兼容 {jobs:[…]} / {list:[…]} / 裸数组 / {data:[…]}（03 §6.3）
            const rawList = Array.isArray(body)
              ? body
              : Array.isArray(body.data)
                ? body.data
                : Array.isArray(payload.jobs)
                  ? payload.jobs
                  : Array.isArray(payload.list)
                    ? payload.list
                    : Array.isArray(payload)
                      ? payload
                      : []
            return {
              data: {
                list: rawList.map(normalizeExportJob),
                total: Math.max(0, Number(payload.total) || rawList.length),
              },
              message: "",
            }
          },
          "获取导出记录失败",
          { list: [], total: 0 },
        )
      },
      /**
       * 下载异步 ZIP GET /core/export/job/file?id=（仅发起人，24h 内；03 §6.3）。
       * 失败保留 httpStatus，「我的导出」据此把 404 置为已过期。
       */
      downloadJob: async (
        id: string,
        fallbackName: string = "导出文件.zip",
      ): Promise<stdResponse<ExportDownloadData>> => {
        try {
          const response = await httpClient.get("/api/core/export/job/file", {
            params: { id },
            responseType: "blob",
            timeout: EXPORT_TRANSFER_TIMEOUT_MS,
          })
          const filename = filenameFromDisposition(
            response.headers?.["content-disposition"],
            fallbackName,
          )
          triggerBrowserDownload(response.data as Blob, filename)
          return {
            message: "",
            success: true,
            data: { filename, httpStatus: 200 },
          }
        } catch (error: any) {
          logApiError(error)
          const status = exportErrorStatus(error)
          const fallback = status === 503 ? "导出功能暂不可用，请稍后再试" : "下载导出文件失败"
          const message = await exportErrorMessage(error, fallback)
          return {
            message,
            success: false,
            data: { filename: "", httpStatus: status },
          }
        }
      },
    },
    /**
     * 题目链接解析（Phase 2 / POST /api/core/problem/resolve）：
     * 把粘贴的 OJ 题目链接批量归一成平台 / 题号 / 题名（≤20 行）。
     * 单条失败不整批失败，失败行看 item.errorCode / errorMessage。
     */
    problem: {
      resolve: async (
        request: CoreProblemResolveRequest,
      ): Promise<stdResponse<CoreProblemResolveData>> => {
        const lines = Array.isArray(request?.lines)
          ? request.lines
              .map((line) => String(line || "").trim())
              .filter(Boolean)
              .slice(0, 20)
          : []
        return apiCall<CoreProblemResolveData>(
          () => httpClient.post("/api/core/problem/resolve", { lines }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                items: Array.isArray(data.items)
                  ? data.items.map(normalizeResolvedProblemItem)
                  : [],
                resolved: Math.max(0, Number(data.resolved) || 0),
                failed: Math.max(0, Number(data.failed) || 0),
              },
              message: body.message || "解析题目链接成功",
            }
          },
          "解析题目链接失败",
          { items: [], resolved: 0, failed: 0 },
        )
      },
    },
    operationLogs: async (
      request: { page?: number; pageSize?: number; action?: string } = {},
    ): Promise<stdResponse<OperationLogResponse>> => {
      return apiCall<OperationLogResponse>(
        () =>
          httpClient.get<OperationLogResponse>("/api/core/operation-logs", {
            params: request,
          }),
        (response) => {
          if (response.status !== 200) return { message: "获取核心操作日志失败" }
          return {
            data: response.data,
            message: response.data.message || "获取核心操作日志成功",
          }
        },
        "获取核心操作日志失败",
        { code: 0, message: "", data: [], total: 0 },
      )
    },
    snapshot: {
      get: async <T = any>(
        userId: number,
        kind: "weekly_report" | "achievement" | string,
        sourceHash = "",
      ): Promise<stdResponse<FeatureSnapshotResponse<T>>> => {
        return apiCall<FeatureSnapshotResponse<T>>(
          () =>
            httpClient.get<FeatureSnapshotResponse<T>>("/api/core/snapshot", {
              params: { userId, kind, sourceHash },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取快照失败" }
            return {
              data: response.data,
              message: response.data.message || "获取快照成功",
            }
          },
          "获取快照失败",
          {
            code: 0,
            message: "",
            userId,
            kind,
            sourceHash,
            payload: {} as T,
            exists: false,
            stale: true,
            generatedAt: 0,
          },
        )
      },
      save: async <T = any>(
        userId: number,
        kind: "weekly_report" | "achievement" | string,
        sourceHash: string,
        payload: T,
      ): Promise<stdResponse<FeatureSnapshotResponse<T>>> => {
        return apiCall<FeatureSnapshotResponse<T>>(
          () =>
            httpClient.post<FeatureSnapshotResponse<T>>("/api/core/snapshot", {
              userId,
              kind,
              sourceHash,
              payload,
            }),
          (response) => {
            if (response.status !== 200) return { message: "保存快照失败" }
            return {
              data: response.data,
              message: response.data.message || "保存快照成功",
            }
          },
          "保存快照失败",
          {
            code: 0,
            message: "",
            userId,
            kind,
            sourceHash,
            payload,
            exists: false,
            stale: true,
            generatedAt: 0,
          },
        )
      },
    },
    achievement: {
      globalSnapshot: async (): Promise<stdResponse<AchievementGlobalSnapshotResponse>> => {
        return apiCall<AchievementGlobalSnapshotResponse>(
          () =>
            httpClient.get<AchievementGlobalSnapshotResponse>(
              "/api/core/achievement/global-snapshot",
              {},
            ),
          (response) => {
            if (response.status !== 200) return { message: "获取全站成就快照失败" }
            return {
              data: response.data,
              message: response.data.message || "获取全站成就快照成功",
            }
          },
          "获取全站成就快照失败",
          {
            code: 0,
            message: "",
            rates: {},
            nightPercentiles: {},
            siteContexts: {},
            generatedAt: 0,
          },
        )
      },
    },
    submitLog: {
      getById: async (
        id: number,
        cursor: number,
        limit: number = 50,
      ): Promise<stdResponse<CoreSubmitLogGetByIdResponse>> => {
        return apiCall<CoreSubmitLogGetByIdResponse>(
          () =>
            httpClient.get<CoreSubmitLogGetByIdResponse>("/api/core/submit-log/get-by-id", {
              params: { userId: id, limit, cursor },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取用户提交记录失败" }
            return {
              data: response.data,
              message: response.data.message || "获取用户提交记录成功",
            }
          },
          "获取用户提交记录失败",
          { data: [] },
        )
      },
    },
    spider: {
      set: async (request: CodeSpiderSetRequest): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }

        if (!useUserStore().isLogin) {
          stdRes.message = "用户未登录"
          return stdRes
        }

        // F1：提交前统一 trim；力扣再走一次 URL 提取 / 国际站拦截 / 格式校验，
        // 与后端 SetSpider 的兜底校验形成「双向处理」，避免粘贴整条主页链接存成坏数据。
        let username = typeof request.username === "string" ? request.username.trim() : ""
        if (request.platform === "LeetCode") {
          const parsed = Link.parseLeetCodeUsername(username)
          if (parsed.error) {
            stdRes.message = parsed.error
            return stdRes
          }
          username = parsed.value
        }
        if (username === "") {
          stdRes.message = "用户名不能为空"
          return stdRes
        }

        return apiCall(
          () =>
            httpClient.post<CodeSpiderSetResponse>(
              "/api/core/spider/set",
              { ...request, username },
              {},
            ),
          (response) => {
            if (response.status !== 200) return { message: "绑定 OJ 账号失败" }
            return { message: response.data.message || "绑定 OJ 账号成功" }
          },
          "绑定 OJ 账号失败",
          null,
        )
      },
      /** B13：洛谷用户名 → 数字 UID（后端登录保护 + 限流 + 短缓存）；纯数字由调用方直接直通 */
      resolveLuoguUser: async (
        query: string,
      ): Promise<stdResponse<{ uid: string; username: string }>> => {
        const stdRes: stdResponse<{ uid: string; username: string }> = {
          message: "",
          success: false,
          data: { uid: "", username: "" },
        }
        if (!useUserStore().isLogin) {
          stdRes.message = "用户未登录"
          return stdRes
        }
        const normalized = typeof query === "string" ? query.trim() : ""
        if (!normalized) {
          stdRes.message = "请输入洛谷数字 UID 或用户名"
          return stdRes
        }
        return apiCall<{ uid: string; username: string }>(
          () =>
            httpClient.get("/api/core/spider/luogu/resolve-user", {
              params: { query: normalized },
            }),
          (response) => {
            if (response.status !== 200) return { message: "解析洛谷用户失败" }
            const body = response.data || {}
            return {
              data: {
                uid: String(body.uid ?? ""),
                username: String(body.username ?? ""),
              },
              message: body.message || "解析成功",
            }
          },
          "解析洛谷用户失败",
          { uid: "", username: "" },
        )
      },
      update: async (userId: number, platform = ""): Promise<stdResponse> => {
        const stdRes: stdResponse = {
          message: "",
          success: false,
          data: null,
        }

        if (!useUserStore().isLogin) {
          stdRes.message = "用户未登录"
          return stdRes
        }

        return apiCall(
          () =>
            httpClient.post<CodeSpiderUpdateResponse>(
              "/api/core/spider/update",
              { userId, platform },
              {
                ...(platform ? { headers: { "X-Spider-Platform": platform } } : {}),
                // 爬虫刷新为长任务，单次放宽超时
                timeout: 30000,
              },
            ),
          (response) => {
            if (response.status !== 200) return { message: "更新数据失败" }
            return {
              data: response.data,
              message: response.data.message || "更新数据成功",
            }
          },
          "更新数据失败",
          null,
        )
      },
      /**
       * 解绑（彻底删除）某用户某平台的 OJ 账号与该平台抓取数据。
       * 后端手写路由 POST /v1/core/spider/unbind，权限：本人或教练/管理员。
       */
      unbind: async (
        userId: number,
        platform: string,
      ): Promise<stdResponse<SpiderUnbindResponse>> => {
        return apiCall<SpiderUnbindResponse>(
          () =>
            httpClient.post<SpiderUnbindResponse>("/api/core/spider/unbind", {
              userId,
              platform,
            }),
          (response) => {
            if (response.status !== 200) return { message: "解绑 OJ 账号失败" }
            const body = response.data
            if (Number(body.code) !== 0) return { message: body.message || "解绑 OJ 账号失败" }
            return { data: body, message: body.message || "已解绑 OJ 账号" }
          },
          "解绑 OJ 账号失败",
          { code: 0, message: "", userId, platform, removed: false },
        )
      },
      job: async (jobId: number): Promise<stdResponse<SpiderJobResponse>> => {
        return apiCall<SpiderJobResponse>(
          () =>
            httpClient.get<SpiderJobResponse>("/api/core/spider/job", {
              params: { jobId },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取抓取任务失败" }
            return {
              data: response.data,
              message: response.data.message || "获取抓取任务成功",
            }
          },
          "获取抓取任务失败",
          { code: 0, message: "", data: null as any },
        )
      },
      jobs: async (
        request: {
          scope?: "mine" | "all"
          status?: string
          page?: number
          pageSize?: number
          userId?: number
        } = {},
      ): Promise<stdResponse<SpiderJobsResponse>> => {
        return apiCall<SpiderJobsResponse>(
          () =>
            httpClient.get<SpiderJobsResponse>("/api/core/spider/jobs", {
              params: request,
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取抓取任务列表失败" }
            return {
              data: response.data,
              message: response.data.message || "获取抓取任务列表成功",
            }
          },
          "获取抓取任务列表失败",
          { code: 0, message: "", data: [], total: 0 },
        )
      },
      health: async (): Promise<stdResponse<SpiderHealthResponse>> => {
        return apiCall<SpiderHealthResponse>(
          () => httpClient.get<SpiderHealthResponse>("/api/core/spider/health", {}),
          (response) => {
            if (response.status !== 200) return { message: "获取抓取队列状态失败" }
            return {
              data: response.data,
              message: response.data.message || "抓取队列状态正常",
            }
          },
          "获取抓取队列状态失败",
          {
            code: 0,
            message: "",
            status: "failed",
            queued: 0,
            running: 0,
            failedToday: 0,
            generatedAt: 0,
          },
        )
      },
      retry: async (jobId: number): Promise<stdResponse<SpiderRetryResponse>> => {
        return apiCall<SpiderRetryResponse>(
          () => httpClient.post<SpiderRetryResponse>("/api/core/spider/retry", { jobId }),
          (response) => {
            if (response.status !== 200) return { message: "重试抓取任务失败" }
            return {
              data: response.data,
              message: response.data.message || "重试任务已加入队列",
            }
          },
          "重试抓取任务失败",
          { code: 0, message: "", jobId: 0 },
        )
      },
      status: async (userId: number): Promise<stdResponse<SpiderStatusResponse>> => {
        return apiCall<SpiderStatusResponse>(
          () =>
            httpClient.get<SpiderStatusResponse>("/api/core/spider/status", {
              params: { userId },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取数据可信度失败" }
            return {
              data: response.data,
              message: response.data.message || "获取数据可信度成功",
            }
          },
          "获取数据可信度失败",
          { code: 0, message: "", data: [], staleAfterSeconds: 86400, generatedAt: 0 },
        )
      },
      audit: async (userId: number): Promise<stdResponse<SpiderAuditResponse>> => {
        return apiCall<SpiderAuditResponse>(
          () =>
            httpClient.get<SpiderAuditResponse>("/api/core/spider/audit", {
              params: { userId },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取抓取审计失败" }
            return {
              data: response.data,
              message: response.data.message || "获取抓取审计成功",
            }
          },
          "获取抓取审计失败",
          { code: 0, message: "", userId, staleAfterSeconds: 86400, data: [] },
        )
      },
    },
    statistic: {
      explanation: async (): Promise<stdResponse<StatisticExplanationResponse>> => {
        return apiCall<StatisticExplanationResponse>(
          () => httpClient.get<StatisticExplanationResponse>("/api/core/statistic/explanation", {}),
          (response) => {
            if (response.status !== 200) return { message: "获取统计口径说明失败" }
            return {
              data: response.data,
              message: response.data.message || "获取统计口径说明成功",
            }
          },
          "获取统计口径说明失败",
          { code: 0, message: "", title: "统计口径说明", summary: "", bullets: [], generatedAt: 0 },
        )
      },
      heatmap: async (
        request: CoreStatisticHeatmapRequest,
      ): Promise<stdResponse<CoreStatisticHeatmapResponse>> => {
        return apiCall<CoreStatisticHeatmapResponse>(
          () =>
            httpClient.get<CoreStatisticHeatmapResponse>("/api/core/statistic/heatmap", {
              params: request,
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取热力图失败" }
            return {
              data: response.data,
              message: response.data.message || "获取热力图成功",
            }
          },
          "获取热力图失败",
          { code: "", data: [] },
        )
      },
      period: async (userId: number): Promise<stdResponse<CoreStatisticPeriodResponse>> => {
        const emptyPeriodItem = {
          lastMonth: 0,
          lastWeek: 0,
          lastYear: 0,
          thisMonth: 0,
          thisWeek: 0,
          thisYear: 0,
          today: 0,
          total: 0,
        }
        return apiCall<CoreStatisticPeriodResponse>(
          () =>
            httpClient.get<CoreStatisticPeriodResponse>("/api/core/statistic/period", {
              params: { userId },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取统计数据失败" }
            return {
              data: response.data,
              message: response.data.message || "获取统计数据成功",
            }
          },
          "获取统计数据失败",
          { code: "", data: { ac: emptyPeriodItem, submit: emptyPeriodItem } },
        )
      },
      /**
       * 批量排行榜（B5）：mode=user|class|team + 可选 classId/teamId + 内存分页（pageSize ≤50）。
       * 后端返回 { code,message,data:{mode,page,pageSize,total,list} }；本封装只做参数归一。
       */
      ranking: async (
        request: CoreStatisticRankingRequest = {},
      ): Promise<stdResponse<CoreStatisticRankingResponse>> => {
        const mode: RankingMode =
          request.mode === "class" ? "class" : request.mode === "team" ? "team" : "user"
        const page = Math.max(1, Math.floor(Number(request.page) || 1))
        const pageSize = normalizePageSize(request.pageSize, 50, 50)
        const params: Record<string, string | number> = { mode, page, pageSize }
        // C2：sort=week 由后端按本周 AC 排序；缺省 life（生涯）不传参保持旧接口兼容
        if (request.sort === "week") params.sort = "week"
        const classId = Math.floor(Number(request.classId) || 0)
        const teamId = Math.floor(Number(request.teamId) || 0)
        if (classId > 0) params.classId = classId
        if (teamId > 0) params.teamId = teamId
        return apiCall<CoreStatisticRankingResponse>(
          () => httpClient.get("/api/core/statistic/ranking", { params }),
          (response) => {
            if (response.status !== 200) return { message: "获取排行榜失败" }
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                code: Number(body.code) || 0,
                message: String(body.message || ""),
                data: {
                  mode: String(data.mode || mode),
                  page: Number(data.page) || page,
                  pageSize: Number(data.pageSize) || pageSize,
                  total: Number(data.total) || 0,
                  list: Array.isArray(data.list) ? data.list : [],
                },
              },
              message: body.message || "获取排行榜成功",
            }
          },
          "获取排行榜失败",
          {
            code: 0,
            message: "",
            data: { mode, page, pageSize, total: 0, list: [] },
          },
        )
      },
      /** 班级详情（spec §10.4）：汇总条 + 成员表（班内榜）+ 近 365 天每日 AC 合计 / 活跃人数。 */
      classDetail: async (classId: number): Promise<stdResponse<CoreStatisticClassDetailData>> => {
        const id = Math.floor(Number(classId) || 0)
        return apiCall<CoreStatisticClassDetailData>(
          () =>
            httpClient.get("/api/core/statistic/class-detail", {
              params: { classId: id },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取班级详情失败" }
            const body = response.data || {}
            const data = body.data || {}
            const summary = data.summary || {}
            return {
              data: {
                summary: {
                  classId: Number(summary.classId) || id,
                  className: String(summary.className || ""),
                  classType: String(summary.classType || ""),
                  members: Number(summary.members) || 0,
                  totalAc: Number(summary.totalAc) || 0,
                  avgAc: Number(summary.avgAc) || 0,
                  weekAc: Number(summary.weekAc) || 0,
                },
                members: Array.isArray(data.members) ? data.members : [],
                dailyAc: Array.isArray(data.dailyAc) ? data.dailyAc : [],
                dailyActive: Array.isArray(data.dailyActive) ? data.dailyActive : [],
              },
              message: body.message || "获取班级详情成功",
            }
          },
          "获取班级详情失败",
          {
            summary: {
              classId: id,
              className: "",
              classType: "",
              members: 0,
              totalAc: 0,
              avgAc: 0,
              weekAc: 0,
            },
            members: [],
            dailyAc: [],
            dailyActive: [],
          },
        )
      },
      /** 本班团队（class-teams）：队长当前属于该班的 active 团队 + 团队统计。 */
      classTeams: async (classId: number): Promise<stdResponse<CoreStatisticClassTeamsData>> => {
        const id = Math.floor(Number(classId) || 0)
        return apiCall<CoreStatisticClassTeamsData>(
          () =>
            httpClient.get("/api/core/statistic/class-teams", {
              params: { classId: id },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取本班团队失败" }
            const body = response.data || {}
            const data = body.data || {}
            return {
              data: {
                classId: Number(data.classId) || id,
                className: String(data.className || ""),
                classType: String(data.classType || ""),
                teams: Array.isArray(data.teams) ? data.teams : [],
              },
              message: body.message || "获取本班团队成功",
            }
          },
          "获取本班团队失败",
          { classId: id, className: "", classType: "", teams: [] },
        )
      },
      platformPeriod: async (
        userId: number,
      ): Promise<stdResponse<CoreStatisticPlatformPeriodResponse>> => {
        return apiCall<CoreStatisticPlatformPeriodResponse>(
          () =>
            httpClient.get<CoreStatisticPlatformPeriodResponse>(
              "/api/core/statistic/platform-period",
              {
                params: { userId },
              },
            ),
          (response) => {
            if (response.status !== 200) return { message: "获取平台统计数据失败" }
            return {
              data: response.data,
              message: response.data.message || "获取平台统计数据成功",
            }
          },
          "获取平台统计数据失败",
          { code: "", data: [] },
        )
      },
      teamPeriod: async (
        userIds: number[],
      ): Promise<stdResponse<CoreStatisticTeamPeriodResponse>> => {
        const emptyPeriodItem = {
          lastMonth: 0,
          lastWeek: 0,
          lastYear: 0,
          thisMonth: 0,
          thisWeek: 0,
          thisYear: 0,
          today: 0,
          total: 0,
        }
        return apiCall<CoreStatisticTeamPeriodResponse>(
          () =>
            httpClient.get<CoreStatisticTeamPeriodResponse>("/api/core/statistic/team-period", {
              params: { userIds: userIds.join(",") },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取团队统计数据失败" }
            return {
              data: response.data,
              message: response.data.message || "获取团队统计数据成功",
            }
          },
          "获取团队统计数据失败",
          {
            code: 0,
            message: "",
            members: [],
            total: {
              userId: 0,
              ac: emptyPeriodItem,
              submit: emptyPeriodItem,
              waTotal: 0,
            },
          },
        )
      },
      platformDetail: async (request: {
        userId: number
        platform: string
        mode?: "ac" | "submit"
        page?: number
        pageSize?: number
      }): Promise<stdResponse<StatisticPlatformDetailResponse>> => {
        return apiCall<StatisticPlatformDetailResponse>(
          () =>
            httpClient.get<StatisticPlatformDetailResponse>("/api/core/statistic/platform-detail", {
              params: request,
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取平台明细失败" }
            return {
              data: response.data,
              message: response.data.message || "获取平台明细成功",
            }
          },
          "获取平台明细失败",
          {
            code: 0,
            message: "",
            userId: request.userId,
            platform: request.platform as platform,
            mode: request.mode || "ac",
            page: request.page || 1,
            pageSize: request.pageSize || 30,
            total: 0,
            summary: {
              rawSubmits: 0,
              acceptedSubmits: 0,
              distinctSubmitted: 0,
              distinctAc: 0,
              filteredDuplicate: 0,
              filteredInvalid: 0,
            },
            policy: [],
            records: [],
            problems: [],
          },
        )
      },
      cacheStatus: async (userId = -1): Promise<stdResponse<StatisticCacheStatusResponse>> => {
        return apiCall<StatisticCacheStatusResponse>(
          () =>
            httpClient.get<StatisticCacheStatusResponse>("/api/core/statistic/cache-status", {
              params: { userId },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取缓存状态失败" }
            return {
              data: response.data,
              message: response.data.message || "获取缓存状态成功",
            }
          },
          "获取缓存状态失败",
          { code: 0, message: "", userId, generatedAt: 0, keys: [] },
        )
      },
      clearCache: async (userId = -1): Promise<stdResponse<StatisticCacheClearResponse>> => {
        return apiCall<StatisticCacheClearResponse>(
          () =>
            httpClient.post<StatisticCacheClearResponse>("/api/core/statistic/cache-clear", {
              userId,
            }),
          (response) => {
            if (response.status !== 200) return { message: "清理统计缓存失败" }
            return {
              data: response.data,
              message: response.data.message || "统计缓存已清理",
            }
          },
          "清理统计缓存失败",
          { code: 0, message: "", userId, deletedKeys: 0 },
        )
      },
    },
    contest: {
      /**
       * 平台赛程（C3 / 10 §2.6）：只读 contest_calendar，与「我参加的」contests 分表分接口。
       * phase 由服务端按当前时间计算；items 时间字段保持 unix 秒，由页面用现有上海时区工具展示。
       */
      calendar: async (
        request: CoreContestCalendarRequest = {},
      ): Promise<stdResponse<CoreContestCalendarResponse>> => {
        const limit = normalizePageSize(request.limit, 20, 200)
        const offset = Math.max(0, Math.floor(Number(request.offset) || 0))
        const params: Record<string, string | number> = { limit, offset }
        const from = Math.floor(Number(request.from) || 0)
        const to = Math.floor(Number(request.to) || 0)
        if (from > 0) params.from = from
        if (to > 0) params.to = to
        const platform = String(request.platform || "").trim()
        if (platform) params.platform = platform
        const phase = String(request.phase || "").trim()
        if (phase && phase !== "all") params.phase = phase
        return apiCall<CoreContestCalendarResponse>(
          () =>
            httpClient.get<CoreContestCalendarResponse>("/api/core/contest/calendar", { params }),
          (response) => {
            const body = response.data || {}
            const data = body.data || {}
            const items: CoreContestCalendarItem[] = Array.isArray(data.items)
              ? data.items.map((item: any) => ({
                  id: Number(item?.id) || 0,
                  platform: String(item?.platform || ""),
                  platformContestId: String(item?.platformContestId || ""),
                  title: String(item?.title || ""),
                  url: String(item?.url || ""),
                  startAt: Number(item?.startAt) || 0,
                  durationSeconds: Number(item?.durationSeconds) || 0,
                  endAt: Number(item?.endAt) || 0,
                  ruleType: String(item?.ruleType || ""),
                  kind: String(item?.kind || "other"),
                  phase: String(item?.phase || "all"),
                  source: String(item?.source || ""),
                }))
              : []
            return {
              data: {
                code: Number(body.code) || 0,
                message: String(body.message || ""),
                data: {
                  items,
                  total: Math.max(0, Number(data.total) || 0),
                  lastSyncedAt: Math.max(0, Number(data.lastSyncedAt) || 0),
                },
              },
              message: body.message || "获取赛程成功",
            }
          },
          "获取赛程失败",
          { code: 0, message: "", data: { items: [], total: 0, lastSyncedAt: 0 } },
        )
      },
      list: async (
        request: CoreContestListRequest,
      ): Promise<stdResponse<CoreContestListResponse>> => {
        return apiCall<CoreContestListResponse>(
          () =>
            httpClient.get<CoreContestListResponse>("/api/core/contest/list", {
              params: request,
            }),
          (response) => {
            if (response.data.code !== "0") return { message: "获取比赛列表失败" }
            response.data.data.forEach((item: CoreContestListData) => {
              // 先保住原始秒级时间戳再格式化：列表状态/相对时间不能靠解析本地化字符串。
              item.timeRaw = Number(item.time) || 0
              const time = Number(item.time) * 1000
              item.time = new Date(time).toLocaleString()
            })
            return { data: response.data, message: "获取比赛列表成功" }
          },
          "获取比赛列表失败",
          { code: "", message: "", data: [], total: 0 },
        )
      },
      ranking: async (
        request: CoreContestRankingRequest,
      ): Promise<stdResponse<CoreContestRankingResponse>> => {
        return apiCall<CoreContestRankingResponse>(
          () =>
            httpClient.get<CoreContestRankingResponse>("/api/core/contest/ranking", {
              params: {
                contest_id: request.contestId,
                limit: request.limit,
                offset: request.offset,
              },
            }),
          (response) => {
            if (response.data.code !== "0") return { message: "获取比赛排名失败" }
            // 原始时间戳先落盘（倒计时 / 已结束时长），再把展示字段转成人读字符串。
            response.data.contest.timeRaw = Number(response.data.contest.time) || 0
            response.data.contest.endTimeRaw = Number(response.data.contest.endTime || 0) || 0
            const time = Number(response.data.contest.time) * 1000
            response.data.contest.time = time > 0 ? new Date(time).toLocaleString() : ""
            const endTime = Number(response.data.contest.endTime || 0) * 1000
            response.data.contest.endTime = endTime > 0 ? new Date(endTime).toLocaleString() : ""
            response.data.problems = response.data.problems || []
            response.data.degradedReason = response.data.degradedReason || ""
            response.data.data = (response.data.data || []).map((item: CoreContestRankingData) => ({
              ...item,
              username: item.username || "",
              penalty: Number(item.penalty || 0),
              problemResults: item.problemResults || [],
            }))
            return { data: response.data, message: "获取比赛排名成功" }
          },
          "获取比赛排名失败",
          {
            code: "",
            message: "",
            contest: {
              id: 0,
              platform: "NowCoder" as platform,
              contestId: "",
              contestName: "",
              contestUrl: "",
              avatar: "",
              totalCount: 0,
              time: "",
              endTime: "",
            },
            data: [],
            total: 0,
            problems: [],
            degradedReason: "",
          },
        )
      },
    },
    bulletin: {
      list: async (
        page: number = 1,
        pageSize: number = 10,
      ): Promise<stdResponse<BulletinListResponse>> => {
        const stdRes: stdResponse<BulletinListResponse> = {
          message: "",
          success: false,
          data: { data: [], total: 0, page, pageSize },
        }
        try {
          const response = await httpClient.get("/api/core/bulletin/list", {
            params: { page, pageSize },
          })
          if (String(response.data.code) === "0") {
            stdRes.success = true
            stdRes.message = response.data.message || "获取公告列表成功"
            stdRes.data = {
              data: response.data.data || [],
              total: Number(response.data.total) || 0,
              page: Number(response.data.page) || page,
              pageSize: Number(response.data.pageSize) || pageSize,
            }
          } else {
            stdRes.message = response.data.message || "获取公告列表失败"
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "获取公告列表失败")
        }
        return stdRes
      },
      get: async (id: number): Promise<stdResponse<BulletinInfo>> => {
        return apiCall<BulletinInfo>(
          () => httpClient.get("/api/core/bulletin/get", { params: { id } }),
          (response) => {
            if (String(response.data.code) !== "0")
              return { message: response.data.message || "获取公告失败" }
            return {
              data: response.data.data,
              message: response.data.message || "获取公告成功",
            }
          },
          "获取公告失败",
          {
            id: 0,
            title: "",
            content: "",
            authorId: 0,
            authorName: "",
            isPinned: false,
            createdAt: 0,
            updatedAt: 0,
          },
        )
      },
      create: async (request: {
        title: string
        content: string
        isPinned?: boolean
      }): Promise<stdResponse<BulletinInfo>> => {
        return apiCall<BulletinInfo>(
          () => httpClient.post("/api/core/bulletin/create", request, {}),
          (response) => {
            if (String(response.data.code) !== "0")
              return { message: response.data.message || "创建公告失败" }
            return {
              data: response.data.data,
              message: response.data.message || "创建公告成功",
            }
          },
          "创建公告失败",
          {
            id: 0,
            title: "",
            content: "",
            authorId: 0,
            authorName: "",
            isPinned: false,
            createdAt: 0,
            updatedAt: 0,
          },
        )
      },
      update: async (request: {
        id: number
        title?: string
        content?: string
        isPinned?: boolean
      }): Promise<stdResponse<BulletinInfo>> => {
        return apiCall<BulletinInfo>(
          () => httpClient.post("/api/core/bulletin/update", request, {}),
          (response) => {
            if (String(response.data.code) !== "0")
              return { message: response.data.message || "更新公告失败" }
            return {
              data: response.data.data,
              message: response.data.message || "更新公告成功",
            }
          },
          "更新公告失败",
          {
            id: 0,
            title: "",
            content: "",
            authorId: 0,
            authorName: "",
            isPinned: false,
            createdAt: 0,
            updatedAt: 0,
          },
        )
      },
      delete: async (id: number): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.delete("/api/core/bulletin/delete", {
              params: { id },
            }),
          (response) => {
            if (String(response.data.code) !== "0")
              return { message: response.data.message || "删除公告失败" }
            return { message: response.data.message || "删除公告成功" }
          },
          "删除公告失败",
          null,
        )
      },
    },
  }
}
