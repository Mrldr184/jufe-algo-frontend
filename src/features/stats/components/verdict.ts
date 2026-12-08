/**
 * 提交判定（verdict）展示归一（PR2 首页「最近提交」，PR6 可复用）。
 *
 * 后端自 1A 起已把六平台状态归一为 AC/WA/TLE/MLE/RE/CE/OLE/PE/UNKNOWN
 * （backend app/core_data/internal/biz/service/spider_normalize.go），
 * 但历史数据或外部 mock 仍可能是平台原文（Wrong Answer / Time Limit Exceeded / 编译错误…）。
 * 这里统一收敛成 2~3 个字母的短判定；完整原文只放进 title 供悬停查看，不撑宽徽章。
 */

import { isAcceptedStatus } from "@/shared/utils/verdict"

export type VerdictTone = "ac" | "wa"

export interface VerdictDisplay {
  /** 徽章短文案：AC / WA / TLE / MLE / RE / CE / OLE / PE / — */
  label: string
  /** 徽章样式：AC -> ac，其余 -> wa */
  tone: VerdictTone
  /** 完整判定原文（放进 badge 的 title） */
  full: string
}

const AC_EXTRA = ["100", "100/100", "100 PTS", "100 分", "100分"]

const WA_KEYWORDS = ["WRONG", "答案错误", "部分正确", "PARTIAL"]
const TLE_KEYWORDS = ["TIME LIMIT", "TIME_LIMIT", "时间限制", "超时"]
const MLE_KEYWORDS = ["MEMORY LIMIT", "MEMORY_LIMIT", "内存超限", "超内存", "内存限制"]
const RE_KEYWORDS = ["RUNTIME", "运行错误", "运行时错误"]
const CE_KEYWORDS = ["COMPIL", "编译错误"]
const OLE_KEYWORDS = ["OUTPUT LIMIT", "OUTPUT_LIMIT", "输出超限"]
const PE_KEYWORDS = ["PRESENTATION", "格式错误"]

const includesAny = (value: string, keywords: string[]): boolean =>
  keywords.some((keyword) => value.includes(keyword))

/** 提交状态 -> 短判定 + 徽章色调 + 完整原文（未知统一显示「—」） */
export const normalizeVerdict = (status: unknown): VerdictDisplay => {
  const full = String(status ?? "").trim()
  const upper = full.toUpperCase()
  if (!upper) return { label: "—", tone: "wa", full: "" }

  const accepted =
    isAcceptedStatus(full) ||
    AC_EXTRA.includes(upper) ||
    full.includes("✓") ||
    upper.startsWith("ACCEPTED")
  if (accepted) return { label: "AC", tone: "ac", full }

  if (upper === "WA" || includesAny(upper, WA_KEYWORDS)) return { label: "WA", tone: "wa", full }
  if (upper === "TLE" || includesAny(upper, TLE_KEYWORDS)) return { label: "TLE", tone: "wa", full }
  if (upper === "MLE" || includesAny(upper, MLE_KEYWORDS)) return { label: "MLE", tone: "wa", full }
  if (upper === "RE" || includesAny(upper, RE_KEYWORDS)) return { label: "RE", tone: "wa", full }
  if (upper === "CE" || includesAny(upper, CE_KEYWORDS)) return { label: "CE", tone: "wa", full }
  if (upper === "OLE" || includesAny(upper, OLE_KEYWORDS)) return { label: "OLE", tone: "wa", full }
  if (upper === "PE" || includesAny(upper, PE_KEYWORDS)) return { label: "PE", tone: "wa", full }
  return { label: "—", tone: "wa", full }
}
