/**
 * 学生可见文案门禁：实现说明不得回流到学生能看到的地方。
 *
 * 扫描范围（只扫学生能看到的字，不扫可执行代码）：
 * - src/pages / src/features / src/shared 下所有 .vue 的 <template> 段：去掉 HTML 注释、
 *   {{ 插值 }} 与 class / style / scope / data-* / :bind / @event / v-* 表达式后，
 *   剩下的元素文本与 title / aria-label / placeholder 等静态属性都算页面文案；
 * - 同目录 .vue 的 <script> 段与 .ts 里的**中文默认文案**（字符串字面量含 CJK 才算，
 *   API 路径/枚举等纯 ASCII 字符串不算），用来覆盖 props 默认值、空态/错误提示等默认文案；
 * - src/app/router/index.ts 的字符串字面量：meta.title 会进页头与面包屑，同样不许带实现说明。
 *
 * 命中即失败，报 文件:行号 + 命中词 + 原行。
 * 白名单按「文件 + 精确行文本 + 词」登记，只用于存量文案：
 * 行文本一改就必须重新判断；存量清理后条目会因「未命中」报错，提醒删除，避免白名单长期漂移。
 */
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import { beforeAll, describe, expect, it } from "vitest"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "../../..")
const SOURCE_ROOTS = ["src/pages", "src/features", "src/shared"].map((path) =>
  resolve(repoRoot, path),
)
const routerFile = resolve(repoRoot, "src/app/router/index.ts")

/** 文件读取缓存：多个断言扫描同一批源码，只在 beforeAll 读一次盘。 */
const sourceCache = new Map<string, string>()
const readSource = (path: string): string => {
  const cached = sourceCache.get(path)
  if (cached !== undefined) return cached
  const text = readFileSync(path, "utf8")
  sourceCache.set(path, text)
  return text
}

interface Ban {
  word: string
  pattern: RegExp
}

