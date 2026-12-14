/**
 * 任务列表状态（P17 / A09 / 首页卡共用）。
 *
 * - tabs：进行中 ACTIVE / 已归档 ARCHIVED（admin 可再切 ALL）；
 * - 对象筛选：我创建的 creator_id、我班 target_type=CLASS、我队 target_type=TEAM、个人 target_type=USER；
 *   列表接口没有「目标含我」谓词，学生态由后端可见范围保证，staff 态由页面作用域兜底；
 * - 分页：keyset 游标，next 链接原样取 cursor（不解析、不构造）；
 * - 「数据同步至 xx」唯一来源：GET /api/tasks 响应的 data_synced_at（全局水位，可 null）。
 *
 * 我班/我队 ID 契约没有直达接口：
 * - 我班：GET /api/users/{id} 的 admin_class_id / elective_class_id（本人可读）；
 * - 我队：GET /api/teams 过滤 my_role !== null（一人一队）。
 */
import { ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage, type Problem } from "@/shared/api/problem"
import { nextCursorOf } from "@/shared/utils/cursor"
import { useCursorList } from "@/shared/composables/useCursorList"
import {
  findMyTeams,
  getUserDetail,
  listTasks,
  type Task,
  type TasksQuery,
  type TaskStatusFilter,
} from "./api"
import type { TaskScope } from "./constants"

export interface UseTasksOptions {
  initialStatus?: TaskStatusFilter
  initialScope?: TaskScope
  /** 后台管理页：显示归档/全部与创建者筛选 */
  adminMode?: boolean
  pageSize?: number
}

export interface MyUnfinishedTasksResult {
  data: Task[] | null
  problem: Problem | null
}

/** 首页「我的未完成任务」：别人布置给我、ACTIVE、未完成；最多取 limit 条（契约无专有接口） */
export const fetchMyUnfinishedTasks = async (
  userId: string,
  limit = 3,
  maxPages = 5,
): Promise<MyUnfinishedTasksResult> => {
  const found: Task[] = []
  let cursor: string | undefined
  for (let page = 0; page < maxPages; page++) {
    const query: TasksQuery = {
      limit: 100,
      status: "ACTIVE",
      ...(cursor ? { cursor } : {}),
    }
    const result = await listTasks(query)
    if (result.problem) return { data: null, problem: result.problem }
    for (const task of result.data?.items ?? []) {
      if (task.creator_id === userId) continue
      if (task.my_completed !== false) continue
      found.push(task)
      if (found.length >= limit) return { data: found.slice(0, limit), problem: null }
    }
    const next = nextCursorOf(result.data)
    if (!next) break
    cursor = next
  }
  return { data: found.slice(0, limit), problem: null }
}

export const useTasks = (options: UseTasksOptions = {}) => {
  const auth = useAuthStore()
  const pageSize = options.pageSize ?? 20

  const status = ref<TaskStatusFilter>(options.initialStatus ?? "ACTIVE")
  const scope = ref<TaskScope>(options.initialScope ?? "all")
  const creatorFilter = ref("")

  const dataSyncedAt = ref<string | null>(null)
  const scopeHint = ref("")

  const myClassId = ref<string | null>(null)
  const myTeamId = ref<string | null>(null)
  const resolvingScope = ref(false)

  const isAdminMode = options.adminMode === true

  const resolveClassId = async (): Promise<string | null> => {
    if (myClassId.value) return myClassId.value
    const userId = auth.user?.id
    if (!userId) return null
    resolvingScope.value = true
    const result = await getUserDetail(userId)
    resolvingScope.value = false
    if (result.problem) {
      scopeHint.value = problemMessage(result.problem)
      return null
    }
    myClassId.value = result.data?.admin_class?.id ?? result.data?.elective_class?.id ?? null
    if (!myClassId.value) {
      scopeHint.value = "你当前没有班级，无法按「我班」筛选。"
    }
    return myClassId.value
  }

  const resolveTeamId = async (): Promise<string | null> => {
    if (myTeamId.value) return myTeamId.value
    resolvingScope.value = true
    const result = await findMyTeams()
    resolvingScope.value = false
    if (result.problem) {
      scopeHint.value = problemMessage(result.problem)
      return null
    }
    const team = result.data?.[0] ?? null
    myTeamId.value = team?.id ?? null
    if (!myTeamId.value) {
      scopeHint.value = "你当前没有团队，无法按「我队」筛选。"
    }
    return myTeamId.value
  }

  const buildQuery = async (): Promise<TasksQuery | null> => {
    const query: TasksQuery = {
      limit: pageSize,
      status: status.value,
    }
    const userId = auth.user?.id ?? ""

    if (scope.value === "created") {
      if (!userId) {
        scopeHint.value = "登录后才能查看「我创建的」任务。"
        return null
      }
      query.creator_id = userId
    } else if (scope.value === "personal") {
      if (!userId) {
        scopeHint.value = "登录后才能查看「个人」任务。"
        return null
      }
      query.target_type = "USER"
      query.target_id = userId
    } else if (scope.value === "class") {
      const classId = await resolveClassId()
      if (!classId) return null
      query.target_type = "CLASS"
      query.target_id = classId
    } else if (scope.value === "team") {
      const teamId = await resolveTeamId()
      if (!teamId) return null
      query.target_type = "TEAM"
      query.target_id = teamId
    } else if (isAdminMode && creatorFilter.value.trim()) {
      query.creator_id = creatorFilter.value.trim()
    }

    return query
  }

  const list = useCursorList({
    fetchPage: async (cursor) => {
      const query = await buildQuery()
      if (!query) {
        dataSyncedAt.value = null
        return { data: null, problem: null }
      }
      if (cursor) query.cursor = cursor
      return listTasks(query)
    },
    onPage: (page) => {
      dataSyncedAt.value = page.data_synced_at ?? null
    },
  })

  const applyStatus = async (next: TaskStatusFilter): Promise<void> => {
    status.value = next
    await list.reload()
  }

  const applyScope = async (next: TaskScope): Promise<void> => {
    scope.value = next
    await list.reload()
  }

  const applyCreatorId = async (next: string): Promise<void> => {
    creatorFilter.value = next
    await list.reload()
  }

  return {
    status,
    scope,
    creatorFilter,
    dataSyncedAt,
    scopeHint,
    resolvingScope,
    isAdminMode,
    pageSize,
    ...list,
    applyStatus,
    applyScope,
    applyCreatorId,
  }
}
