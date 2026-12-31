/**
 * 学号归一与校验（前端把 7 位归一成 10 位，与后端 org 域规则逐条一致）。
 *
 * 两种现实格式：
 *   7 位  = 0 + 入学年份后两位 + 学号后 4 位      例 0256853
 *   10 位 = 22 + 入学年份后两位 + 0 + 学号后 4 位 例 2202506853
 * 数据库只存 10 位（varchar(10) CHECK ^[0-9]{10}$），所以认领提交前必须归一。
 *
 * 规则来源：后端 internal/org/internal/domain/studentid.go（NormalizeStudentID）。
 */

const STUDENT_ID_LEN_7 = 7
const STUDENT_ID_LEN_10 = 10
const STUDENT_ID_PREFIX_10 = "22"
const STUDENT_ID_SEPARATOR_10 = "0"

export interface StudentIdResult {
  /** 归一后的 10 位学号；非法时为空串 */
  studentId10: string
  /** 非法原因（中文，直接给表单展示）；合法为空串 */
  error: string
}

/** 7 位 → 10 位：0YYXXXX -> 22YYY0XXXX（逐位与后端 fromStudentID7 对齐） */
export const studentId10From7 = (seven: string): string =>
  STUDENT_ID_PREFIX_10 + seven.slice(0, 3) + STUDENT_ID_SEPARATOR_10 + seven.slice(3, 7)

/**
 * 把用户输入（7 位或 10 位数字）归一成 10 位学号。
 * 纯函数：不 trim 之外不做任何 I/O，供认领表单与测试共用。
 */
export const normalizeStudentId10 = (raw: unknown): StudentIdResult => {
  const value = typeof raw === "string" ? raw.trim() : String(raw ?? "").trim()
  if (!value) return { studentId10: "", error: "学号不能为空" }
  if (!/^[0-9]+$/.test(value)) return { studentId10: "", error: "学号只能包含数字" }
  if (value.length === STUDENT_ID_LEN_10) {
    if (!value.startsWith(STUDENT_ID_PREFIX_10)) {
      return { studentId10: "", error: "10 位学号必须以 22 开头" }
    }
    if (value.charAt(5) !== STUDENT_ID_SEPARATOR_10) {
      return { studentId10: "", error: "10 位学号第 6 位必须是 0" }
    }
    return { studentId10: value, error: "" }
  }
  if (value.length === STUDENT_ID_LEN_7) {
    return { studentId10: studentId10From7(value), error: "" }
  }
  return { studentId10: "", error: "学号必须是 7 位或 10 位数字" }
}
