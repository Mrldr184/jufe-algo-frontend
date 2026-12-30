import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

const root = process.cwd()
const themeCss = readFileSync(resolve(root, "src/assets/css/theme.css"), "utf8")
const dsCss = readFileSync(resolve(root, "src/assets/css/design-system.css"), "utf8")
const mainTs = readFileSync(resolve(root, "src/main.ts"), "utf8")

const blockOf = (start: string, end: string): string => {
  const from = themeCss.indexOf(start)
  const to = themeCss.indexOf(end, from + start.length)
  expect(from, "缺少主题入口：" + start).toBeGreaterThanOrEqual(0)
  expect(to, "主题块未闭合：" + start).toBeGreaterThan(from)
  return themeCss.slice(from + start.length, to)
}

const THEME_BLOCKS: Record<string, string> = {
  light: blockOf(':root,\nhtml[data-theme="light"] {', '}\n\nhtml[data-theme="dark"]'),
  dark: blockOf('html[data-theme="dark"] {', '}\n\nhtml[data-theme="jufe"]'),
  jufe: blockOf('html[data-theme="jufe"] {', "}\n\n/* ===== 老变量兼容层"),
}

const MEDALS: Record<string, string[]> = {
  light: ["#9a6b00", "#5f6b7a", "#8a5a2b"],
  dark: ["#f2c14e", "#b8c0cc", "#d08c54"],
  jufe: ["#8f6200", "#5e646e", "#8a5328"],
}

describe("美化基础层：主题 token 与字体", () => {
  it("三主题都声明奖牌 / 强调边 / 条形 token，取值符合规范", () => {
    for (const [theme, block] of Object.entries(THEME_BLOCKS)) {
      ;(MEDALS[theme] as string[]).forEach((value, index) => {
        expect(block, `${theme} --medal-${index + 1}`).toContain(`--medal-${index + 1}: ${value};`)
      })
      expect(block).toContain("--accent-line: color-mix(in srgb, var(--accent) 40%, var(--line));")
      expect(block).toContain("--bar-track: var(--card-3);")
      expect(block).toContain("--bar-fill: var(--ink-3);")
    }
    expect(THEME_BLOCKS.dark).toContain("--card-3: oklch(34% 0 0);")
  })

  it("字体栈以自托管 Inter Variable 开头，并按序点名中文系统字体", () => {
    const fontValue = /--font:\s*([^;]+);/.exec(THEME_BLOCKS.light as string)?.[1] ?? ""
    const ordered = [
      '"Inter Variable"',
      '"PingFang SC"',
      '"HarmonyOS Sans SC"',
      '"Microsoft YaHei UI"',
      '"Noto Sans SC"',
    ]
    let cursor = -1
    for (const name of ordered) {
      const index = fontValue.indexOf(name)
      expect(index, name + " 缺失或顺序错误").toBeGreaterThan(cursor)
      cursor = index
    }
    expect(mainTs).toContain('import "@fontsource-variable/inter/wght.css"')
  })

  it("light 的移动端留白覆盖也命中 light 主题，不被 :root 主题块特异性反超", () => {
    const media =
      /@media \(max-width: 640px\) \{[\s\S]{0,500}--pad-page:\s*16px;[\s\S]{0,100}--pad-card-x:\s*12px;/.exec(
        dsCss,
      )?.[0]
    expect(media).toBeTruthy()
    for (const theme of ["light", "dark", "jufe"]) {
      expect(media).toContain(`html[data-theme="${theme}"]`)
    }
  })

  it("共享 .me-tag 为规范胶囊：accent-soft 底、accent 字、accent-line 边、20px 高", () => {
    const rule = /(?:^|\n)\.me-tag \{([^}]*)\}/.exec(dsCss)?.[1] ?? ""
    expect(rule).toContain("height: 20px;")
    expect(rule).toContain("padding: 0 8px;")
    expect(rule).toContain("border: 1px solid var(--accent-line);")
    expect(rule).toContain("border-radius: var(--r-pill);")
    expect(rule).toContain("background: var(--accent-soft);")
    expect(rule).toContain("color: var(--accent);")
    expect(rule).toContain("font-weight: var(--fw-medium);")
  })

  it("源码不再引用 Font Awesome，依赖精确锁定 Lucide 与 Inter", () => {
    const legacyScope = "@fort" + "awesome"
    const offenders: string[] = []
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) {
          if (entry.name !== "__tests__") walk(full)
          continue
        }
        if (entry.name.endsWith(".test.ts")) continue
        if (
          /\.(ts|vue|css)$/.test(entry.name) &&
          readFileSync(full, "utf8").includes(legacyScope)
        ) {
          offenders.push(full)
        }
      }
    }
    walk(resolve(root, "src"))
    expect(offenders).toEqual([])
    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
      dependencies: Record<string, string>
    }
    expect(pkg.dependencies["@lucide/vue"]).toBe("1.96.0")
    expect(pkg.dependencies["@fontsource-variable/inter"]).toBe("6.0.1")
    expect(Object.keys(pkg.dependencies).some((name) => name.startsWith(legacyScope + "/"))).toBe(
      false,
    )
  })
})
