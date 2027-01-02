#!/usr/bin/env node
// =============================================================================
// packages/userscript/scripts/simulate.mjs — 插件全链路模拟验证
//
// 不进生产打包：本脚本只用 esbuild 把 scripts/sim-entry.ts 打成临时 ESM，
// 然后在一个本地 fake plugin server（真实 HTTP）上跑：
//   claim → token → start → page → status
// 并额外覆盖：分页 digest 独立复核、断点续传/重放、restart、过期会话重放后换新
// request_id 重新同步成功、401 授权/会话细分、426 / 429 / 409 restart / 422 digest、
// QOJ mock 页面与自动同步节流。
//
// 运行：node packages/userscript/scripts/simulate.mjs
// 退出码：0 = 全部通过；1 = 有失败（失败项逐条打印）。
//
// fake server 按后端 openapi/public.yaml 的 /api/plugin/* 契约实现（含永久设备授权与
// 401 PLUGIN_AUTHORIZATION_INVALID / PLUGIN_SYNC_SESSION_INVALID）；对真后端的端到端点击
// 验证仍以油猴真机清单为准。
// =============================================================================
import { execFileSync } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const packageRoot = resolve(here, "..")
const repoRoot = resolve(packageRoot, "../..")
const esbuildBin = resolve(repoRoot, "node_modules/esbuild/bin/esbuild")
// 生成物放 node_modules/.cache（已被 git/eslint/prettier 忽略，且本机可写）。
const outDir = resolve(repoRoot, "node_modules/.cache/jufe-algo-userscript-sim")
const bundlePath = resolve(outDir, "userscript-sim.mjs")

function buildBundle() {
  mkdirSync(outDir, { recursive: true })
  execFileSync(
    process.execPath,
    [
      esbuildBin,
      resolve(here, "sim-entry.ts"),
      "--bundle",
      "--format=esm",
      "--platform=node",
      "--target=es2022",
      "--charset=utf8",
      "--legal-comments=none",
      "--log-level=warning",
      "--outfile=" + bundlePath,
    ],
    { stdio: "inherit" },
  )
}

/* ------------------------------- 断言与输出 ------------------------------- */
let passed = 0
const failures = []
function check(condition, label, extra) {
  if (condition) {
    passed += 1
    console.log("  PASS  " + label)
  } else {
    failures.push(label + (extra ? " :: " + extra : ""))
    console.log("  FAIL  " + label + (extra ? " :: " + extra : ""))
  }
}

function section(title) {
  console.log("")
  console.log("== " + title + " ==")
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
}

async function waitFor(predicate, timeoutMs = 5000, intervalMs = 20) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) return true
    await sleep(intervalMs)
  }
  return false
}

/* ------------------------------- 分页 digest 口径 ---------------------------- */
// 独立实现（不复用被测代码），用于验证客户端与服务端逐字节一致。
function canonicalDigest(records) {
  const canonical = records
    .map(
      (record) =>
        record.external_submit_id +
        "\u001f" +
        record.problem_key +
        "\u001f" +
        record.verdict +
        "\u001f" +
        String(Date.parse(record.submitted_at)),
    )
    .join("\u001e")
  return createHash("sha256").update(canonical, "utf8").digest("hex")
}

function base64UrlSha256(value) {
  return createHash("sha256").update(value, "utf8").digest("base64url")
}

/* -------------------------------- fake server ------------------------------ */
function sendJson(res, status, body, headers = {}) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
    ...headers,
  })
  res.end(payload)
}

function sendProblem(res, status, code, detail, extraHeaders = {}) {
  const payload = JSON.stringify({
    type: "about:blank",
    title: code,
    status,
    detail,
    code,
    trace_id: "sim-trace-" + status,
  })
  res.writeHead(status, {
    "Content-Type": "application/problem+json",
    "Content-Length": Buffer.byteLength(payload),
    ...extraHeaders,
  })
  res.end(payload)
}

