import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import {
  applyTheme,
  readStoredThemeChoice,
  resolveTheme,
  systemPrefersDark,
  watchSystemTheme,
  writeStoredThemeChoice,
  THEME_CHOICES,
  type ThemeChoice,
} from "@/shared/utils/theme"

/** 主题（F04）：四档选择 + 三主题应用；系统档跟随系统深浅变化。 */
export function useAppTheme() {
  const choice = ref<ThemeChoice>(
    readStoredThemeChoice(typeof localStorage === "undefined" ? null : localStorage),
  )

  const themeLabel = computed(
    () => THEME_CHOICES.find((item) => item.key === choice.value)?.label ?? "系统",
  )

  const syncTheme = (): void => {
    const resolved = resolveTheme(choice.value, systemPrefersDark())
    applyTheme(resolved)
  }

  const cycleTheme = (): void => {
    const index = THEME_CHOICES.findIndex((item) => item.key === choice.value)
    const next = THEME_CHOICES[(index + 1) % THEME_CHOICES.length]
    if (!next) return
    choice.value = next.key
    writeStoredThemeChoice(next.key)
    syncTheme()
  }

  let unwatchSystem: (() => void) | null = null
  onMounted(() => {
    syncTheme()
    unwatchSystem = watchSystemTheme(() => {
      if (choice.value === "system") syncTheme()
    })
  })
  onBeforeUnmount(() => {
    unwatchSystem?.()
    unwatchSystem = null
  })
  watch(choice, syncTheme)

  return { themeLabel, cycleTheme }
}
