/**
 * 游标列表的唯一状态实现。
 *
 * 页面与 feature 只拿数据与翻页动作，不碰 cursor：
 * - cursor 只从响应链接里取（cursorFromLink），不在各处手写 indexOf/slice；
 * - 上一页靠内置后退栈（后端除排行榜外都不回 prev）；
 * - 每个请求带序号，回来时序号不匹配就丢弃：快速连点不会让旧响应覆盖新响应；
 * - 换筛选统一走 reload()（清空后退栈后重拉第一页）。
 */
import { computed, ref, type Ref } from "vue"
import { problemMessage, type Problem } from "@/shared/api/problem"
import {
  cursorFromLink,
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"

/** 分页响应的公共形状：items 可缺省（空页照样返回链接），next/prev 是整条链接 */
export interface CursorPage<T> {
  items?: T[] | null
  next?: string | null
  prev?: string | null
}

export interface CursorListResult<P> {
  data: P | null
  problem: Problem | null
}

/** 从页对象上取出条目类型（各接口的 items 元素类型不同） */
export type CursorItemOf<P> = P extends { items?: (infer I)[] | null } ? I : never

export interface CursorProblemContext {
  /** 失败那次请求带的游标（第一页为 undefined） */
  cursor?: string
  /** 清空后退栈（游标失效后回第一页用） */
  reset: () => void
}

export interface CursorListOptions<P> {
  /** 唯一取数入口：cursor 由本 composable 从链接里切好传入 */
  fetchPage: (cursor?: string) => Promise<CursorListResult<P>>
  /** 403 时标无权限；默认 status === 403 */
  forbiddenOf?: (problem: Problem) => boolean
  /** 命中时只标无权限、不写 errorText（整页交给 NoPermission） */
  silentForbidden?: (problem: Problem) => boolean
  /** 成功拿到一页后的副作用（额外字段，如 data_synced_at） */
  onPage?: (page: P) => void
  /** 特殊错误处理：返回字符串则用它覆盖 errorText */
  onProblem?: (problem: Problem, ctx: CursorProblemContext) => string | undefined
  /** 错误文案映射；默认 problemMessage */
  errorTextOf?: (problem: Problem) => string
}

export const useCursorList = <P extends CursorPage<unknown>>(options: CursorListOptions<P>) => {
  const rows = ref([]) as Ref<CursorItemOf<P>[]>
  const page = ref(null) as Ref<P | null>
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)
  const problem = ref<Problem | null>(null)

  /** 请求序号：只有最后一次发出的请求能写状态 */
  let seq = 0

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailDepth(trail.value) > 1 || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const resetTrail = (): void => {
    trail.value = trailReset()
  }

  const load = async (cursor?: string): Promise<void> => {
    const ticket = ++seq
    loading.value = true
    errorText.value = ""
    forbidden.value = false
    problem.value = null
    const result = await options.fetchPage(cursor)
    if (ticket !== seq) return
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      problem.value = result.problem
      const handled = options.onProblem?.(result.problem, { cursor, reset: resetTrail })
      if (handled !== undefined) {
        errorText.value = handled
        return
      }
      if (options.silentForbidden?.(result.problem)) {
        forbidden.value = true
        return
      }
      if ((options.forbiddenOf ?? isForbidden)(result.problem)) forbidden.value = true
      errorText.value = (options.errorTextOf ?? problemMessage)(result.problem)
      return
    }
    if (!result.data) {
      // fetchPage 主动跳过（如筛选条件还不成立）：按空页处理，不请求也不报错
      rows.value = []
      page.value = null
      return
    }
    rows.value = (result.data.items ?? []) as CursorItemOf<P>[]
    page.value = result.data
    options.onPage?.(result.data)
  }

  /** 刷新当前页：取后退栈里链接的 cursor，不把整条链接当游标 */
  const refresh = async (): Promise<void> => load(cursorFromLink(trail.value.current))

  /** 换筛选：清空后退栈后重拉第一页 */
  const reload = async (): Promise<void> => {
    resetTrail()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const next = page.value?.next
    const cursor = nextCursorOf(page.value)
    if (!next || !cursor) return
    trail.value = trailForward(trail.value, next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    if (trailDepth(trail.value) <= 1 && !hasPrevPage(page.value)) return
    trail.value = trailBack(trail.value)
    await load(cursorFromLink(trail.value.current))
  }

  /** 清空并作废在途请求（弹窗关闭等） */
  const clear = (): void => {
    seq += 1
    rows.value = []
    page.value = null
    trail.value = trailReset()
    loading.value = false
    errorText.value = ""
    forbidden.value = false
    problem.value = null
  }

  return {
    rows,
    page,
    trail,
    loading,
    errorText,
    forbidden,
    problem,
    hasNext,
    hasPrev,
    depth,
    load,
    refresh,
    reload,
    resetTrail,
    goNext,
    goPrev,
    clear,
  }
}

const isForbidden = (problem: Problem): boolean => problem.status === 403