async function readJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString("utf8")
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function createFakePluginServer() {
  const state = {
    auth: { challenge: null, claimCode: null, claimed: false, pluginCode: null, consumed: false },
    deviceToken: "sim-device-token-" + randomUUID(),
    sessions: new Map(),
    flags: {
      minProtocol: 1,
      revokeToken: false,
      restartOnPage: null,
      restartDone: false,
      restartExceededPage: null,
      rateLimitStart: false,
      /** 下发的 page_delay_seconds（生产固定 1；其它场景用 0 让模拟跑得快）。 */
      pageDelaySeconds: 0,
    },
    seen: {
      protocolVersions: new Set(),
      startTokens: new Set(),
      sessionTokens: new Set(),
      accounts: [],
      submittedPages: [],
      digests: [],
    },
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1")
    const path = url.pathname

    // 模拟脚本专用的“授权页”端点：登记 PKCE challenge 并发放 claim_code。
    if (path === "/__sim/authorizations" && req.method === "POST") {
      const body = await readJson(req)
      state.auth.challenge = body && typeof body.challenge === "string" ? body.challenge : null
      state.auth.claimed = false
      state.auth.consumed = false
      state.auth.pluginCode = null
      state.auth.claimCode = "claimcode" + randomUUID().replace(/-/g, "")
      sendJson(res, 201, { claim_code: state.auth.claimCode })
      return
    }

    if (!path.startsWith("/api/plugin/")) {
      sendProblem(res, 404, "NOT_FOUND", "no such endpoint")
      return
    }

    const protocolHeader = req.headers["x-plugin-protocol-version"]
    state.seen.protocolVersions.add(String(protocolHeader ?? ""))
    if (Number(protocolHeader) < state.flags.minProtocol) {
      sendProblem(res, 426, "UPGRADE_REQUIRED", "插件协议版本过旧，请升级插件。")
      return
    }

    // ---- POST /api/plugin/claims ----
    if (path === "/api/plugin/claims" && req.method === "POST") {
      const body = await readJson(req)
      if (!body || body.claim_code !== state.auth.claimCode) {
        sendProblem(res, 400, "INVALID_ARGUMENT", "领取码无效。")
        return
      }
      if (state.auth.claimed) {
        sendProblem(res, 409, "ALREADY_EXISTS", "领取码已被使用。")
        return
      }
      state.auth.claimed = true
      state.auth.pluginCode = "plugin-code-" + randomUUID().replace(/-/g, "")
      sendJson(res, 200, {
        plugin_code: state.auth.pluginCode,
        challenge_method: "S256",
        expires_at: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
      })
      return
    }

    // ---- POST /api/plugin/tokens ----
    if (path === "/api/plugin/tokens" && req.method === "POST") {
      const body = await readJson(req)
      if (!body || !state.auth.pluginCode || state.auth.consumed) {
        sendProblem(res, 401, "UNAUTHENTICATED", "一次性 code 无效或已被使用。")
        return
      }
      const verifierOk =
        typeof body.code_verifier === "string" &&
        base64UrlSha256(body.code_verifier) === state.auth.challenge
      if (body.code !== state.auth.pluginCode || !verifierOk) {
        sendProblem(res, 422, "INVALID_PKCE", "PKCE 校验失败，请重新发起授权。")
        return
      }
      state.auth.consumed = true
      sendJson(res, 200, {
        token: state.deviceToken,
        // 后端永久授权的兼容字段：固定远未来字符串、已废弃，新客户端忽略。
        expires_at: "9999-12-31T00:00:00Z",
        scope: "oj.sync",
        risk_version: "2026-12-04-v1",
      })
      return
    }

    // ---- POST /api/plugin/sync-sessions ----
    if (path === "/api/plugin/sync-sessions" && req.method === "POST") {
      const token = req.headers["x-plugin-token"]
      state.seen.startTokens.add(String(token ?? ""))
      if (state.flags.revokeToken || token !== state.deviceToken) {
        sendProblem(
          res,
          401,
          "PLUGIN_AUTHORIZATION_INVALID",
          "插件授权已失效或已撤销，请重新连接。",
        )
        return
      }
      if (state.flags.rateLimitStart) {
        state.flags.rateLimitStart = false
        sendProblem(res, 429, "RATE_LIMITED", "请求过于频繁，请稍后再试。", { "Retry-After": "3" })
        return
      }
      const body = await readJson(req)
      if (
        !body ||
        !Number.isInteger(body.per_page) ||
        !Number.isInteger(body.remote_count) ||
        typeof body.request_id !== "string"
      ) {
        sendProblem(res, 400, "INVALID_ARGUMENT", "同步会话参数不合法。")
        return
      }
      if (body.account !== undefined) state.seen.accounts.push(body.account)
      const existing = state.sessions.get(body.request_id)
      if (existing) {
        // 终态/过期会话重放只返回状态与空 session_token，不轮换、不续期。
        sendJson(res, 200, sessionPayload(existing))
        return
      }
      const totalPages = body.remote_count === 0 ? 0 : Math.ceil(body.remote_count / body.per_page)
      const session = {
        id: randomUUID(),
        token: "sim-session-token-" + randomUUID().replace(/-/g, ""),
        platform: body.platform,
        perPage: body.per_page,
        remoteCount: body.remote_count,
        totalPages,
        expectedPage: 1,
        pagesReceived: 0,
        recordsReceived: 0,
        completed: false,
        status: "ACTIVE",
        completionReason: null,
        parts: new Map(),
        submits: [],
      }
      state.sessions.set(body.request_id, session)
      sendJson(res, 201, sessionPayload(session), {
        Location: "/api/plugin/sync-sessions/" + session.id,
      })
      return
    }

    // ---- POST /api/plugin/sync-sessions/{id}/pages ----
    const pageMatch = /^\/api\/plugin\/sync-sessions\/([^/]+)\/pages$/.exec(path)
    if (pageMatch && req.method === "POST") {
      const sessionToken = req.headers["x-plugin-session-token"]
      state.seen.sessionTokens.add(String(sessionToken ?? ""))
      const session = [...state.sessions.values()].find((item) => item.id === pageMatch[1])
      if (!session || session.token !== sessionToken || session.status !== "ACTIVE") {
        sendProblem(res, 401, "PLUGIN_SYNC_SESSION_INVALID", "同步会话已结束，将重新开始同步。")
        return
      }
      const body = await readJson(req)
      if (!body || !Array.isArray(body.records) || typeof body.has_next !== "boolean") {
        sendProblem(res, 400, "INVALID_ARGUMENT", "分页请求不合法。")
        return
      }
      state.seen.submittedPages.push(body.page)
      state.seen.digests.push(body.digest)
      session.submits.push({ page: body.page, at: Date.now(), records: body.records.length })
      if (state.flags.restartExceededPage === body.page) {
        sendProblem(
          res,
          409,
          "SYNC_RESTART_EXCEEDED",
          "同步重启次数已达上限（最多 3 次），请稍后再试。",
        )
        return
      }
      if (state.flags.restartOnPage === body.page && !state.flags.restartDone) {
        state.flags.restartDone = true
        session.expectedPage = 1
        session.pagesReceived = 0
        session.recordsReceived = 0
        session.parts.clear()
        sendJson(res, 200, {
          page: body.page,
          accepted: 0,
          duplicated: false,
          completed: false,
          next_expected_page: 1,
          checkpoint: null,
        })
        return
      }
      if (body.records.length > session.perPage) {
        sendProblem(res, 422, "INVALID_ARGUMENT", "单页记录数超过会话上限。")
        return
      }
      if (body.digest !== canonicalDigest(body.records)) {
        sendProblem(res, 422, "DIGEST_MISMATCH", "分页摘要与内容不一致。")
        return
      }
      const duplicate = session.parts.has(body.page)
      if (!duplicate) {
        if (body.page !== session.expectedPage) {
          sendProblem(res, 409, "SYNC_PAGE_ORDER", "页码顺序不正确。")
          return
        }
        session.parts.set(body.page, body.records.length)
        session.pagesReceived += 1
        session.recordsReceived += body.records.length
        session.expectedPage = body.page + 1
        // 完成判定与后端 domain.PluginSyncComplete 一致：
        //   has_next=false → remote_end；否则 remote_count>0 且累计条数 ≥ remote_count → remote_count。
        // 不再按「本页 >= 页数上限 && has_next」报错 —— 真实后端没有这条校验，
        // 客户端声明 remote_count=0（未知）时也必须能靠 has_next 正常收尾。
        const completed =
          !body.has_next ||
          (session.remoteCount > 0 && session.recordsReceived >= session.remoteCount)
        if (completed) {
          session.completed = true
          session.status = "DONE"
          session.completionReason = body.has_next ? "remote_count" : "remote_end"
        }
      }
      sendJson(res, 200, {
        page: body.page,
        accepted: duplicate ? 0 : body.records.length,
        duplicated: duplicate,
        completed: session.completed,
        next_expected_page: session.expectedPage,
        checkpoint: null,
      })
      return
    }

    // ---- GET /api/plugin/sync-sessions/{id} ----
    const statusMatch = /^\/api\/plugin\/sync-sessions\/([^/]+)$/.exec(path)
    if (statusMatch && req.method === "GET") {
      const sessionToken = req.headers["x-plugin-session-token"]
      const session = [...state.sessions.values()].find((item) => item.id === statusMatch[1])
      if (!session || session.token !== sessionToken) {
        sendProblem(res, 401, "PLUGIN_SYNC_SESSION_INVALID", "同步会话已结束，将重新开始同步。")
        return
      }
      sendJson(res, 200, {
        session_id: session.id,
        platform: session.platform,
        status: session.status,
        pages_received: session.pagesReceived,
        records_received: session.recordsReceived,
        expected_page: session.expectedPage,
        completed: session.completed,
        checkpoint: null,
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        last_error: null,
      })
      return
    }

    sendProblem(res, 404, "NOT_FOUND", "no such plugin endpoint")
  })

  function sessionPayload(session) {
    const active = session.status === "ACTIVE"
    return {
      session_id: session.id,
      // 只有 ACTIVE 重放才续期/轮换 token；终态或已过期返回空串。
      session_token: active ? session.token : "",
      status: session.status,
      expected_page: session.expectedPage,
      page_delay_seconds: state.flags.pageDelaySeconds,
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      limits: {
        max_pages: session.platform === "LUOGU" ? 500 : 200,
        max_records: session.platform === "LUOGU" ? 10000 : 20000,
        per_page: session.perPage,
      },
    }
  }

  return {
    state,
    async listen() {
      await new Promise((resolvePromise) => server.listen(0, "127.0.0.1", resolvePromise))
      const address = server.address()
      return "http://127.0.0.1:" + address.port
    },
    close() {
      return new Promise((resolvePromise) => server.close(resolvePromise))
    },
  }
}

