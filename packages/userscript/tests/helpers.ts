import { webcrypto } from "node:crypto"
import { OjPageError } from "../src/ojpages"

/**
 * happy-dom 的 window.crypto 可能没有 SubtleCrypto；digest 计算需要它。
 * 只在测试环境补 Node 的 WebCrypto，不触碰产品代码。
 */
export const ensureTestCrypto = (): void => {
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true })
  }
}

export const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

export const ojErrorCode = (fn: () => unknown): string | undefined => {
  try {
    fn()
  } catch (error) {
    return error instanceof OjPageError ? error.code : "NOT_OJ_ERROR"
  }
  return undefined
}
