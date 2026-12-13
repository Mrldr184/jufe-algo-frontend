/**
 * 枫零基金台账数据源：页面五态（加载 / 错误 / 空 / 正常 / 无权限）的单一入口。
 *
 * 本期数据是 data.ts 的示例种子；接入后端契约后只改 loadLedger
 * （改调 features/foundation/api.ts 的请求，并把 403 与错误转成中文），
 * 页面取用的 sponsors / expenses / loading / errorText 接口不变。
 * 台账只读，本期没有写操作。
 */
import { computed, ref } from "vue"
import { DEMO_EXPENSES, DEMO_SPONSORS } from "./data"
import type { ExpenseEntry, SponsorEntry } from "./types"
import { summarizeLedger, type LedgerSummary } from "./tier"

export interface FoundationLedger {
  sponsors: SponsorEntry[]
  expenses: ExpenseEntry[]
}

/** 读取台账：本期返回内存种子；接入后端契约后换成请求。 */
const loadLedger = async (): Promise<FoundationLedger> => ({
  sponsors: DEMO_SPONSORS,
  expenses: DEMO_EXPENSES,
})

export const useFoundationLedger = () => {
  const sponsors = ref<SponsorEntry[]>([])
  const expenses = ref<ExpenseEntry[]>([])
  const loading = ref(false)
  const errorText = ref("")

  /** 收支汇总：收入只算已确认赞助，余额可为负。 */
  const summary = computed<LedgerSummary>(() => summarizeLedger(sponsors.value, expenses.value))

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    try {
      const ledger = await loadLedger()
      sponsors.value = ledger.sponsors
      expenses.value = ledger.expenses
    } catch (error) {
      // 示例种子不抛错：接入后端契约后 4xx/5xx（以及 403）才能走到这里
      errorText.value = error instanceof Error && error.message ? error.message : "台账读取失败"
    } finally {
      loading.value = false
    }
  }

  return { sponsors, expenses, summary, loading, errorText, load }
}
