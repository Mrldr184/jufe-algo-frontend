import { computed, reactive, ref } from "vue"
import {
  createRosterStudent,
  deleteRosterStudent,
  updateRosterStudent,
  type RosterClearResult,
  type RosterStudent,
  type RosterStudentCreateRequest,
  type RosterStudentUpdateRequest,
} from "./api"
import { useRosterStudents } from "./useRosterStudents"
import { problemMessage } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"

/** 「学生名单」页签：列表、新增/编辑/删除与批量清空。 */
export function useUsersRosterStudents() {
  const {
    query,
    rows,
    loading,
    errorText,
    forbidden,
    classes,
    classesError,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
    loadClasses,
  } = useRosterStudents()

  // 三个页签各自单飞：第一次进入才请求；成功/失败都只发一次，页内刷新按钮负责重试
  let load: Promise<void> | null = null
  const ensure = async (): Promise<void> => {
    if (!load) {
      load = Promise.all([loadClasses(), refresh()]).then(() => undefined)
    }
    await load
  }

  // ── 新增单个学生（中危：会同步已认领账号姓名，弹窗红字说明） ──
  const createOpen = ref(false)

  /** 学生名单 tab 的卡头入口：保证班级下拉与列表已经取过数 */
  const openCreate = async (): Promise<void> => {
    await ensure()
    createOpen.value = true
  }

  const closeCreate = (): void => {
    createOpen.value = false
  }

  const submitCreate = async (body: RosterStudentCreateRequest): Promise<string> => {
    const result = await createRosterStudent(body)
    if (!result.problem) return ""
    if (result.problem.status === 409) {
      const detail = result.problem.detail?.trim()
      return (
        "该学号已在名单中，请到列表里用「编辑」修改，而不是再次新增。" +
        (detail ? "（" + detail + "）" : "")
      )
    }
    return problemMessage(result.problem)
  }

  const onCreated = async (studentId: string, name: string): Promise<void> => {
    createOpen.value = false
    // 列表按学号 keyset 分页：新行不保证落在第 1 页，用关键字把它定位出来
    await applyQuery({ keyword: studentId })
    toast.success("已新增 " + name + "（" + studentId + "），已按学号筛选定位")
  }

  // ── 单行编辑（中危：diff 确认在弹窗里） ──
  const studentEditOpen = ref(false)
  const studentEditTarget = ref<RosterStudent | null>(null)

  const closeStudentEdit = (): void => {
    studentEditOpen.value = false
  }

  const openStudentEdit = (student: RosterStudent): void => {
    studentEditTarget.value = student
    studentEditOpen.value = true
  }

  const submitStudentEdit = async (
    studentId: string,
    body: RosterStudentUpdateRequest,
  ): Promise<string> => {
    const result = await updateRosterStudent(studentId, body)
    return result.problem ? problemMessage(result.problem) : ""
  }

  const onStudentSaved = async (): Promise<void> => {
    studentEditOpen.value = false
    toast.success("已保存名单行")
    await refresh()
  }

  // ── 单行删除（高危：输入学号确认） ──
  const studentDeleteOpen = ref(false)
  const studentDeleteTarget = ref<RosterStudent | null>(null)

  const closeStudentDelete = (): void => {
    studentDeleteOpen.value = false
  }

  const openStudentDelete = (student: RosterStudent): void => {
    studentDeleteTarget.value = student
    studentDeleteOpen.value = true
  }

  const submitStudentDelete = async (studentId: string): Promise<string> => {
    const result = await deleteRosterStudent(studentId)
    return result.problem ? problemMessage(result.problem) : ""
  }

  const onStudentDeleted = async (): Promise<void> => {
    studentDeleteOpen.value = false
    toast.success("名单行已删除；账号保留，只清掉了班级归属")
    await refresh()
  }

  // ── 批量清空 / 删除（最高危：dry_run 预演 + 固定短语） ──
  const clearOpen = ref(false)

  /** 清空对话框的默认作用域：跟随当前筛选（没有筛选就是整档） */
  const openClear = (): void => {
    clearOpen.value = true
  }
  const closeClear = (): void => {
    clearOpen.value = false
  }

  const clearScope = computed(() => ({
    kind: (query.value.kind === "ELECTIVE" ? "ELECTIVE" : "ADMIN") as "ADMIN" | "ELECTIVE",
    classId: query.value.class_id,
    keyword: query.value.keyword,
  }))

  const onCleared = async (result: RosterClearResult): Promise<void> => {
    clearOpen.value = false
    toast.success(
      "已处理 " +
        result.matched_rows +
        " 行（保留 " +
        result.detached_rows +
        " / 删除 " +
        result.deleted_rows +
        "），账号保留",
    )
    if (result.scope.class_id && result.matched_rows > 0) {
      toast.info("该班名单已清空；如果班级本身也建错了，可到「班级管理」归档。")
    }
    await refresh()
  }

  return reactive({
    query,
    rows,
    loading,
    errorText,
    forbidden,
    classes,
    classesError,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
    createOpen,
    closeCreate,
    openCreate,
    submitCreate,
    onCreated,
    studentEditOpen,
    studentEditTarget,
    closeStudentEdit,
    openStudentEdit,
    submitStudentEdit,
    onStudentSaved,
    studentDeleteOpen,
    studentDeleteTarget,
    closeStudentDelete,
    openStudentDelete,
    submitStudentDelete,
    onStudentDeleted,
    clearOpen,
    openClear,
    closeClear,
    clearScope,
    onCleared,
    ensure,
  })
}

export type UsersRosterStudentsContext = ReturnType<typeof useUsersRosterStudents>
