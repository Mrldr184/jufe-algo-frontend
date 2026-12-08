/**
 * 通知管理工具类
 */

const normalizeMessage = (message: string, fallback: string) => {
  const value = String(message || "").trim()
  return value || fallback
}

type ToastType = "success" | "info" | "warn" | "error"

/** 自增 toast id（BIZ-13）：同一毫秒内连续触发也不会产生重复 id */
let toastSequence = 0

/** 生成全局唯一（单调递增）的 toast id，供通知组件作为列表 key 与定时器标识 */
export const nextToastId = (): number => {
  toastSequence += 1
  return toastSequence
}

const emitToast = (message: string, type: ToastType, fallback: string) => {
  window.dispatchEvent(
    new CustomEvent("show-toast", {
      detail: { id: nextToastId(), message: normalizeMessage(message, fallback), type },
    }),
  )
}

export default class Toast {
  static success = (message: string) => {
    emitToast(message, "success", "操作成功")
  }

  static info = (message: string) => {
    emitToast(message, "info", "提示")
  }

  static warn = (message: string) => {
    emitToast(message, "warn", "请注意")
  }

  static error = (message: string) => {
    emitToast(message, "error", "操作失败")
  }

  /**
   * @brief 自动处理API工具类产生的标准响应
   * @param response 标准响应
   * @param showSuccess 是否处理成功响应
   */
  static stdResponse = (
    response: { message?: string; success?: boolean | null },
    showSuccess: boolean = true,
    showError: boolean = showSuccess,
  ) => {
    const message = response.message || (response.success ? "操作成功" : "操作失败")
    if (response.success) {
      if (showSuccess) {
        Toast.success(message)
      }
    } else {
      if (showError) {
        Toast.error(message)
      }
    }
  }
}

/** 命名导出的便捷对象（新代码推荐；与默认导出的 Toast 类等价） */
export const toast = {
  success: (message: string) => Toast.success(message),
  info: (message: string) => Toast.info(message),
  warn: (message: string) => Toast.warn(message),
  error: (message: string) => Toast.error(message),
}
