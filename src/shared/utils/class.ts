/**
 * 班级引用展示：ClassRef | null → 名称；空值统一「暂无信息」。
 *
 * 班级空值是合法状态，页面不得用「未绑定」或 0/空串冒充。
 * shared 层用结构类型，不 import 生成类型。
 */

export interface ClassLike {
  id: string
  name: string
}

export const CLASS_EMPTY_TEXT = "暂无信息"

/** 班级引用 → 展示名称；null/缺名统一「暂无信息」 */
export const displayClass = (ref: ClassLike | null | undefined): string =>
  ref && typeof ref.name === "string" && ref.name.trim() ? ref.name : CLASS_EMPTY_TEXT