/** 禁用词：学生可见文案里出现即说明学生在读实现细节或口径黑话。 */
const BANNED: Ban[] = [
  { word: "OJD", pattern: /(?<![A-Za-z_-])OJD(?![A-Za-z_-])/i },
  { word: "OJI", pattern: /(?<![A-Za-z_-])OJI(?![A-Za-z_-])/i },
  { word: "scope", pattern: /(?<![A-Za-z0-9_-])scope(?![A-Za-z0-9_-])/i },
  { word: "游标", pattern: /游标/ },
  { word: "二次口径", pattern: /二次口径/ },
  { word: "异步投递队列", pattern: /异步投递队列/ },
  { word: "协议版本", pattern: /协议版本/ },
  { word: "幂等", pattern: /幂等/ },
  { word: "战报", pattern: /战报/ },
  { word: "时间窗", pattern: /时间窗/ },
  { word: "PKCE", pattern: /(?<![A-Za-z_-])PKCE(?![A-Za-z_-])/i },
  { word: "claim", pattern: /(?<![A-Za-z_-])claim(?![A-Za-z_-])/i },
  { word: "GM 存储", pattern: /GM\s+存储/i },
  { word: "X-CSRF-Token", pattern: /X-CSRF-Token/i },
  { word: "/api/", pattern: /\/api\//i },
  { word: "API 基址", pattern: /API\s*基址/i },
  { word: "fail-closed", pattern: /fail-closed/i },
  { word: "会话令牌", pattern: /会话令牌/ },
  { word: "版本号", pattern: /(?<![\w.-])0\.(?:1\.5|2\.0|3\.0)(?![\w.-])/ },
  { word: "文档编号", pattern: /§/ },
  { word: "洛谷域名", pattern: /luogu\.com\.cn/i },
  { word: "QOJ 域名", pattern: /qoj\.ac/i },
  { word: "IP 地址", pattern: /(?<![\d.])47\.98(?![\d.])/ },
]

/** 数字码只认独立出现：2026-12-10、1.409、426px、4096 都不算。 */
const NUMERIC_BAN = /(?<![\w.-])(?:401|409|422|426|429)(?![\w.-])/g

interface Hit {
  file: string
  line: number
  text: string
  word: string
}

/** 白名单条目：按「文件 + 精确行文本 + 词」登记，只登记确实必须保留的文案。 */
interface AllowEntry {
  file: string
  lineText: string
  words: string[]
  reason: string
}

/** 新增条目必须写明为什么学生需要看到它。 */
const ALLOWLIST: AllowEntry[] = [
  {
    file: "src/features/task/components/TaskPasteResolver.vue",
    lineText:
      'placeholder="https://codeforces.com/problemset/problem/1900/A&#10;https://www.luogu.com.cn/problem/P1001"',
    words: ["洛谷域名"],
    reason: "粘贴框占位符：示例可粘贴的题目链接格式，是输入提示而不是实现说明",
  },
]

const toPosix = (path: string): string => relative(repoRoot, path).split("\\").join("/")

const blankKeepingNewlines = (text: string): string => text.replace(/[^\n]/g, " ")

/** 找 SFC 顶层 <template> 块（按嵌套深度配对），块外全部抹成空白，保持行号不变。 */
const maskNonTemplate = (source: string): string => {
  let depth = 0
  let start = -1
  let end = -1
  for (const tag of source.matchAll(/<\/?template\b[^>]*>/gi)) {
    if (tag[0].startsWith("</")) {
      depth -= 1
      if (depth === 0) {
        end = (tag.index ?? 0) + tag[0].length
        break
      }
    } else {
      if (depth === 0) start = tag.index ?? -1
      depth += 1
    }
  }
  if (start < 0 || end < 0) return blankKeepingNewlines(source)
  return (
    blankKeepingNewlines(source.slice(0, start)) +
    source.slice(start, end) +
    blankKeepingNewlines(source.slice(end))
  )
}

/**
 * 非文案属性：class / style / scope（th scope="col" 这类结构属性）与 data-* / 绑定 / 事件 / 插槽。
 * title / aria-label / placeholder 等保留，因为它们是学生能看到的文案。
 */
const NOISE_ATTRIBUTE =
  /(\s)(?:class|style|scope|data-[\w-]+|:[\w.-]+|@[\w.:-]+|v-[\w.:-]+|#[\w.-]+)=("[^"]*"|'[^']*')/g

/** 页面文案 = 模板去掉注释、插值、绑定表达式与非文案属性后的剩余文本。 */
const visibleTemplateText = (source: string): string =>
  maskNonTemplate(source)
    .replace(/<!--[\s\S]*?-->/g, blankKeepingNewlines)
    .replace(/\{\{[\s\S]*?\}\}/g, blankKeepingNewlines)
    .replace(NOISE_ATTRIBUTE, (match) => blankKeepingNewlines(match))

const CJK = /[\u3400-\u9fff]/

const isTestPath = (path: string): boolean =>
  path.includes("/__tests__/") || path.endsWith(".test.ts") || path.endsWith(".spec.ts")

const listFiles = (dir: string, extension: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listFiles(path, extension)
    return entry.name.endsWith(extension) ? [path] : []
  })

/** 命中判定看遮蔽后的模板；报告与白名单用原文件行，便于人读。 */
const scanText = (file: string, text: string, originalLines: string[]): Hit[] => {
  const hits: Hit[] = []
  text.split("\n").forEach((line, index) => {
    const snippet = (originalLines[index] ?? line).trim()
    if (snippet === "") return
    for (const code of line.match(NUMERIC_BAN) ?? []) {
      hits.push({ file, line: index + 1, text: snippet, word: code })
    }
    for (const ban of BANNED) {
      if (ban.pattern.test(line)) {
        hits.push({ file, line: index + 1, text: snippet, word: ban.word })
      }
    }
  })
  return hits
}

/** 遍历含 CJK 的字符串字面量（相对行号）；API 路径、枚举、错误码等 ASCII 字符串跳过。 */
const walkCjkStringLiterals = (
  source: string,
  onLiteral: (text: string, line: number) => void,
): void => {
  const sourceFile = ts.createSourceFile("default-copy.ts", source, ts.ScriptTarget.Latest, true)
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node) && CJK.test(node.text)) {
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
      onLiteral(node.text, line)
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
}

