/**
 * 首页新手引导：首次进入（无绑定 OJ）时显示，可关闭。
 *
 * 判定口径：当前用户不是教师（教师不能绑定 OJ），且「已绑定平台」联合数为 0
 * （服务端绑定 ∪ 生效中的插件授权，见 08 §2.6-5）。
 * 关闭状态只记 localStorage（不设后端），key 见 ONBOARDING_DISMISSED_KEY。
 */
import { computed, ref } from "vue"
import { useOjAccounts, usePluginAuthorizations } from "@/features/oj"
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
  // 插件授权也是「已绑定」的一种（08 §2.6-5）：只查 platform_accounts 会把纯插件用户误判为未绑定。
  const plugin = usePluginAuthorizations()
  const oj = useOjAccounts(plugin.items)

  const dismissed = ref(readDismissed())
  // OJ 绑定态探测完成前不闪现引导条
  const checked = ref(false)

  const visible = computed(
    () =>
      !dismissed.value &&
      !auth.isTeacher &&
      checked.value &&
      !oj.errorText.value &&
      !plugin.errorText.value &&
      oj.boundCount.value === 0,
  )

  const load = async (): Promise<void> => {
    if (dismissed.value || auth.isTeacher) {
      checked.value = true
      return
    }
    await Promise.all([oj.load(), plugin.load()])
    checked.value = true
  }

  const dismiss = (): void => {
    dismissed.value = true
    writeDismissed()
  }

  return { visible, loading: oj.loading, load, dismiss }
}
