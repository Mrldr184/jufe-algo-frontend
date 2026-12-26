/**
 * 插件同步 start 上报当前 OJ 账号（PROFILE 契约）：protocol body 透传 + runSync 透传。
 */
import { describe, expect, it } from "vitest"
import { webcrypto } from "node:crypto"
import {
  PluginApiError,
  createPluginClient,
  type PluginClient,
  type PluginCreateSyncSessionInput,
  type PluginSyncRecord,
} from "../../../packages/userscript/src/protocol"
import { runSync, type PluginPageSource } from "../../../packages/userscript/src/sync"

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true })
}

const sessionBody = () => ({
  session_id: "session-1",
  session_token: "session-token-1",
  expected_page: 1,
  page_delay_seconds: 0,
  expires_at: "2099-01-01T00:00:00Z",
  limits: { max_pages: 500, max_records: 10000, per_page: 20 },
  status: "ACTIVE",
})

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

const createInput = (
  extra: Partial<PluginCreateSyncSessionInput> = {},
): PluginCreateSyncSessionInput => ({
  token: "device-token",
  platform: "LUOGU",
  requestId: "request-12345678",
  perPage: 20,
  remoteCount: 0,
  ...extra,
})

describe("protocol：createSyncSession 的 account", () => {
  it("提供 account 时仅发送段首空白后的值；缺省/空串不发送该字段", async () => {
    const bodies: Record<string, unknown>[] = []
    const client = createPluginClient({
      baseUrl: "https://userscript.test",
      clientVersion: "0.4.5-test",
      fetchImpl: async (_url, init) => {
        bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>)
        return jsonResponse(201, sessionBody())
      },
    })
    await client.createSyncSession(createInput({ account: " 123456 " }))
    expect(bodies[0]!.account).toBe("123456")

    await client.createSyncSession(createInput())
    expect("account" in bodies[1]!).toBe(false)

    await client.createSyncSession(createInput({ account: "   " }))
    expect("account" in bodies[2]!).toBe(false)
  })

  it("account 超过 64 个字符时在本地拒绝，不发请求", async () => {
    let calls = 0
    const client = createPluginClient({
      baseUrl: "https://userscript.test",
      clientVersion: "0.4.5-test",
      fetchImpl: async () => {
        calls += 1
        return jsonResponse(201, sessionBody())
      },
    })
    const error = await client
      .createSyncSession(createInput({ account: "a".repeat(65) }))
      .catch((value: unknown) => value)
    expect(error).toBeInstanceOf(PluginApiError)
    expect((error as PluginApiError).kind).toBe("invalid-input")
    expect(calls).toBe(0)
  })
})

describe("runSync：新会话 start 透传发现账号", () => {
  it("runSync 把 account 传给 createSyncSession", async () => {
    const createInputs: PluginCreateSyncSessionInput[] = []
    const client: PluginClient = {
      baseUrl: "https://userscript.test",
      protocolVersion: 1,
      claim: async () => {
        throw new Error("unused")
      },
      exchangeToken: async () => {
        throw new Error("unused")
      },
      createSyncSession: async (input) => {
        createInputs.push(input)
        return {
          session: {
            ...sessionBody(),
            platform: "LUOGU",
            pages_received: 0,
            records_received: 0,
            completed: false,
            last_error: null,
          },
          replayed: false,
        }
      },
      submitPage: async () => ({
        page: 1,
        accepted: 1,
        duplicated: false,
        completed: true,
      }),
      getSyncSession: async () => {
        throw new Error("use receipt fallback")
      },
    }
    const record: PluginSyncRecord = {
      external_submit_id: "1",
      problem_key: "P1001",
      verdict: "AC",
      submitted_at: "2026-12-08T15:00:00.000Z",
    }
    const source: PluginPageSource = {
      platform: "LUOGU",
      perPage: 20,
      remoteCount: async () => 1,
      fetchPage: async () => ({ records: [record], hasNext: false }),
    }
    const result = await runSync({
      client,
      token: "device-token",
      account: "123456",
      source,
      requestId: "request-12345678",
      sleep: async () => undefined,
    })
    expect(result.status).toBe("completed")
    expect(createInputs).toHaveLength(1)
    expect(createInputs[0]!.account).toBe("123456")
  })
})