/** 扫「中文默认文案」：props 默认值、空态/错误提示等；ASCII 代码字符串不算。 */
const scanDefaultCopyStrings = (
  file: string,
  source: string,
  originalLines: string[],
  lineOffset = 0,
): Hit[] => {
  const hits: Hit[] = []
  walkCjkStringLiterals(source, (text, relativeLine) => {
    const line = relativeLine + lineOffset
    const snippet = (originalLines[line] ?? "").trim()
    for (const code of text.match(NUMERIC_BAN) ?? []) {
      hits.push({ file, line: line + 1, text: snippet, word: code })
    }
    for (const ban of BANNED) {
      if (ban.pattern.test(text)) {
        hits.push({ file, line: line + 1, text: snippet, word: ban.word })
      }
    }
  })
  return hits
}

const SCRIPT_BLOCK = /<script\b[^>]*>([\s\S]*?)<\/script>/gi

/** .vue 的 <script> 段：只扫中文默认文案（props 默认值、空态/错误提示等）。 */
const scanVueScriptStrings = (file: string, source: string): Hit[] => {
  const originalLines = source.split("\n")
  const hits: Hit[] = []
  for (const match of source.matchAll(SCRIPT_BLOCK)) {
    const content = match[1] ?? ""
    const tagStart = match.index ?? 0
    const contentStart = tagStart + match[0].indexOf(">") + 1
    const lineOffset = (source.slice(0, contentStart).match(/\n/g) ?? []).length
    hits.push(...scanDefaultCopyStrings(file, content, originalLines, lineOffset))
  }
  return hits
}

const allVueFiles = (): string[] => SOURCE_ROOTS.flatMap((root) => listFiles(root, ".vue")).sort()
const allNonTestTsFiles = (): string[] =>
  SOURCE_ROOTS.flatMap((root) => listFiles(root, ".ts"))
    .sort()
    .filter((path) => !isTestPath(toPosix(path)))

const scanTemplates = (): Hit[] =>
  SOURCE_ROOTS.flatMap((root) =>
    listFiles(root, ".vue")
      .sort()
      .flatMap((path) => {
        const source = readSource(path)
        return scanText(toPosix(path), visibleTemplateText(source), source.split("\n"))
      }),
  )

const scanDefaultCopy = (): Hit[] => {
  const vueHit = SOURCE_ROOTS.flatMap((root) =>
    listFiles(root, ".vue")
      .sort()
      .filter((path) => !isTestPath(toPosix(path)))
      .flatMap((path) => scanVueScriptStrings(toPosix(path), readSource(path))),
  )
  const tsHit = SOURCE_ROOTS.flatMap((root) =>
    listFiles(root, ".ts")
      .sort()
      .filter((path) => !isTestPath(toPosix(path)))
      .flatMap((path) => {
        const source = readSource(path)
        return scanDefaultCopyStrings(toPosix(path), source, source.split("\n"))
      }),
  )
  return [...vueHit, ...tsHit]
}

/** 默认文案字面量总数：断言扫描确实覆盖到 features/shared 的默认文案，而不是空跑。 */
const countDefaultCopyLiterals = (): number => {
  let count = 0
  const countSource = (source: string): void => {
    walkCjkStringLiterals(source, () => {
      count += 1
    })
  }
  for (const root of SOURCE_ROOTS) {
    for (const path of listFiles(root, ".vue")) {
      if (isTestPath(toPosix(path))) continue
      for (const match of readSource(path).matchAll(SCRIPT_BLOCK)) {
        countSource(match[1] ?? "")
      }
    }
    for (const path of listFiles(root, ".ts")) {
      if (isTestPath(toPosix(path))) continue
      countSource(readSource(path))
    }
  }
  return count
}