/* ---------------------------------- mock OJ -------------------------------- */
const LUOGU_UID = "123456"

function luoguRecords(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: 90000 + index,
    submitTime: 1765000000 + index * 60,
    status: index % 4 === 0 ? 12 : index % 4 === 1 ? 6 : 5,
    language: 12,
    problem: { pid: "P" + (3000 + index), title: "Problem " + (3000 + index) },
    user: { uid: Number(LUOGU_UID) },
  }))
}

function luoguContextHtml({ uid, perPage, count, rows }) {
  const context = {
    currentUser: { uid: Number(uid) },
    currentData: { records: { result: rows, perPage, count } },
  }
  const encoded = encodeURIComponent(JSON.stringify(context))
  return (
    '<html><head><meta charset="utf-8"><title>记录</title></head><body><script>window._feInjection = JSON.parse(decodeURIComponent("' +
    encoded +
    '"));</script></body></html>'
  )
}

/**
 * 网络观测器：一条同步链路的「在途请求」计数。
 *
 * mock OJ 抓取与自家 API 请求共用同一个 net —— 这样「任意时刻在途 ≤2」
 * 是跨两条链路的整体约束，不是只数 OJ。
 */
function createNet() {
  return {
    inFlight: 0,
    peakInFlight: 0,
    ojRequests: 0,
    apiRequests: 0,
    begin() {
      this.inFlight += 1
      if (this.inFlight > this.peakInFlight) this.peakInFlight = this.inFlight
    },
    end() {
      this.inFlight -= 1
    },
  }
}

/**
 * mock 洛谷抓取器。
 *
 * options.latencyMs  单页 HTML 抓取耗时（模拟真实网络；0 = 立即返回）
 * options.net        在途计数（createNet）
 * options.failPages  { page: { times, status } }：该页前 times 次返回失败状态码
 */
function makeLuoguFetcher(records, perPage, options = {}) {
  const latencyMs = options.latencyMs ?? 0
  const net = options.net ?? null
  const failPages = options.failPages ?? {}
  const failedAttempts = new Map()
  const fetchStarts = []
  let requests = 0
  const fetcher = async (url) => {
    requests += 1
    fetchStarts.push(Date.now())
    if (net) {
      net.begin()
      net.ojRequests += 1
    }
    try {
      if (latencyMs > 0) await sleep(latencyMs)
      const parsed = new URL(url)
      const page = Number(parsed.searchParams.get("page") ?? "1")
      const failing = failPages[page]
      if (failing) {
        const used = failedAttempts.get(page) ?? 0
        if (used < failing.times) {
          failedAttempts.set(page, used + 1)
          return { url, status: failing.status ?? 503, text: "" }
        }
      }
      if (parsed.origin !== "https://www.luogu.com.cn") {
        return { url, status: 500, text: "" }
      }
      if (parsed.pathname === "/") {
        return {
          url,
          status: 200,
          text: luoguContextHtml({ uid: LUOGU_UID, perPage, count: records.length, rows: [] }),
        }
      }
      if (parsed.pathname === "/record/list") {
        const start = (page - 1) * perPage
        const rows = records.slice(start, start + perPage)
        return {
          url,
          status: 200,
          text: luoguContextHtml({ uid: LUOGU_UID, perPage, count: records.length, rows }),
        }
      }
      return { url, status: 404, text: "" }
    } finally {
      if (net) net.end()
    }
  }
  fetcher.requests = () => requests
  /** 每次抓取的起点时间戳（判断「连发」还是「有间隔」）。 */
  fetcher.fetchStarts = () => fetchStarts
  return fetcher
}

/**
 * 改造前的算法模型（对照基线，不参与被测代码路径）：
 * remoteCount() 逐页扫到最后一页（无任何间隔、串行连发）并缓存，
 * 随后主循环的 fetchPage 全部命中缓存 —— page_delay 于是变成纯死等。
 */
function createLegacyLuoguSource(mod, options) {
  const origin = "https://www.luogu.com.cn"
  const cache = new Map()
  const load = async (page) => {
    const cached = cache.get(page)
    if (cached) return cached
    const url = mod.buildOjRecordUrl("LUOGU", origin, options.account, page)
    const response = await options.fetchPage(url)
    if (response.status < 200 || response.status >= 300) {
      throw new mod.OjPageError(
        "PAGE_UNAVAILABLE",
        "旧实现模型：OJ 记录页返回 HTTP " + response.status,
      )
    }
    const parsed = mod.parseLuoguRecordPage(response.text, {
      expectedUid: options.account,
      page,
    })
    cache.set(page, parsed)
    return parsed
  }
  return {
    platform: "LUOGU",
    perPage: options.perPage,
    async remoteCount() {
      let page = 1
      let total = 0
      for (;;) {
        const slice = await load(page)
        total += slice.records.length
        if (!slice.hasNext) return total
        page += 1
      }
    },
    async fetchPage(page) {
      const slice = await load(page)
      return { records: slice.records, hasNext: slice.hasNext }
    },
  }
}

/**
 * 给自家 API 请求加时延并记录「上报起点」时间戳（判 page_delay 间隔用）。
 */
function createTimedFetch(options = {}) {
  const net = options.net ?? null
  const latencyMs = options.latencyMs ?? 0
  const submitStarts = options.submitStarts ?? null
  return async (url, init) => {
    if (net) {
      net.begin()
      net.apiRequests += 1
    }
    try {
      if (submitStarts && typeof url === "string" && /\/pages$/.test(url)) {
        submitStarts.push(Date.now())
      }
      if (latencyMs > 0) await sleep(latencyMs)
      return await fetch(url, init)
    } finally {
      if (net) net.end()
    }
  }
}

