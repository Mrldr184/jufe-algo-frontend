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
import { computed, ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage, type Problem } from "@/shared/api/problem"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"
import {
  findMyTeams,
  getUserDetail,
  listTasks,
  type Task,
  type TasksPage,
  type TasksQuery,
  type TaskStatusFilter,
} from "./api"
import type { TaskScope } from "./constants"
import { cursorFromLink } from "@/shared/utils/cursor"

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

const cursorOfLink = (link: string | undefined): string | undefined => {
  if (!link) return undefined
  return cursorFromLink(link)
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

  const rows = ref<Task[]>([])
  const page = ref<TasksPage | null>(null)
  const dataSyncedAt = ref<string | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)
  const scopeHint = ref("")

  const myClassId = ref<string | null>(null)
  const myTeamId = ref<string | null>(null)
  const resolvingScope = ref(false)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))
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

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    scopeHint.value = ""
    const query = await buildQuery()
    if (!query) {
      loading.value = false
      forbidden.value = false
      rows.value = []
      page.value = null
      dataSyncedAt.value = null
      return
    }
    if (cursor) query.cursor = cursor
    const result = await listTasks(query)
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    rows.value = result.data?.items ?? []
    page.value = result.data
    dataSyncedAt.value = result.data?.data_synced_at ?? null
  }

  const refresh = async (): Promise<void> => load(cursorOfLink(trail.value.current))

  const applyStatus = async (next: TaskStatusFilter): Promise<void> => {
    status.value = next
    trail.value = trailReset()
    await load()
  }

  const applyScope = async (next: TaskScope): Promise<void> => {
    scope.value = next
    trail.value = trailReset()
    await load()
  }

  const applyCreatorId = async (next: string): Promise<void> => {
    creatorFilter.value = next
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    trail.value = trailBack(trail.value)
    await load(cursorOfLink(trail.value.current))
  }

  return {
    status,
    scope,
    creatorFilter,
    rows,
    page,
    dataSyncedAt,
    loading,
    errorText,
    forbidden,
    scopeHint,
    resolvingScope,
    hasNext,
    hasPrev,
    depth,
    isAdminMode,
    pageSize,
    load,
    refresh,
    applyStatus,
    applyScope,
    applyCreatorId,
    goNext,
    goPrev,
  }
}
