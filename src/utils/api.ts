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
import {
  isLastPage,
  MAX_PAGE_FETCH,
  mergePageItems,
  normalizePageSize,
  totalPagesOf,
} from "./pagination"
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
 * 学生认领走 claimRegister；这里不再收邮箱 / groupId（后端也不再使用）。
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
  /** @deprecated 二期起后端不再返回组 ID（groups 模型已下线），团队信息由后续团队接口提供 */
  groupId?: number
  roleId: number
  emailEnabled: boolean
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
  groupId: number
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

/** 批量排行榜请求（GET /core/statistic/ranking，后端一次聚合全站指标，替代逐人 N+1 请求）。 */
export interface CoreStatisticRankingRequest {
  mode?: "user" | "team"
  page?: number
  pageSize?: number
  [property: string]: any
}

/** 排行榜行：用户模式含 userId/username/period；团队模式含 groupId/groupName/members。 */
export interface CoreStatisticRankingItem {
  id: number
  userId?: number
  username?: string
  name: string
  avatar: string
  groupId: number
  groupName?: string
  describe?: string
  acCount: number
  submitCount: number
  lastSubmitTime: number
  members: number
  period?: CoreStatisticPeriodData
  [property: string]: any
}

export interface CoreStatisticRankingData {
  mode: "user" | "team"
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

export interface UserProfileMoveGroupRequest {
  userId: number
  groupId: number
}

export interface UserProfileMoveGroupResponse {
  code: string
  message: string
}

export interface UserGroupListResponse {
  list: Group[]
  total: number
  totalPage: number
  currentPage: number
  [property: string]: any
}

export interface Group {
  describe: string
  id: number
  name: string
  users: UserGroupUser[]
  [property: string]: any
}

export interface UserGroupCreateRequest {
  name: string
  describe: string
}

export interface UserGroupCreateResponse {
  id: number
  message: string
}

export interface UserGroupDeleteResponse {
  success: boolean
}

export interface UserGroupUpdateRequest {
  id: number
  name: string
  describe: string
}

export interface UserGroupUpdateResponse {
  success: boolean
}

export interface UserGroupGetResponse {
  describe: string
  avatar?: string
  id: number
  name: string
  ownerId?: number
  users: UserGroupUser[]
  [property: string]: any
}

export interface UserGroupUser {
  avatar: string
  groupId: number
  lastSubmit: string
  name: string
  userId: number
  username: string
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
  archivedBy: number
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
  isCreator: boolean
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
  /** 被归档的旧任务 */
  archivedTaskId: number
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
  studentId7: string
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
  taskId: number
  title: string
  status: TaskStatus | string
  startAt: number
  dueAt: number
  expired: boolean
  totalMembers: number
  completedMembers: number
  completionRate: number
  items: TaskStatsItemInfo[]
  unfinished: TaskUnfinishedMemberInfo[]
  byTarget: TaskTargetStatInfo[]
  dataSyncedAt: number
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
  classId: number
  electiveClassId: number
  targetRefs: string[]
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
 * 管理角色：全量（members/byTarget）；普通成员：裁剪视图（只含自己的 member，不含 members/byTarget）。
 */
export interface TaskArchiveSnapshotData {
  version: number
  archivedAt: number
  task: TaskArchiveSnapshotTask
  items: TaskArchiveSnapshotItem[]
  targets: TaskTargetInfo[]
  summary: TaskArchiveSnapshotSummary
  members?: TaskArchiveSnapshotMember[]
  byTarget?: TaskTargetStatInfo[]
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

export interface AgentSummaryRecentResponse {
  code: number
  msg: string
  resp: string
  [property: string]: any
}

export interface AgentSummaryRecentData {
  msg: string[]
  updateTime: string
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
  groupId?: number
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
  groupId: number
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
  archivedBy: 0,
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
  taskId: 0,
  title: "",
  status: "active",
  startAt: 0,
  dueAt: 0,
  expired: false,
  totalMembers: 0,
  completedMembers: 0,
  completionRate: 0,
  items: [],
  unfinished: [],
  byTarget: [],
  dataSyncedAt: 0,
})

const emptyTaskArchiveSnapshot = (): TaskArchiveSnapshotData => ({
  version: 1,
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
  byTarget: [],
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
    taskId: Number(record.taskId) || 0,
    title: String(record.title || ""),
    status: String(record.status || "active"),
    startAt: Number(record.startAt) || 0,
    dueAt: Number(record.dueAt) || 0,
    expired: Boolean(record.expired),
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
            groupId: "",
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
      moveGroup: async (request: UserProfileMoveGroupRequest): Promise<stdResponse> => {
        return apiCall(
          () =>
            httpClient.post<UserProfileMoveGroupResponse>(
              "/api/user/profile/move-group",
              request,
              {},
            ),
          (response) => {
            if (response.status !== 200) return { message: "移动用户组失败" }
            return { message: response.data.message || "移动用户组成功" }
          },
          "移动用户组失败",
          null,
        )
      },
      setEmailEnabled: async (userId: number, enabled: boolean): Promise<stdResponse> => {
        return apiCall(
          () => httpClient.post("/api/user/profile/set-email-enabled", { userId, enabled }),
          (response) => {
            if (response.status !== 200) return { message: "设置邮箱通知失败" }
            return { message: response.data.message || "设置邮箱通知成功" }
          },
          "设置邮箱通知失败",
          null,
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
    group: {
      /**
       * 分组列表（BIZ-15）：后端 `group.ListRequest` 只认 `page`/`size`（不是 pageNum/pageSize），
       * 且 `ListReply` 只有 list/total、没有 totalPage；前端不要依赖 totalPage 字段。
       */
      list: async (page: number, pageSize = 5): Promise<stdResponse<UserGroupListResponse>> => {
        const size = normalizePageSize(pageSize, 5)
        return apiCall<UserGroupListResponse>(
          () =>
            httpClient.get<UserGroupListResponse>("/api/user/group/list", {
              params: { page, size },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取分组列表失败" }
            const body = response.data || {}
            const total = Number((body as any).total) || 0
            return {
              data: {
                list: Array.isArray(body.list) ? body.list : [],
                total,
                totalPage: totalPagesOf(total, size),
                currentPage: page,
              },
              message: body.message || "获取分组列表成功",
            }
          },
          "获取分组列表失败",
          { list: [], total: 0, totalPage: 0, currentPage: page },
        )
      },
      /**
       * 拉取全部分组（BIZ-15）：循环取页直到“本页条数 < size”为止，不依赖 totalPage。
       * 供教练下拉框、组筛选等需要全量的场景使用。
       */
      listAll: async (pageSize = 100): Promise<stdResponse<UserGroupListResponse>> => {
        const size = normalizePageSize(pageSize, 100)
        const pages: Group[][] = []
        let total = 0
        const stdRes: stdResponse<UserGroupListResponse> = {
          message: "",
          success: false,
          data: { list: [], total: 0, totalPage: 0, currentPage: 1 },
        }
        try {
          for (let page = 1; page <= MAX_PAGE_FETCH; page += 1) {
            const response = await httpClient.get("/api/user/group/list", {
              params: { page, size },
            })
            const body = response.data || {}
            const failure = readBusinessFailure(body)
            if (failure.failed) {
              stdRes.message = failure.message || "获取分组列表失败"
              return stdRes
            }
            const list: Group[] = Array.isArray(body.list) ? body.list : []
            total = Math.max(total, Number(body.total) || 0)
            pages.push(list)
            if (isLastPage(list.length, size)) break
          }
          stdRes.success = true
          stdRes.message = "获取分组列表成功"
          stdRes.data = {
            list: mergePageItems(pages, (item) => Number((item as Group).id)),
            total,
            totalPage: totalPagesOf(total, size),
            currentPage: 1,
          }
        } catch (error: any) {
          logApiError(error)
          stdRes.message = normalizeApiError(error, "获取分组列表失败")
        }
        return stdRes
      },
      create: async (
        request: UserGroupCreateRequest,
      ): Promise<stdResponse<UserGroupCreateResponse>> => {
        return apiCall<UserGroupCreateResponse>(
          () => httpClient.post<UserGroupCreateResponse>("/api/user/group/create", request, {}),
          (response) => {
            if (response.status !== 200) return { message: "创建分组失败" }
            return {
              data: response.data,
              message: response.data.message || "创建分组成功",
            }
          },
          "创建分组失败",
          { id: 0, message: "" },
        )
      },
      delete: async (id: number): Promise<stdResponse<UserGroupDeleteResponse>> => {
        return apiCall<UserGroupDeleteResponse>(
          () => httpClient.post<UserGroupDeleteResponse>(`/api/user/group/delete`, { id }),
          (response) => {
            if (!response.data.success) return { message: "删除分组失败" }
            return { data: response.data, message: "删除分组成功" }
          },
          "删除分组失败",
          { success: false },
        )
      },
      update: async (
        request: UserGroupUpdateRequest,
      ): Promise<stdResponse<UserGroupUpdateResponse>> => {
        return apiCall<UserGroupUpdateResponse>(
          () => httpClient.post<UserGroupUpdateResponse>(`/api/user/group/update`, request, {}),
          (response) => {
            if (response.status !== 200) return { message: "更新分组失败" }
            return { data: response.data, message: "更新分组成功" }
          },
          "更新分组失败",
          { success: false },
        )
      },
      get: async (id: number): Promise<stdResponse<UserGroupGetResponse>> => {
        return apiCall<UserGroupGetResponse>(
          () =>
            httpClient.get<UserGroupGetResponse>(`/api/user/group/get`, {
              params: { id },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取分组失败" }
            return { data: response.data, message: "获取分组成功" }
          },
          "获取分组失败",
          { id: 0, name: "", describe: "", users: [] },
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
                isCreator: Boolean(data.isCreator),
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
            isCreator: false,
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
                archivedTaskId: Number(data.archivedTaskId) || 0,
                taskId: Number(data.taskId) || 0,
              },
              message: body.message || "任务已修改（旧任务已归档）",
            }
          },
          "修改任务失败",
          { archivedTaskId: 0, taskId: 0 },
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
                  byTarget: Array.isArray(snapshot.byTarget) ? snapshot.byTarget : [],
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
      ranking: async (
        request: CoreStatisticRankingRequest = {},
      ): Promise<stdResponse<CoreStatisticRankingResponse>> => {
        const mode = request.mode === "team" ? "team" : "user"
        return apiCall<CoreStatisticRankingResponse>(
          () =>
            httpClient.get<CoreStatisticRankingResponse>("/api/core/statistic/ranking", {
              params: request,
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取排行榜失败" }
            return {
              data: response.data,
              message: response.data.message || "获取排行榜成功",
            }
          },
          "获取排行榜失败",
          {
            code: 0,
            message: "",
            data: {
              mode,
              page: request.page || 1,
              pageSize: request.pageSize || 10,
              total: 0,
              list: [],
            },
          },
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
                groupId: request.groupId,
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
              groupId: Number(item.groupId || 0),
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

  static agent = {
    summary: {
      recent: async (userId: number): Promise<stdResponse<AgentSummaryRecentData>> => {
        return apiCall<AgentSummaryRecentData>(
          () =>
            httpClient.get<AgentSummaryRecentResponse>("/api/agent/summary/recent", {
              params: { userId },
            }),
          (response) => {
            if (response.status !== 200) return { message: "获取AI总结失败" }
            if (response.data.code === 1) {
              return {
                data: { msg: [response.data.msg], updateTime: "" },
                message: "AI总结生成中",
              }
            }
            const data = JSON.parse(response.data.resp) as AgentSummaryRecentData
            return { data, message: "获取AI总结成功" }
          },
          "获取AI总结失败",
          { msg: [], updateTime: "" },
        )
      },
    },
  }
}