function qojRows(startId, verdicts) {
  return verdicts.map((verdict, index) => {
    const id = String(startId + index)
    const problemId = String(700 + index)
    return {
      id,
      problemId,
      verdict,
      language: "C++17",
      time: "2026-12-08 23:0" + index + ":00",
    }
  })
}

function qojHtml({ username, page, rows, hasNext }) {
  const header =
    '<div><a href="/user/profile/' +
    username +
    '">' +
    username +
    '</a> <a href="/logout">Logout</a></div>'
  const body = rows
    .map(
      (row) =>
        "<tr>" +
        '<td><a href="/submission/' +
        row.id +
        '">#' +
        row.id +
        "</a></td>" +
        '<td><a href="/problem/' +
        row.problemId +
        '">Problem ' +
        row.problemId +
        "</a></td>" +
        '<td><a href="/user/profile/' +
        username +
        '">' +
        username +
        "</a></td>" +
        "<td>" +
        row.verdict +
        "</td>" +
        "<td>100</td>" +
        "<td>256 MB</td>" +
        "<td>" +
        row.language +
        "</td>" +
        "<td>&nbsp;</td>" +
        "<td>" +
        row.time +
        "</td>" +
        "</tr>",
    )
    .join("")
  const next = hasNext
    ? '<a href="/submissions?page=' + (page + 1) + "&amp;submitter=" + username + '">Next</a>'
    : ""
  return (
    "<html><body>" + header + "<table><tbody>" + body + "</tbody></table>" + next + "</body></html>"
  )
}

function makeQojFetcher() {
  const pageOne = qojRows(5000, ["Accepted", "Wrong Answer", "Time Limit Exceeded"])
  const pageTwo = qojRows(5003, ["Accepted", "Memory Limit Exceeded"])
  let requests = 0
  const fetcher = async (url) => {
    requests += 1
    const parsed = new URL(url)
    if (parsed.origin !== "https://qoj.ac" || parsed.pathname !== "/submissions") {
      return { url, status: 404, text: "" }
    }
    const page = Number(parsed.searchParams.get("page") ?? "1")
    if (page === 1)
      return {
        url,
        status: 200,
        text: qojHtml({ username: "alice", page: 1, rows: pageOne, hasNext: true }),
      }
    if (page === 2)
      return {
        url,
        status: 200,
        text: qojHtml({ username: "alice", page: 2, rows: pageTwo, hasNext: false }),
      }
    return {
      url,
      status: 200,
      text: qojHtml({ username: "alice", page, rows: [], hasNext: false }),
    }
  }
  fetcher.requests = () => requests
  return fetcher
}

