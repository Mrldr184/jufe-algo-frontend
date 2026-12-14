/**
 * 班级列表状态（W2-18）：type/status 筛选 + 游标分页 + 五态。
 */
import { ref } from "vue"
import {
  archiveClass,
  createClass,
  listClassMembers,
  listClasses,
  mergeClasses,
  patchClass,
  type ClassCreateRequest,
  type ClassMembersPage,
  type ClassMergeResponse,
  type ClassPatchRequest,
  type ClassMergeRequest,
  type ClassesQuery,
} from "./api"
import { useCursorList } from "@/shared/composables/useCursorList"
import { problemMessage } from "@/shared/api/problem"

export const useAdminClasses = () => {
  const query = ref<ClassesQuery>({ limit: 20 })
  const list = useCursorList({
    fetchPage: (cursor) => listClasses({ ...query.value, ...(cursor ? { cursor } : {}) }),
  })

  const applyQuery = async (next: Partial<ClassesQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    await list.reload()
  }

  const create = async (body: ClassCreateRequest) => {
    const result = await createClass(body)
    if (result.problem) return { error: problemMessage(result.problem) }
    await list.refresh()
    return { error: "" }
  }

  const rename = async (id: string, body: ClassPatchRequest) => {
    const result = await patchClass(id, body)
    if (result.problem) return { error: problemMessage(result.problem) }
    await list.refresh()
    return { error: "" }
  }

  /** 删除=归档；有成员时 409（提示先转班/合并） */
  const archive = async (id: string) => {
    const result = await archiveClass(id)
    if (result.problem) return { error: problemMessage(result.problem) }
    await list.refresh()
    return { error: "" }
  }

  const members = async (
    id: string,
    cursor?: string,
  ): Promise<{ page: ClassMembersPage | null; error: string }> => {
    const result = await listClassMembers(id, { limit: 50, ...(cursor ? { cursor } : {}) })
    if (result.problem) return { page: null, error: problemMessage(result.problem) }
    return { page: result.data, error: "" }
  }

  const merge = async (
    body: ClassMergeRequest,
  ): Promise<{ result: ClassMergeResponse | null; error: string }> => {
    const response = await mergeClasses(body)
    if (response.problem) return { result: null, error: problemMessage(response.problem) }
    await list.refresh()
    return { result: response.data, error: "" }
  }

  return {
    query,
    ...list,
    applyQuery,
    create,
    rename,
    archive,
    members,
    merge,
  }
}
