/**
 * 首页新手引导：首次进入（无绑定 OJ）时显示，可关闭。
 *
 * 判定口径：当前用户不是教师（教师不能绑定 OJ），且统一同步总览的已绑定平台数为 0。
 * 关闭状态只记 localStorage（不设后端），key 见 ONBOARDING_DISMISSED_KEY。
 */
import { computed, ref } from "vue"
import { useOjSyncOverview } from "@/features/oj"
import { useAuthStore } from "@/shared/stores/auth"

export const ONBOARDING_DISMISSED_KEY = "home:onboarding:oj-dismissed"

const readDismissed = (): boolean => {
  try {
    return (
      typeof localStorage !== "undefined" && localStorage.getItem(ONBOARDING_DISMISSED_KEY) === "1"
    )
  } catch {
    return false
  }
}

const writeDismissed = (): void => {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(ONBOARDING_DISMISSED_KEY, "1")
  } catch {
    // 隐私模式下不可写：只在本次会话隐藏
  }
}

export const useOnboarding = () => {
  const auth = useAuthStore()
  const oj = useOjSyncOverview()

  const dismissed = ref(readDismissed())
  // OJ 绑定态探测完成前不闪现引导条
  const checked = ref(false)

  const visible = computed(
    () =>
      !dismissed.value &&
      !auth.isTeacher &&
      checked.value &&
      !oj.errorText.value &&
      oj.boundCount.value === 0,
  )

  const load = async (): Promise<void> => {
    if (dismissed.value || auth.isTeacher) {
      checked.value = true
      return
    }
    await oj.refresh()
    // 引导条只需要「是否已绑定」，不需要在首页后台持续轮询同步进度。
    oj.stop()
    checked.value = true
  }

  const dismiss = (): void => {
    dismissed.value = true
    writeDismissed()
  }

  return { visible, loading: oj.loading, load, dismiss }
}