/* ---------------------------------- 主流程 --------------------------------- */
async function main() {
  buildBundle()
  const mod = await import(pathToFileURL(bundlePath).href + "?t=" + Date.now())
  const fake = createFakePluginServer()
  const baseUrl = await fake.listen()
  const { state } = fake
  console.log("[sim] fake plugin server: " + baseUrl)

  const store = mod.createMemoryStore()
  const tokens = mod.createTokenStore(store, baseUrl)
  const client = mod.createPluginClient({
    baseUrl,
    clientVersion: "0.5.0-sim",
    fetchImpl: (url, init) => fetch(url, init),
  })

  try {
    /* ---------------------------- 1) 授权链路 ---------------------------- */
    section("auth: claim -> token (page verifier/claim via postMessage)")
    const pair = await mod.createPkcePair()
    check(/^[A-Za-z0-9_-]{43}$/.test(pair.verifier), "page PKCE verifier is 43-char base64url")
    const registered = await fetch(baseUrl + "/__sim/authorizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challenge: pair.challenge }),
    }).then((response) => response.json())
    check(
      typeof registered.claim_code === "string" && registered.claim_code.length >= 16,
      "claim_code issued by page",
    )

    let openedUrl = ""
    const flow = mod.createAuthorizationFlow({
      apiOrigin: baseUrl,
      client,
      tokens,
      clientVersion: "0.5.0-sim",
      locationOrigin: () => "https://www.luogu.com.cn",
      openPopup: (url) => {
        openedUrl = url
      },
    })
    await flow.begin("LUOGU")
    check(
      openedUrl.startsWith(baseUrl + "/plugin/authorize"),
      "authorize URL opens /plugin/authorize",
    )
    check(
      new URL(openedUrl).searchParams.get("origin") === "https://www.luogu.com.cn",
      "authorize URL carries opener origin (luogu)",
    )

    const rejectedOrigin = flow.acceptMessage({
      origin: "https://evil.example",
      data: {
        type: mod.AUTHORIZE_MESSAGE_PKCE,
        platform: "LUOGU",
        code_verifier: pair.verifier,
      },
    })
    check(
      rejectedOrigin.accept === false && rejectedOrigin.reason === "origin_mismatch",
      "message from foreign origin rejected",
    )

    const rejectedClaim = flow.acceptMessage({
      origin: baseUrl,
      data: { type: mod.AUTHORIZE_MESSAGE_CLAIM, platform: "LUOGU", claim_code: "short" },
    })
    check(
      rejectedClaim.accept === false && rejectedClaim.reason === "invalid_payload",
      "malformed claim message rejected",
    )

    const pkceVerdict = flow.acceptMessage({
      origin: baseUrl,
      data: { type: mod.AUTHORIZE_MESSAGE_PKCE, platform: "LUOGU", code_verifier: pair.verifier },
    })
    check(pkceVerdict.accept === true && pkceVerdict.kind === "pkce", "page verifier accepted")
    const claimVerdict = flow.acceptMessage({
      origin: baseUrl,
      data: {
        type: mod.AUTHORIZE_MESSAGE_CLAIM,
        platform: "LUOGU",
        claim_code: registered.claim_code,
      },
    })
    check(claimVerdict.accept === true && claimVerdict.kind === "claim", "page claim_code accepted")

    const connected = await waitFor(() => flow.snapshot().phase === "connected", 5000)
    check(connected, "authorization flow reaches connected (claim -> token)")
    const stored = tokens.load("LUOGU")
    check(
      stored !== null && stored.token === state.deviceToken,
      "device token exchanged and stored in GM memory store",
    )
    check(
      typeof state.auth.challenge === "string" &&
        base64UrlSha256(pair.verifier) === state.auth.challenge,
      "server re-computed PKCE challenge from page verifier",
    )

    /* ------------------------- 2) digest 逐字节一致 ------------------------ */
    section("digest: byte-for-byte (client vs independent implementation)")
    const digestRecords = [
      {
        external_submit_id: "1",
        problem_key: "P1",
        verdict: "AC",
        submitted_at: "2026-12-08T15:00:00.000Z",
      },
      {
        external_submit_id: "2",
        problem_key: "P2",
        verdict: "WRONG_ANSWER",
        submitted_at: "2026-12-08T15:01:30.500Z",
      },
    ]
    const clientDigest = await mod.computePageDigest(digestRecords)
    check(
      clientDigest === canonicalDigest(digestRecords),
      "client digest equals independent SHA-256 canonicalization",
    )
    check(/^[0-9a-f]{64}$/.test(clientDigest), "digest is 64-char lowercase hex")

    /* ------------------------- 3) 正常同步 5 条 / 2 页 --------------------- */
    section("sync: start -> page -> status (Luogu mock page, 5 records / per_page 3)")
    const token = stored.token
    const luoguFetcher = makeLuoguFetcher(luoguRecords(5), 3)
    const source = mod.createOjPageSource({
      platform: "LUOGU",
      account: LUOGU_UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: luoguFetcher,
      perPage: 3,
    })
    check((await source.remoteCount()) === 5, "OJ page source reports remote_count=5")
    const phases = []
    const runResult = await mod.runSync({
      client,
      token,
      source,
      account: LUOGU_UID,
      requestId: "sim-request-happy-0001",
      onProgress: (progress) => phases.push(progress.phase),
    })
    check(runResult.status === "completed", "runSync completes")
    check(runResult.state.pages_received === 2, "status reports 2 pages received")
    check(runResult.state.records_received === 5, "status reports 5 records received")
    check(
      phases.includes("starting") && phases.includes("syncing") && phases.includes("completed"),
      "progress phases: starting -> syncing -> completed",
    )
    check(
      state.seen.protocolVersions.size === 1 && state.seen.protocolVersions.has("1"),
      "all requests carry X-Plugin-Protocol-Version: 1",
    )
    check(state.seen.startTokens.has(state.deviceToken), "sync-sessions carries X-Plugin-Token")
    check(
      state.seen.accounts.includes(LUOGU_UID),
      "sync-sessions carries the discovered OJ account",
    )
    check(
      state.seen.sessionTokens.size >= 1 &&
        [...state.seen.sessionTokens].every((value) => value.startsWith("sim-session-token-")),
      "pages carry X-Plugin-Session-Token",
    )
    check(state.seen.digests.length >= 2, "one digest per submitted page")
    const luoguPageOne = await source.fetchPage(1)
    check(
      luoguPageOne.records.length === 3 &&
        luoguPageOne.records.every((record) => record.language === "C++17"),
      "洛谷语言 id 12 -> C++17（不再显示 Others）",
    )

    /* -------------------- 4) 断点续传/重放（pause -> resume） -------------- */
    section("sync: pause -> resume from server expected_page (replay 200)")
    let pauseOnce = false
    const resumeSource = mod.createOjPageSource({
      platform: "LUOGU",
      account: LUOGU_UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: makeLuoguFetcher(luoguRecords(5), 3),
      perPage: 3,
    })
    const firstRun = await mod.runSync({
      client,
      token,
      source: resumeSource,
      requestId: "sim-request-resume-0002",
      shouldPause: () => pauseOnce,
      onProgress: (progress) => {
        if (progress.pagesReceived >= 1) pauseOnce = true
      },
    })
    check(firstRun.status === "paused", "pause stops after first page")
    check(firstRun.continuation.expectedPage === 2, "continuation points to page 2")
    const replay = await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: "sim-request-resume-0002",
      perPage: 3,
      remoteCount: 5,
    })
    check(replay.replayed === true, "same request_id replays existing session (HTTP 200)")
    check(replay.session.expected_page === 2, "replayed session resumes at expected_page=2")
    const secondRun = await mod.runSync({
      client,
      token,
      source: resumeSource,
      requestId: "sim-request-resume-0002",
      session: firstRun.continuation,
    })
    check(
      secondRun.status === "completed" && secondRun.state.records_received === 5,
      "resume completes remaining records",
    )

    /* ------------- 4b) 会话过期/终止后重放：空 token → 新 request_id 重新同步成功 ------------- */
    section("sync: expired session replay (TERMINATED/empty token) -> new request_id succeeds")
    const expiredRequestId = "sim-request-expired-0004"
    await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: expiredRequestId,
      perPage: 3,
      remoteCount: 5,
    })
    state.sessions.get(expiredRequestId).status = "TERMINATED"
    const expiredReplay = await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: expiredRequestId,
      perPage: 3,
      remoteCount: 5,
    })
    check(expiredReplay.replayed === true, "expired session replay returns 200")
    check(
      expiredReplay.session.status === "TERMINATED" && expiredReplay.session.session_token === "",
      "terminal replay returns TERMINATED with empty session_token",
    )
    let expiredPageError = null
    try {
      await client.submitPage({
        sessionToken: "stale-session-token",
        sessionId: expiredReplay.session.session_id,
        page: 1,
        records: [],
        hasNext: false,
      })
    } catch (error) {
      expiredPageError = error
    }
    check(
      expiredPageError instanceof mod.PluginApiError &&
        expiredPageError.code === "PLUGIN_SYNC_SESSION_INVALID" &&
        mod.isSessionInvalidError(expiredPageError),
      "page submit on ended session → 401 PLUGIN_SYNC_SESSION_INVALID",
    )
    const expiredInfo = mod.describeSyncError(expiredPageError)
    check(
      expiredInfo.nextStep.includes("继续同步") && !expiredInfo.message.includes("重新授权"),
      "session invalid asks to continue sync, not re-authorize",
    )
    const reopenedResult = await mod.runSync({
      client,
      token,
      source: mod.createOjPageSource({
        platform: "LUOGU",
        account: LUOGU_UID,
        origin: "https://www.luogu.com.cn",
        fetchPage: makeLuoguFetcher(luoguRecords(5), 3),
        perPage: 3,
      }),
      account: LUOGU_UID,
      requestId: "sim-request-expired-new-0004",
    })
    check(
      reopenedResult.status === "completed" && reopenedResult.state.records_received === 5,
      "sync after expired session succeeds with a new request_id",
    )

    /* ------------------------- 5) restart 语义 ------------------- */
    section("sync: restart on next_expected_page=1 (page content changed, client rescan)")
    state.flags.restartOnPage = 2
    const restartResult = await mod.runSync({
      client,
      token,
      source: mod.createOjPageSource({
        platform: "LUOGU",
        account: LUOGU_UID,
        origin: "https://www.luogu.com.cn",
        fetchPage: makeLuoguFetcher(luoguRecords(5), 3),
        perPage: 3,
      }),
      requestId: "sim-request-restart-0003",
    })
    check(restartResult.status === "completed", "restart run completes")
    check(restartResult.progress.restarts === 1, "client counts exactly 1 restart")
    check(
      state.seen.submittedPages.filter((page) => page === 1).length >= 2,
      "page 1 submitted twice after restart",
    )

    /* ---------------------------- 6) 失败路径 ----------------------------- */
    section("errors: 401 / 426 / 429 / 409 restart exceeded / 422 digest")
    state.flags.revokeToken = true
    let unauthorizedError = null
    try {
      await client.createSyncSession({
        token: "revoked-token",
        platform: "LUOGU",
        requestId: "sim-request-401-0004",
        perPage: 3,
        remoteCount: 5,
      })
    } catch (error) {
      unauthorizedError = error
    }
    check(
      unauthorizedError instanceof mod.PluginApiError &&
        unauthorizedError.kind === "unauthorized" &&
        unauthorizedError.code === "PLUGIN_AUTHORIZATION_INVALID",
      "401 maps to unauthorized with PLUGIN_AUTHORIZATION_INVALID",
    )
    check(
      mod.isAuthorizationInvalidError(unauthorizedError) &&
        !mod.isSessionInvalidError(unauthorizedError),
      "start 401 is classified as authorization invalid (device credential)",
    )
    const unauthorizedInfo = mod.describeSyncError(unauthorizedError)
    check(
      unauthorizedInfo.nextStep.includes("连接 JUFE Algo") &&
        unauthorizedInfo.message.includes("重新连接") &&
        !unauthorizedInfo.message.includes("重新授权") &&
        unauthorizedInfo.cooldown === false,
      "authorization invalid tells user to reconnect without re-authorize wording",
    )
    state.flags.revokeToken = false

    state.flags.minProtocol = 2
    let upgradeError = null
    try {
      await client.claim({ claimCode: registered.claim_code })
    } catch (error) {
      upgradeError = error
    }
    check(
      upgradeError instanceof mod.PluginApiError && upgradeError.kind === "upgrade-required",
      "426 maps to upgrade-required",
    )
    check(
      mod.describeSyncError(upgradeError).nextStep.includes("检查更新") &&
        mod.describeSyncError(upgradeError).message.includes("升级"),
      "426 tells user to upgrade script",
    )
    state.flags.minProtocol = 1

    state.flags.rateLimitStart = true
    let rateError = null
    try {
      await client.createSyncSession({
        token,
        platform: "LUOGU",
        requestId: "sim-request-429-0005",
        perPage: 3,
        remoteCount: 5,
      })
    } catch (error) {
      rateError = error
    }
    check(
      rateError instanceof mod.PluginApiError && rateError.kind === "rate-limited",
      "429 maps to rate-limited",
    )
    check(rateError.retryAfterSeconds === 3, "429 keeps Retry-After seconds")
    const rateInfo = mod.describeSyncError(rateError, 1000)
    check(
      rateInfo.cooldown === true && rateInfo.retryAt === 4000 && rateInfo.nextStep.includes("重试"),
      "429 becomes cooldown with retryAt",
    )

    const failureSession = await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: "sim-request-409-0006",
      perPage: 3,
      remoteCount: 5,
    })
    state.flags.restartExceededPage = 1
    let restartExceededError = null
    try {
      await client.submitPage({
        sessionToken: failureSession.session.session_token,
        sessionId: failureSession.session.session_id,
        page: 1,
        records: luoguRecords(3).map((record) => ({
          external_submit_id: "err-" + record.id,
          problem_key: record.problem.pid,
          verdict: "AC",
          submitted_at: new Date(record.submitTime * 1000).toISOString(),
        })),
        hasNext: true,
      })
    } catch (error) {
      restartExceededError = error
    }
    check(mod.isSyncRestartExceeded(restartExceededError), "409 SYNC_RESTART_EXCEEDED detected")
    check(
      mod.describeSyncError(restartExceededError).message.includes("重启次数已达上限"),
      "restart exceeded gives stop-and-retry hint",
    )
    state.flags.restartExceededPage = null

    const digestSession = await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: "sim-request-422-0007",
      perPage: 3,
      remoteCount: 5,
    })
    let digestError = null
    try {
      await client.submitPage({
        sessionToken: digestSession.session.session_token,
        sessionId: digestSession.session.session_id,
        page: 1,
        records: [
          {
            external_submit_id: "1",
            problem_key: "P1",
            verdict: "AC",
            submitted_at: "2026-12-08T15:00:00.000Z",
          },
        ],
        hasNext: true,
        digest: "0".repeat(64),
      })
    } catch (error) {
      digestError = error
    }
    check(
      digestError instanceof mod.PluginApiError && digestError.kind === "unprocessable",
      "422 digest mismatch maps to unprocessable",
    )

    /* ------------------------------ 7) QOJ 链路 --------------------------- */
    section("sync: QOJ mock page (HTML parser + verdict/time mapping)")
    const qojFetcher = makeQojFetcher()
    const qojAccount = await mod.discoverOjAccount({
      platform: "QOJ",
      origin: "https://qoj.ac",
      fetchPage: qojFetcher,
    })
    check(qojAccount === "alice", "QOJ current user discovered from page header")
    const qojSource = mod.createOjPageSource({
      platform: "QOJ",
      account: "alice",
      origin: "https://qoj.ac",
      fetchPage: qojFetcher,
      perPage: 3,
    })
    const qojRequestsBeforeCount = qojFetcher.requests()
    check(
      (await qojSource.remoteCount()) === 0,
      "QOJ 页面没有 count：多页时 remote_count=0（未知），靠 has_next 收尾",
    )
    check(
      qojFetcher.requests() - qojRequestsBeforeCount === 1,
      "QOJ remote_count 只读第 1 页（旧实现要扫完所有页）",
    )
    const qojResult = await mod.runSync({
      client,
      token,
      source: qojSource,
      requestId: "sim-request-qoj-0008",
    })
    check(
      qojResult.status === "completed" && qojResult.state.records_received === 5,
      "QOJ sync completes with 5 records",
    )
    const qojPageOne = await qojSource.fetchPage(1)
    check(qojPageOne.records[0].verdict === "AC", "QOJ Accepted -> AC")
    check(qojPageOne.records[1].verdict === "WRONG_ANSWER", "QOJ Wrong Answer -> WRONG_ANSWER")
    check(
      qojPageOne.records[0].submitted_at === "2026-12-08T15:00:00.000Z",
      "QOJ Asia/Shanghai time -> UTC ISO",
    )
    let challengeError = null
    try {
      await mod.discoverOjAccount({
        platform: "QOJ",
        origin: "https://qoj.ac",
        fetchPage: async (url) => ({ url, status: 200, text: "<html>Just a moment...</html>" }),
      })
    } catch (error) {
      challengeError = error
    }
    check(
      challengeError instanceof mod.OjPageError && challengeError.code === "CHALLENGE",
      "QOJ human-verification page stops without retry",
    )

    let mismatchError = null
    try {
      await mod
        .createOjPageSource({
          platform: "LUOGU",
          account: "999999",
          origin: "https://www.luogu.com.cn",
          fetchPage: makeLuoguFetcher(luoguRecords(3), 3),
          perPage: 3,
        })
        .fetchPage(1)
    } catch (error) {
      mismatchError = error
    }
    check(
      mismatchError instanceof mod.OjPageError && mismatchError.code === "ACCOUNT_MISMATCH",
      "Luogu page of another uid is rejected (no data written)",
    )

    /* --------------- 8) 数据源：只读第 1 页，不做全量预扫 ------------------ */
    section("source: remote_count 只读第 1 页（39 页账号也只发 1 个请求）")
    const countFetcher = makeLuoguFetcher(luoguRecords(39 * 20), 20)
    const countSource = mod.createOjPageSource({
      platform: "LUOGU",
      account: LUOGU_UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: countFetcher,
      perPage: 20,
    })
    check(
      (await countSource.remoteCount()) === 780,
      "39 页账号：remote_count=780 来自第 1 页自带的 count",
    )
    check(countFetcher.requests() === 1, "只抓 1 页就得到总数（旧实现要先抓 39 页）")
    countSource.prefetch?.(2)
    const countPageTwo = await countSource.fetchPage(2)
    check(
      countPageTwo.records.length === 20 && countPageTwo.hasNext === true,
      "预取的第 2 页可直接取用",
    )
    check(countFetcher.requests() === 2, "预取与 fetchPage 共用同一次抓取（不重复请求）")

    /* ------------------- 9) 单页失败重试（指数退避） ---------------------- */
    section("source: 单页失败 500/1000/2000ms 指数退避；风控不重试")
    const retryDelays = []
    const retryFetcher = makeLuoguFetcher(luoguRecords(60), 20, {
      failPages: { 2: { times: 2, status: 503 } },
    })
    const retrySource = mod.createOjPageSource({
      platform: "LUOGU",
      account: LUOGU_UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: retryFetcher,
      perPage: 20,
      retrySleep: async (milliseconds) => {
        retryDelays.push(milliseconds)
      },
    })
    const retriedSlice = await retrySource.fetchPage(2)
    check(retriedSlice.records.length === 20, "第 2 页两次 503 后重试成功并返回 20 条")
    check(retryFetcher.requests() === 3, "1 次失败 + 2 次重试 = 3 次请求")
    check(retryDelays.join(",") === "500,1000", "退避 500ms → 1000ms")

    const exhaustedDelays = []
    const exhaustedFetcher = makeLuoguFetcher(luoguRecords(20), 20, {
      failPages: { 1: { times: 9, status: 500 } },
    })
    const exhaustedSource = mod.createOjPageSource({
      platform: "LUOGU",
      account: LUOGU_UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: exhaustedFetcher,
      perPage: 20,
      retrySleep: async (milliseconds) => {
        exhaustedDelays.push(milliseconds)
      },
    })
    let exhaustedError = null
    try {
      await exhaustedSource.fetchPage(1)
    } catch (error) {
      exhaustedError = error
    }
    check(
      exhaustedError instanceof mod.OjPageError && exhaustedError.code === "PAGE_UNAVAILABLE",
      "重试 3 次仍失败 → 抛 PAGE_UNAVAILABLE（不假装成功）",
    )
    check(exhaustedFetcher.requests() === 4, "共 4 次尝试（首抓 + 3 次重试）")
    check(exhaustedDelays.join(",") === "500,1000,2000", "退避 500 → 1000 → 2000ms")

    let challengeRequests = 0
    const challengeSource = mod.createOjPageSource({
      platform: "QOJ",
      account: "alice",
      origin: "https://qoj.ac",
      fetchPage: async (url) => {
        challengeRequests += 1
        return { url, status: 200, text: "<html>Just a moment...</html>" }
      },
      retrySleep: async () => {},
    })
    let challengeStop = null
    try {
      await challengeSource.fetchPage(1)
    } catch (error) {
      challengeStop = error
    }
    check(
      challengeStop instanceof mod.OjPageError && challengeStop.code === "CHALLENGE",
      "人机验证页直接停（CHALLENGE）",
    )
    check(challengeRequests === 1, "风控页只请求 1 次（绝不自动重试）")

    /* ------------- 10) 提速对比：墙钟（39 页）+ 突发峰值 ------------------ */
    section("pace: 39 页墙钟对比 + 突发峰值对比（改造前 vs 改造后）")
    // 两个模型跑同一份 mock 数据、同一个 fake server、同一个 runSync：
    //   改造前 = createLegacyLuoguSource（remoteCount 逐页扫完再上报，page_delay 变成纯死等）
    //   改造后 = createOjPageSource + 预取（抓取与等待/上报重叠）
    // 提速测量取「单页 HTML 1s、单页上报 0.2s」（与生产 page_delay=1s 同量级）；
    // 突发测量取更接近家用网络的「单页 HTML 0.3s」，才能看出「无节流连发 vs 节流」。
    const maxStartsInWindow = (starts, windowMs) => {
      let max = 0
      for (let head = 0; head < starts.length; head += 1) {
        let count = 0
        for (let tail = head; tail < starts.length; tail += 1) {
          if (starts[tail] - starts[head] >= windowMs) break
          count += 1
        }
        if (count > max) max = count
      }
      return max
    }
    const minGap = (starts) => {
      let gap = Number.POSITIVE_INFINITY
      for (let index = 1; index < starts.length; index += 1) {
        gap = Math.min(gap, starts[index] - starts[index - 1])
      }
      return Number.isFinite(gap) ? gap : 0
    }
    const runBenchmark = async (kind, params) => {
      const net = createNet()
      const submitStarts = []
      const fetcher = makeLuoguFetcher(
        luoguRecords(params.pages * params.perPage),
        params.perPage,
        {
          latencyMs: params.ojLatencyMs,
          net,
        },
      )
      const source =
        kind === "legacy"
          ? createLegacyLuoguSource(mod, {
              account: LUOGU_UID,
              fetchPage: fetcher,
              perPage: params.perPage,
            })
          : mod.createOjPageSource({
              platform: "LUOGU",
              account: LUOGU_UID,
              origin: "https://www.luogu.com.cn",
              fetchPage: fetcher,
              perPage: params.perPage,
            })
      const requestId = "sim-bench-" + params.tag + "-" + kind + "-0011"
      const benchClient = mod.createPluginClient({
        baseUrl,
        clientVersion: "0.5.0-sim",
        fetchImpl: createTimedFetch({ net, latencyMs: params.postLatencyMs, submitStarts }),
      })
      const startedAt = Date.now()
      const result = await mod.runSync({ client: benchClient, token, source, requestId })
      const wallMs = Date.now() - startedAt
      const session = state.sessions.get(requestId)
      const fetchStarts = fetcher.fetchStarts()
      return {
        kind,
        tag: params.tag,
        wallMs,
        net,
        result,
        fetchStarts,
        submitStarts,
        fetchRequests: fetcher.requests(),
        submitPages: session ? session.submits.map((item) => item.page) : [],
        pages: session ? session.pagesReceived : 0,
        records: session ? session.recordsReceived : 0,
      }
    }

    state.flags.pageDelaySeconds = 1
    const SPEED = { tag: "speed", pages: 39, perPage: 20, ojLatencyMs: 1000, postLatencyMs: 200 }
    const BURST = { tag: "burst", pages: 10, perPage: 20, ojLatencyMs: 300, postLatencyMs: 50 }
    const [legacySpeed, fastSpeed, legacyBurst, fastBurst] = await Promise.all([
      runBenchmark("legacy", SPEED),
      runBenchmark("fast", SPEED),
      runBenchmark("legacy", BURST),
      runBenchmark("fast", BURST),
    ])
    state.flags.pageDelaySeconds = 0

    const reduction = (legacySpeed.wallMs - fastSpeed.wallMs) / legacySpeed.wallMs
    const legacyBurstPeak = maxStartsInWindow(legacyBurst.fetchStarts, 1000)
    const fastBurstPeak = maxStartsInWindow(fastSpeed.fetchStarts, 1000)
    const fastBurstPeakShort = maxStartsInWindow(fastBurst.fetchStarts, 1000)
    console.log(
      "  [bench] 墙钟 改造前 " +
        (legacySpeed.wallMs / 1000).toFixed(1) +
        "s / 改造后 " +
        (fastSpeed.wallMs / 1000).toFixed(1) +
        "s（" +
        legacySpeed.records +
        " 条 / " +
        fastSpeed.records +
        " 条，OJ 抓取 " +
        legacySpeed.fetchRequests +
        " / " +
        fastSpeed.fetchRequests +
        " 次）",
    )
    console.log(
      "  [bench] 改造后：在途峰值 " +
        fastSpeed.net.peakInFlight +
        "，最小上报间隔 " +
        minGap(fastSpeed.submitStarts) +
        "ms，最小抓取间隔 " +
        minGap(fastSpeed.fetchStarts) +
        "ms",
    )
    console.log(
      "  [bench] 突发（10 页 / 单页 0.3s）：任意 1s 窗口内 OJ 抓取 改造前 " +
        legacyBurstPeak +
        " 次 / 改造后 " +
        fastBurstPeakShort +
        " 次；39 页场景改造后 " +
        fastBurstPeak +
        " 次",
    )
    check(
      legacySpeed.result.status === "completed" && legacySpeed.records === 780,
      "改造前模型：39 页 780 条（基线有效）",
    )
    check(
      fastSpeed.result.status === "completed" && fastSpeed.records === 780,
      "改造后：39 页 780 条全部同步完成",
    )
    check(
      reduction >= 0.4,
      "39 页模拟墙钟下降 ≥40%",
      "改造前 " +
        (legacySpeed.wallMs / 1000).toFixed(1) +
        "s → 改造后 " +
        (fastSpeed.wallMs / 1000).toFixed(1) +
        "s（-" +
        (reduction * 100).toFixed(1) +
        "%）",
    )
    check(
      fastSpeed.net.peakInFlight <= 2,
      "改造后任意时刻在途请求 ≤2",
      "峰值 " + fastSpeed.net.peakInFlight,
    )
    check(
      fastSpeed.fetchRequests === 39,
      "改造后每页只抓一次（39 次，无重复抓取）",
      "实际 " + fastSpeed.fetchRequests,
    )
    check(
      fastSpeed.submitPages.join(",") ===
        Array.from({ length: 39 }, (_, index) => index + 1).join(","),
      "上报页序不变（1..39，不越页不重报）",
      fastSpeed.submitPages.join(","),
    )
    check(
      minGap(fastSpeed.submitStarts) >= 1000 - 20,
      "两次上报起点间隔 ≥ page_delay_seconds(1s)",
      "最小间隔 " + minGap(fastSpeed.submitStarts) + "ms",
    )
    check(
      fastBurstPeakShort < legacyBurstPeak,
      "改造后突发峰值低于改造前（任意 1s 窗口内的 OJ 抓取次数）",
      "改造前 " + legacyBurstPeak + " 次 / 改造后 " + fastBurstPeakShort + " 次",
    )
    check(
      fastBurst.result.status === "completed" &&
        fastBurst.records === BURST.pages * BURST.perPage &&
        fastBurst.net.peakInFlight <= 2,
      "突发场景同样收尾正确（10 页 200 条，在途 ≤2）",
      fastBurst.records + " 条 / 在途峰值 " + fastBurst.net.peakInFlight,
    )

    /* ------------------------- 11) 自动同步间隔与节流 -------------------------- */
    section("policy: auto-sync interval (0=off, minutes, default 30m)")
    const minuteMs = 60 * 1000
    check(mod.normalizeAutoSyncMinutes(0) === 0, "0 minutes keeps auto-sync off")
    check(mod.normalizeAutoSyncMinutes(99) === 60, "off-grid interval floors to the lower option")
    check(
      [30, 60, 120, 360].every((minutes) => mod.normalizeAutoSyncMinutes(minutes) === minutes),
      "allowed minute options are kept as-is",
    )
    check(mod.normalizeAutoSyncMinutes(10) === 30, "below-minimum values are clamped to 30m")
    check(
      mod.resolveAutoSyncMinutes(undefined, 6) === 360,
      "legacy 6h stored value resolves to 360m",
    )
    check(
      mod.resolveAutoSyncMinutes(undefined, 0) === 0,
      "legacy 0h (off) stays off after migration",
    )
    check(
      mod.shouldAutoSync({ minutes: 30, lastSuccessfulSyncAt: 0, now: 30 * minuteMs }) === true,
      "30m elapsed triggers auto-sync",
    )
    check(
      mod.shouldAutoSync({ minutes: 30, lastSuccessfulSyncAt: 10, now: 10 + minuteMs }) === false,
      "1m elapsed does not trigger auto-sync",
    )
    const emptyThrottle = { day: "", count: 0 }
    check(
      mod.decideAutoSync({
        minutes: 30,
        now: 30 * minuteMs,
        lastSuccessfulSyncAt: 0,
        running: true,
        throttle: emptyThrottle,
      }) === "busy",
      "running sync is never re-entered",
    )
    check(
      mod.decideAutoSync({
        minutes: 30,
        now: 30 * minuteMs,
        lastSuccessfulSyncAt: 0,
        running: false,
        throttle: {
          day: new Date(30 * minuteMs).toISOString().slice(0, 10),
          count: mod.AUTO_SYNC_DAILY_LIMIT,
        },
      }) === "daily-limit",
      "24 auto syncs per day is the cap",
    )
  } finally {
    await fake.close()
  }

  console.log("")
  console.log("[sim] checks passed: " + passed + ", failed: " + failures.length)
  if (failures.length > 0) {
    console.log("[sim] failures:")
    for (const failure of failures) console.log("  - " + failure)
    process.exitCode = 1
  } else {
    console.log("[sim] RESULT: PASS (claim -> token -> start -> page -> status)")
  }
}

main().catch((error) => {
  console.error("[sim] ERROR: " + (error && error.stack ? error.stack : String(error)))
  process.exitCode = 1
})