const scanRouterStrings = (): { hits: Hit[]; literalCount: number } => {
  const source = readSource(routerFile)
  const sourceLines = source.split("\n")
  const sourceFile = ts.createSourceFile(routerFile, source, ts.ScriptTarget.Latest, true)
  const file = toPosix(routerFile)
  const hits: Hit[] = []
  let literalCount = 0
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node)) {
      literalCount += 1
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
      const snippet = (sourceLines[line] ?? "").trim()
      for (const code of node.text.match(NUMERIC_BAN) ?? []) {
        hits.push({ file, line: line + 1, text: snippet, word: code })
      }
      for (const ban of BANNED) {
        if (ban.pattern.test(node.text)) {
          hits.push({ file, line: line + 1, text: snippet, word: ban.word })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return { hits, literalCount }
}

interface CheckResult {
  violations: Hit[]
  stale: AllowEntry[]
}

const check = (hits: Hit[]): CheckResult => {
  const used = new Set<AllowEntry>()
  const violations = hits.filter((hit) => {
    const entry = ALLOWLIST.find(
      (item) =>
        item.file === hit.file && item.lineText === hit.text && item.words.includes(hit.word),
    )
    if (!entry) return true
    used.add(entry)
    return false
  })
  return { violations, stale: ALLOWLIST.filter((entry) => !used.has(entry)) }
}

const formatResult = ({ violations, stale }: CheckResult): string => {
  if (violations.length === 0 && stale.length === 0) return ""
  const lines: string[] = []
  if (violations.length > 0) {
    lines.push("学生可见文案出现实现说明/口径黑话禁用词（学生不需要知道实现方式）：")
    for (const hit of violations) {
      lines.push(`  ${hit.file}:${hit.line}  [${hit.word}]  ${hit.text}`)
    }
    lines.push("修复：改成学生能看懂的文案；确有必要保留，才登记 ALLOWLIST 并写清理由。")
  }
  if (stale.length > 0) {
    if (lines.length > 0) lines.push("")
    lines.push("白名单条目未命中（对应文案已改或已清）：请删除这些条目，避免门禁被长期放宽。")
    for (const entry of stale) {
      lines.push(`  ${entry.file}  [${entry.words.join(", ")}]  ${entry.reason}`)
    }
  }
  return lines.join("\n")
}

interface ScanSummary {
  vueFiles: string[]
  emptyTemplates: string[]
  defaultCopyFiles: string[]
  defaultCopyLiterals: number
  templateHits: Hit[]
  defaultCopyHits: Hit[]
  router: { hits: Hit[]; literalCount: number }
}

let summary: ScanSummary

describe("学生可见文案门禁（实现说明不得回流）", () => {
  beforeAll(() => {
    const vueFiles = allVueFiles()
    const emptyTemplates = vueFiles
      .filter((path) => visibleTemplateText(readSource(path)).trim().length === 0)
      .map(toPosix)
    summary = {
      vueFiles,
      emptyTemplates,
      defaultCopyFiles: allNonTestTsFiles(),
      defaultCopyLiterals: countDefaultCopyLiterals(),
      templateHits: scanTemplates(),
      defaultCopyHits: scanDefaultCopy(),
      router: scanRouterStrings(),
    }
  })

  it("扫描范围有效：模板与默认文案非空，路由字面量可提取", () => {
    expect(summary.vueFiles.length).toBeGreaterThan(100)
    expect(summary.emptyTemplates).toEqual([])
    expect(summary.defaultCopyFiles.length).toBeGreaterThan(20)
    expect(summary.defaultCopyLiterals).toBeGreaterThan(50)
    expect(summary.router.literalCount).toBeGreaterThan(50)
  })

  it("禁用词判定自检：可见 scope 命中，结构属性 scope=col 不误报", () => {
    const tableHeader = '<th scope="col">时间</th>'
    expect(scanText("self-check.vue", visibleTemplateText(tableHeader), [tableHeader])).toEqual([])
    const visibleScope = "排行榜 scope 说明"
    expect(
      scanText("self-check.vue", visibleScope, [visibleScope]).map((hit) => hit.word),
    ).toContain("scope")
    const sample = "刷题战报"
    const forbiddenWord = "战报"
    expect(scanText("self-check.vue", sample, [sample]).map((hit) => hit.word)).toContain(
      forbiddenWord,
    )
  })

  it("模板与默认文案不含实现说明禁用词", () => {
    const hits = [...summary.templateHits, ...summary.defaultCopyHits, ...summary.router.hits]
    expect(formatResult(check(hits))).toBe("")
  })
})
