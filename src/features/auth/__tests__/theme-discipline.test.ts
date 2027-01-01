/**
 * 主题与样式纪律守卫（glob 版，不再维护文件清单）。
 *
 * 扫描范围：src/features 与 src/shared/ui 下的所有 .vue（递归 glob，不再维护文件清单）。
 * 规则：
 * - <style> 里不得写死 hex / rgb / oklch 颜色字面量，否则三主题（light/dark/jufe）会破版；
 * - 颜色声明（color / background / border-color / box-shadow）必须引用主题变量 var(--…)，
 *   transparent / inherit / currentColor / none 豁免（透明与继承不是写死颜色）；
 * - 不 import 第三方 UI 组件库；通用按钮（class 含 btn 或 type=submit）必须用 AppButton，
 *   分段 tab / chip 移除钮这类专用小钮不强制；
 * - 源码与生产依赖不再引用 Font Awesome（图标统一 @lucide/vue）。
 */
import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, "../../../..")
const SCAN_DIRS = ["src/features", "src/shared/ui"].map((dir) => resolve(root, dir))
const SRC_DIR = resolve(root, "src")

const listVueFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listVueFiles(path)
    return entry.name.endsWith(".vue") ? [path] : []
  })

/** 扫生产源码（跳过 __tests__ 与测试文件），用于依赖/图标库回归守卫。 */
const listSourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : listSourceFiles(path)
    if (!/\.(ts|vue|css)$/.test(entry.name)) return []
    if (entry.name.endsWith(".test.ts") || entry.name.endsWith(".spec.ts")) return []
    return [path]
  })

const toPosix = (path: string): string => relative(root, path).split("\\").join("/")

/** 只看 <style> 段；保持行号不参与断言（报错给文件级信息即可）。 */
const styleBlockOf = (source: string): string => {
  const start = source.indexOf("<style")
  if (start < 0) return ""
  const end = source.indexOf("</style>", start)
  return end < 0 ? source.slice(start) : source.slice(start, end)
}

const FILES = SCAN_DIRS.flatMap((dir) => listVueFiles(dir)).sort()
const MSG_HEX = " 不应使用 hex 颜色"
const MSG_RGB = " 不应使用 rgb()/rgba()"
const MSG_OKLCH = " 不应使用 oklch()"
const MSG_THEME_VAR = " 的颜色值应引用主题变量："
const MSG_UI_LIB = " 不应 import UI 组件库"
const MSG_APP_BUTTON = " 的通用按钮应使用 AppButton"

describe("主题与样式纪律（features + shared/ui glob）", () => {
  it("扫描范围有效：glob 到 features + shared/ui 的组件，且绝大多数有样式块", () => {
    expect(FILES.length).toBeGreaterThan(80)
    const withStyle = FILES.filter((path) => styleBlockOf(readFileSync(path, "utf8")).length > 0)
    expect(withStyle.length).toBeGreaterThan(50)
  })

  it("不写死颜色值（hex / rgb / oklch）", () => {
    for (const path of FILES) {
      const style = styleBlockOf(readFileSync(path, "utf8"))
      const file = toPosix(path)
      expect(style, file + MSG_HEX).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(style, file + MSG_RGB).not.toMatch(/\brgba?\(/)
      expect(style, file + MSG_OKLCH).not.toMatch(/\boklch\(/)
    }
  })

  it("颜色值必须引用主题变量（transparent / inherit / currentColor / none 豁免）", () => {
    const colorDecl = /(^|[^-])(color|background|border-color|box-shadow)\s*:\s*([^;}]+)/g
    const EXEMPT = /^(transparent|inherit|currentColor|none|unset|initial)\b/i
    for (const path of FILES) {
      const style = styleBlockOf(readFileSync(path, "utf8"))
      const file = toPosix(path)
      for (const match of style.matchAll(colorDecl)) {
        const value = (match[3] ?? "").trim()
        const ok = value.includes("var(--") || EXEMPT.test(value)
        // 只写布局的声明不会命中 colorDecl；命中即必须走变量或豁免值。
        const themeReason = file + MSG_THEME_VAR + value
        expect(ok, themeReason).toBe(true)
      }
    }
  })

  it("不引入第三方 UI 组件库；通用按钮必须用 AppButton", () => {
    const UI_LIB = /from ["'](element-plus|ant-design-vue|naive-ui|vuetify|@headlessui)/
    // 通用按钮 = class 含 btn 或 type=submit；分段 tab / chip 移除钮这类专用小钮不算。
    const GENERIC_BUTTON =
      /<button\b[^>]*(?:\bclass\s*=\s*["'][^"']*\bbtn\b|\btype\s*=\s*["']submit["'])/i
    for (const path of FILES) {
      const source = readFileSync(path, "utf8")
      const file = toPosix(path)
      expect(source, file + MSG_UI_LIB).not.toMatch(UI_LIB)
      if (GENERIC_BUTTON.test(source)) {
        expect(source, file + MSG_APP_BUTTON).toContain("AppButton")
      }
    }
  })

  it("源码与生产依赖不再引用 Font Awesome（图标统一 @lucide/vue）", () => {
    const legacyScope = "@fort" + "awesome"
    const offenders = listSourceFiles(SRC_DIR)
      .filter((path) => readFileSync(path, "utf8").includes(legacyScope))
      .map(toPosix)
    expect(offenders).toEqual([])
    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
      dependencies: Record<string, string>
    }
    expect(Object.keys(pkg.dependencies).some((name) => name.startsWith(legacyScope + "/"))).toBe(
      false,
    )
  })
})
