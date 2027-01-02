/**
 * 洛谷语言 ID → 官方展示名（唯一维护点）。
 *
 * 职责：把洛谷页面提交记录里的数字语言 ID 映射为官方展示名。
 * 不负责：判题结果、其他平台语言、同步流程（见 ojpages/ 与 sync.ts）。
 * 依赖：无。
 * 约束：来源为洛谷 /_lfe/config 的 CodeLanguage；名称保留官方版本差异（如 C++14 (GCC 9)）；
 *       停用语言仍可能出现在历史提交里，不按可用状态过滤；未知 ID 回落 fallback 不阻断同步；
 *       增删语言只改本文件，然后重建发布产物。
 */
export const LUOGU_LANGUAGE_NAMES: Readonly<Record<number, string>> = {
  0: "Invalid",
  1: "Pascal",
  2: "C",
  3: "C++98",
  4: "C++11",
  5: "提交答案",
  6: "Python 2",
  7: "Python 3",
  8: "Java 8",
  9: "Node.js LTS",
  10: "Shell",
  11: "C++14",
  12: "C++17",
  13: "Ruby",
  14: "Go",
  15: "Rust",
  16: "PHP",
  17: "C# Mono",
  18: "Visual Basic Mono",
  19: "Haskell",
  20: "Kotlin/Native",
  21: "Kotlin/JVM",
  22: "Scala",
  23: "Perl",
  24: "PyPy 2",
  25: "PyPy 3",
  26: "文言",
  27: "C++20",
  28: "C++14 (GCC 9)",
  29: "F#.NET",
  30: "OCaml",
  31: "Julia",
  32: "Lua",
  33: "Java 21",
  34: "C++23",
}

/** 未知/未来新增语言的兜底展示名。 */
export const LUOGU_LANGUAGE_FALLBACK = "Others"

/** 查洛谷语言展示名；未知 ID 返回 fallback，不抛错。 */
export function luoguLanguageName(language: number): string {
  return LUOGU_LANGUAGE_NAMES[language] ?? LUOGU_LANGUAGE_FALLBACK
}
