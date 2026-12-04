// ==UserScript==
// @name         JUXFE Algo OJ 同步
// @name:zh-CN   JUXFE Algo 同步插件
// @name:en      JUXFE Algo Sync Plugin
// @namespace    https://47.98.117.254
// @version      0.1.4
// @description  在当前洛谷或 QOJ 登录态下手动同步提交记录到 JUXFE Algo
// @match        https://www.luogu.com.cn/*
// @match        https://luogu.com.cn/*
// @match        https://qoj.ac/*
// @noframes
// @updateURL    https://47.98.117.254/userscript/juxfe-algo-sync.meta.js
// @downloadURL  https://47.98.117.254/userscript/juxfe-algo-sync.user.js
// @connect      47.98.117.254
// @connect      www.luogu.com.cn
// @connect      qoj.ac
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// ==/UserScript==
"use strict";
(() => {
  // ../../packages/shared/src/constants.ts
  var DEFAULT_API_BASE = "https://47.98.117.254";
  var JUXFE_AUTH_ORIGIN = "https://47.98.117.254";
  var RISK_VERSION = "2026-12-04-v1";
  var LUOGU_SYNC_ENDPOINTS = {
    authorizeCode: "/api/user/plugin/luogu/authorize-code",
    token: "/api/user/plugin/luogu/token",
    claimCode: "/api/user/plugin/luogu/claim-code",
    authorizations: "/api/user/plugin/luogu/authorizations",
    revoke: "/api/user/plugin/luogu/revoke",
    start: "/api/core/spider/luogu-sync/start",
    status: "/api/core/spider/luogu-sync/status",
    page: "/api/core/spider/luogu-sync/page"
  };
  var STORAGE_KEYS = {
    authorization: "juxfe.luogu.authorization",
    pendingAuthorization: "juxfe.luogu.pending-authorization",
    startRequestId: "juxfe.luogu.start-request-id",
    activeSession: "juxfe.luogu.active-session",
    panelPosition: "juxfe.luogu.panel-position",
    autoSyncHours: "juxfe.luogu.auto-sync-hours",
    lastSuccessfulSyncAt: "juxfe.luogu.last-successful-sync-at",
    qojAuthorization: "juxfe.qoj.authorization",
    qojPendingAuthorization: "juxfe.qoj.pending-authorization",
    qojStartRequestId: "juxfe.qoj.start-request-id",
    qojActiveSession: "juxfe.qoj.active-session",
    qojLastSuccessfulSyncAt: "juxfe.qoj.last-successful-sync-at",
    qojPendingSync: "juxfe.qoj.pending-sync",
    sharedAuthorization: "juxfe.sync.authorization",
    migrationOldScriptWarned: "juxfe.migration.old-juxfe-warned"
  };
  function platformStorageKey(platform, kind) {
    if (platform === "QOJ") {
      return {
        authorization: STORAGE_KEYS.qojAuthorization,
        pendingAuthorization: STORAGE_KEYS.qojPendingAuthorization,
        startRequestId: STORAGE_KEYS.qojStartRequestId,
        activeSession: STORAGE_KEYS.qojActiveSession,
        lastSuccessfulSyncAt: STORAGE_KEYS.qojLastSuccessfulSyncAt
      }[kind];
    }
    return STORAGE_KEYS[kind];
  }

  // ../../packages/shared/src/adapters.ts
  // 消息判定（F7）：origin 精确 + state 匹配 + 字段合法即接受。
  // Tampermonkey 沙箱/弹窗复用场景下 event.source 可能不等于 popup，只作加分校验：
  // 相等时立即接受；不等时仍接受但记录（安全性由 state 随机 + origin 精确 + 授权码 2 分钟一次性 + PKCE 保证）。
  function evaluateAuthorizationMessage(options, event) {
    if (!event || typeof event !== "object") return { accept: false, sourceMatched: false, reason: "invalid_event" };
    const expectedOrigin = options.expectedOrigin ?? JUXFE_AUTH_ORIGIN;
    if (event.origin !== expectedOrigin) return { accept: false, sourceMatched: false, reason: "origin_mismatch" };
    if (!isAuthorizationMessage(event.data)) return { accept: false, sourceMatched: false, reason: "invalid_payload" };
    if (event.data.state !== options.expectedState) return { accept: false, sourceMatched: false, reason: "state_mismatch" };
    const sourceMatched = options.expectedSource === void 0 ? true : event.source === options.expectedSource;
    return { accept: true, sourceMatched, reason: "ok" };
  }
  function createAuthorizationMessageReceiver(options) {
    let handled = false;
    return (event) => {
      if (handled) return false;
      const verdict = evaluateAuthorizationMessage(options, event);
      if (!verdict.accept) return false;
      if (!verdict.sourceMatched) {
        console.warn("JUXFE Algo: 授权消息 event.source 与 popup 不一致，按 origin+state 接受", { origin: event.origin });
      }
      handled = true;
      options.accept(event.data);
      return true;
    };
  }
  function isAuthorizationMessage(value) {
    if (!value || typeof value !== "object") return false;
    const message = value;
    return message.type === "juxfe.sync.authorized" && typeof message.state === "string" && message.state.length > 0 && typeof message.code === "string" && message.code.length > 0;
  }

  // ../../packages/shared/src/crypto/pkce.ts
  var VERIFIER_BYTES = 32;
  function cryptoApi() {
    const value = globalThis.crypto;
    if (!value?.getRandomValues || !value.subtle) {
      throw new Error("Web Crypto is required");
    }
    return value;
  }
  function base64Url(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  }
  function randomToken() {
    const bytes = new Uint8Array(VERIFIER_BYTES);
    cryptoApi().getRandomValues(bytes);
    return base64Url(bytes);
  }
  function createRandomState() {
    return randomToken();
  }
  async function createPkce() {
    const verifier = randomToken();
    const digest = await cryptoApi().subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    return { verifier, challenge: base64Url(new Uint8Array(digest)) };
  }

  // ../../packages/shared/src/luogu/page-context.ts
  var SAFE_ERROR_MESSAGES = {
    LUOGU_LOGIN_REQUIRED: "\u8BF7\u5148\u767B\u5F55\u6D1B\u8C37",
    LUOGU_LAYOUT_CHANGED: "\u6D1B\u8C37\u9875\u9762\u7ED3\u6784\u5DF2\u53D8\u5316\uFF0C\u8BF7\u66F4\u65B0\u5DE5\u5177",
    LUOGU_PAGE_UNAVAILABLE: "\u6D1B\u8C37\u6682\u65F6\u65E0\u6CD5\u8BBF\u95EE\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    QOJ_LOGIN_REQUIRED: "\u8BF7\u5148\u767B\u5F55 QOJ",
    QOJ_LAYOUT_CHANGED: "QOJ \u9875\u9762\u7ED3\u6784\u5DF2\u53D8\u5316\uFF0C\u8BF7\u66F4\u65B0\u5DE5\u5177",
    QOJ_PAGE_UNAVAILABLE: "QOJ \u9875\u9762\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5728\u6D4F\u89C8\u5668\u5B8C\u6210\u9A8C\u8BC1\u540E\u7EE7\u7EED",
    QOJ_ACCOUNT_MISMATCH: "\u5F53\u524D QOJ \u8D26\u53F7\u4E0E\u540C\u6B65\u8D26\u53F7\u4E0D\u4E00\u81F4",
    QOJ_RECORDS_CHANGED: "QOJ \u8BB0\u5F55\u6B63\u5728\u53D8\u5316\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5"
  };
  var LuoguParseError = class extends Error {
    code;
    constructor(code) {
      super(code === "LUOGU_UID_MISMATCH" ? "\u5F53\u524D\u6D1B\u8C37\u8D26\u53F7\u4E0E\u7ED1\u5B9A\u8D26\u53F7\u4E0D\u4E00\u81F4" : SAFE_ERROR_MESSAGES[code]);
      this.name = "LuoguParseError";
      this.code = code;
    }
  };
  function parseCurrentLuoguUser(html) {
    const context = extractLuoguPageContext(html);
    const currentUser = findCurrentUser(context);
    const uid = numericUid(currentUser?.uid);
    if (!uid) throw new LuoguParseError("LUOGU_LOGIN_REQUIRED");
    return { uid };
  }
  function findCurrentUser(context) {
    const direct = asRecord(context.currentUser) ?? asRecord(context.user);
    if (direct) return direct;
    const data = asRecord(context.data);
    return data ? asRecord(data.currentUser) ?? asRecord(data.user) : void 0;
  }
  function extractLuoguPageContext(html) {
    if (looksLikeLoginPage(html)) throw new LuoguParseError("LUOGU_LOGIN_REQUIRED");
    const encoded = html.match(
      /window\._feInjection\s*=\s*JSON\.parse\(decodeURIComponent\("((?:\\.|[^"\\])*)"\)\)/s
    )?.[1];
    if (encoded) {
      try {
        return requireObject(JSON.parse(decodeURIComponent(encoded)));
      } catch {
        throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
      }
    }
    const lentille = html.match(
      /<script\b[^>]*\bid=["']lentille-context["'][^>]*>([\s\S]*?)<\/script\s*>/i
    )?.[1];
    if (lentille) {
      try {
        const parsed = requireObject(JSON.parse(lentille.trim()));
        const nested = asRecord(parsed.data);
        return nested ? { ...parsed, data: nested } : parsed;
      } catch {
        throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
      }
    }
    if (looksLikeRedirectPage(html)) throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
  }
  function asRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
  }
  function numericUid(value) {
    if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
    if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return value;
    return void 0;
  }
  function requireObject(value) {
    const result = asRecord(value);
    if (!result) throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    return result;
  }
  function looksLikeLoginPage(html) {
    return /<title[^>]*>[^<]*(?:登录|login)[^<]*<\/title>/i.test(html) || /<form\b[^>]*\baction=["'][^"']*\/auth\/login/i.test(html);
  }
  function looksLikeRedirectPage(html) {
    return /<meta\b[^>]*http-equiv=["']?refresh/i.test(html) || /(?:window\.)?location(?:\.href)?\s*=/.test(html);
  }

  // ../../packages/shared/src/luogu/normalize.ts
  function normalizeLuoguRecord(value, expectedUid) {
    const record = asRecord(value);
    const problem = asRecord(record?.problem);
    const user = asRecord(record?.user);
    if (!record || !problem || !user) throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    if (numericUid(user.uid) !== expectedUid) throw new LuoguParseError("LUOGU_UID_MISMATCH");
    const title = typeof problem.title === "string" ? problem.title : problem.name;
    const submitId = safeInteger(record.id, true);
    const submitTime = safeInteger(record.submitTime, true);
    const status = safeInteger(record.status, false, -1);
    const language = safeInteger(record.language, false);
    const difficulty = safeInteger(problem.difficulty, false);
    if (submitId === void 0 || submitTime === void 0 || status === void 0 || language === void 0 || difficulty === void 0 || !validStatus(status) || language < 1 || language > 34 || difficulty > 8 || typeof problem.pid !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(problem.pid) || typeof title !== "string" || new TextEncoder().encode(title).length > 512) {
      throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    }
    return {
      submitId: String(submitId),
      submitTime,
      status,
      language,
      problem: { pid: problem.pid, title, difficulty }
    };
  }
  function validStatus(status) {
    return status >= 0 && status <= 14 || status === -1 || status === 21 || status === 22 || status === 23;
  }
  function safeInteger(value, positive, minimum = 0) {
    if (!Number.isSafeInteger(value)) return void 0;
    const number = value;
    return positive ? number > 0 ? number : void 0 : number >= minimum ? number : void 0;
  }

  // ../../packages/shared/src/luogu/parse-record-page.ts
  var LUOGU_ORIGINS = /* @__PURE__ */ new Set(["https://www.luogu.com.cn", "https://luogu.com.cn"]);
  function parseLuoguRecordPage(html, options) {
    validateNavigation(options);
    const context = extractLuoguPageContext(html);
    const data = asRecord(context.data);
    const currentUid = numericUid(asRecord(context.currentUser)?.uid ?? asRecord(data?.currentUser)?.uid);
    if (isLoginContext(context)) throw new LuoguParseError("LUOGU_LOGIN_REQUIRED");
    if (currentUid && currentUid !== (options.loggedInUid ?? options.expectedUid)) {
      throw new LuoguParseError("LUOGU_UID_MISMATCH");
    }
    const currentData = asRecord(context.currentData);
    const recordsContainer = asRecord(currentData?.records) ?? asRecord(data?.records);
    const rawRecords = recordsContainer?.result;
    const perPage = safePositiveInteger(recordsContainer?.perPage);
    const remoteCount = safeNonNegativeInteger(recordsContainer?.count);
    if (!Array.isArray(rawRecords) || !perPage || remoteCount === void 0 || options.page < 1) {
      throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    }
    if (perPage > 20 || rawRecords.length > 20 || rawRecords.length > perPage || rawRecords.length === 0 && remoteCount > (options.page - 1) * perPage) {
      throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    }
    const records = rawRecords.map((record) => normalizeLuoguRecord(record, options.expectedUid));
    const ids = new Set(records.map((record) => record.submitId));
    if (ids.size !== records.length) throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    return { luoguUid: options.expectedUid, remoteCount, perPage, records };
  }
  function isLoginContext(context) {
    const data = asRecord(context.data);
    const error = asRecord(data?.error);
    const errorData = asRecord(data?.errorData) ?? asRecord(error?.errorData);
    return data?.needLogin === 1 || error?.needLogin === 1 || errorData?.needLogin === 1 || error?.errorType === "LuoguWeb\\Spilopelia\\Exception\\UserUnloginException";
  }
  function validateNavigation(options) {
    const requestedUrl = parseUrl(options.requestedUrl);
    const finalUrl = parseUrl(options.finalUrl);
    if (finalUrl.pathname.startsWith("/auth/login")) {
      throw new LuoguParseError("LUOGU_LOGIN_REQUIRED");
    }
    validateRecordUrl(requestedUrl, options);
    validateRecordUrl(finalUrl, options);
  }
  function parseUrl(value) {
    try {
      return new URL(value);
    } catch {
      throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    }
  }
  function validateRecordUrl(url, options) {
    const users = url.searchParams.getAll("user");
    const pages = url.searchParams.getAll("page");
    if (!LUOGU_ORIGINS.has(url.origin) || url.pathname !== "/record/list" || users.length !== 1 || users[0] !== options.expectedUid || pages.length !== 1 || pages[0] !== String(options.page)) {
      throw new LuoguParseError("LUOGU_LAYOUT_CHANGED");
    }
  }
  function safePositiveInteger(value) {
    return Number.isSafeInteger(value) && value > 0 ? value : void 0;
  }
  function safeNonNegativeInteger(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : void 0;
  }

  // ../../packages/shared/src/qoj/page-context.ts
  var USERNAME = /href=["'][^"']*\/user\/profile\/([A-Za-z0-9_]{1,64})["']/gi;
  function isQojChallenge(html) {
    return /Just a moment|cf-chl-|challenge-platform|cf-browser-verification|Attention Required/i.test(html);
  }
  function parseCurrentQojUser(html) {
    if (isQojChallenge(html)) throw new LuoguParseError("QOJ_PAGE_UNAVAILABLE");
    const logoutAt = html.search(/href=["'][^"']*\/logout(?:\?|["'])/i);
    if (logoutAt < 0) throw new LuoguParseError("QOJ_LOGIN_REQUIRED");
    const profiles = [...html.slice(0, logoutAt).matchAll(USERNAME)];
    const username = profiles.at(-1)?.[1];
    if (!username) throw new LuoguParseError("QOJ_LOGIN_REQUIRED");
    return { username };
  }

  // ../../packages/shared/src/qoj/parse-record-page.ts
  var QOJ_ORIGIN = "https://qoj.ac";
  function parseQojRecordPage(html, options) {
    validateUrl(options.requestedUrl, options.page, options.expectedUsername);
    validateUrl(options.finalUrl, options.page, options.expectedUsername);
    if (isQojChallenge(html)) throw new LuoguParseError("QOJ_PAGE_UNAVAILABLE");
    if (/\/login(?:\?|["'])/i.test(html) && !/\/logout(?:\?|["'])/i.test(html)) {
      throw new LuoguParseError("QOJ_LOGIN_REQUIRED");
    }
    const tbody = html.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1];
    if (!tbody) throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
    const rows = [...tbody.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    if (rows.length === 1 && isEmptyRow(rows[0]?.[1] ?? "")) {
      if (options.page !== 1) throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
      return {
        luoguUid: options.expectedUsername ?? "",
        remoteCount: 0,
        perPage: 1,
        records: [],
        platform: "QOJ",
        hasNext: false
      };
    }
    const records = [];
    for (const row of rows) {
      const rowHtml = row[1] ?? "";
      const cells = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
      if (cells.length < 9) throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
      const submitterIndex = cells.findIndex((cell) => /\/user\/profile\//i.test(cell[2] ?? ""));
      if (submitterIndex < 0) throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
      const submitter = profileUsername(cells[submitterIndex]?.[2] ?? "");
      if (!submitter) throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
      if (options.expectedUsername && submitter !== options.expectedUsername) {
        throw new LuoguParseError("QOJ_ACCOUNT_MISMATCH");
      }
      const submitId = rowHtml.match(/\/submission\/(\d+)/i)?.[1] ?? text(cells[0]?.[2] ?? "").replace(/^#/, "");
      if (!/^[1-9]\d*$/.test(submitId)) throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
      const problem = problemFromCell(cells[submitterIndex - 1]?.[2] ?? rowHtml);
      const verdict = text(cells[submitterIndex + 1]?.[2] ?? "");
      const languageName = text(cells[submitterIndex + 4]?.[2] ?? "");
      const submitTimeText = text(cells[submitterIndex + 6]?.[2] ?? "");
      if (!verdict || !languageName || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(submitTimeText)) {
        throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
      }
      records.push({
        submitId,
        submitTime: qojTimeToUnix(submitTimeText),
        submitTimeText,
        status: 0,
        language: 1,
        verdict,
        languageName,
        problem
      });
    }
    const hasNext = new RegExp(`(?:[?&]|&amp;)page=${options.page + 1}(?:[^0-9]|$)`, "i").test(html);
    return {
      luoguUid: options.expectedUsername ?? "",
      remoteCount: records.length,
      perPage: records.length,
      records,
      platform: "QOJ",
      hasNext
    };
  }
  function validateUrl(raw, page, expectedUsername) {
    let url;
    try {
      url = new URL(raw);
    } catch {
      throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
    }
    if (url.origin !== QOJ_ORIGIN || url.pathname !== "/submissions" || url.searchParams.get("page") !== String(page)) {
      throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
    }
    if (expectedUsername && url.searchParams.get("submitter") !== expectedUsername) {
      throw new LuoguParseError("QOJ_ACCOUNT_MISMATCH");
    }
  }
  function isEmptyRow(rowHtml) {
    const cells = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
    if (cells.length !== 1 || !/\scolspan\s*=\s*(?:"\d+"|'\d+'|\d+(?:\s|>))/i.test(cells[0]?.[0] ?? "")) return false;
    const value = text(cells[0]?.[2] ?? "");
    return value.toLowerCase() === "none" || value === "\u65E0";
  }
  function profileUsername(cellHtml) {
    const match = cellHtml.match(/\/user\/profile\/([A-Za-z0-9_]{1,64})/i);
    return match?.[1] ?? "";
  }
  function problemFromCell(cellHtml) {
    const link = cellHtml.match(/href=["'][^"']*\/problem\/(\d+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const pid = link?.[1] ?? "";
    const label = text(link?.[2] ?? cellHtml);
    if (!pid) throw new LuoguParseError("QOJ_LAYOUT_CHANGED");
    const title = label && label !== pid && label !== `#${pid}` ? label : `#${pid}`;
    return { pid, title, difficulty: 0 };
  }
  function text(value) {
    return value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  }
  function qojTimeToUnix(value) {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
    if (!match) return 0;
    const [, year, month, day, hour, minute, second] = match;
    return Math.floor(new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second)
    ).getTime() / 1e3);
  }

  // ../../packages/shared/src/sync/api.ts
  var SyncApiError = class extends Error {
    code;
    status;
    nextAvailableAt;
    retryAfterSeconds;
    constructor(status, body) {
      super(body.code);
      this.name = "SyncApiError";
      this.status = status;
      this.code = body.code;
      if (body.nextAvailableAt !== void 0) this.nextAvailableAt = body.nextAvailableAt;
      if (body.retryAfterSeconds !== void 0) this.retryAfterSeconds = body.retryAfterSeconds;
    }
  };
  var LuoguSyncApi = class {
    #transport;
    #apiBase;
    #sleep;
    constructor(transport, apiBase = DEFAULT_API_BASE, sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))) {
      this.#transport = transport;
      this.#apiBase = apiBase.replace(/\/$/, "");
      this.#sleep = sleep;
    }
    start(deviceToken, body) {
      return this.#send(LUOGU_SYNC_ENDPOINTS.start, "POST", {
        "X-Juxfe-Plugin-Token": deviceToken
      }, body, parseStartResponse);
    }
    status(sessionToken) {
      return this.#send(LUOGU_SYNC_ENDPOINTS.status, "GET", {
        "X-Juxfe-Sync-Session": sessionToken
      }, void 0, parseStatusResponse);
    }
    exchangeToken(body) {
      return this.#send(LUOGU_SYNC_ENDPOINTS.token, "POST", {}, body, parseTokenResponse, false);
    }
    // F9：轮询领取授权码（GM_xmlhttpRequest anonymous:true，无 Cookie、无自定义 Header，GET）。
    // 200 → code；404 → 还没生成/已领取/已过期（返回 null，继续轮询）；400 → state 非法（调用方停止轮询）；其他 → 退避重试。
    async claimCode(state) {
      const path = LUOGU_SYNC_ENDPOINTS.claimCode + "?state=" + encodeURIComponent(state);
      const request = { url: this.#apiBase + path, method: "GET", headers: {} };
      for (let attempt = 0; attempt < 2; attempt += 1) {
        let response;
        try {
          response = await this.#transport.request(request);
        } catch {
          if (attempt < 1) {
            await this.#sleep(500);
            continue;
          }
          throw new SyncApiError(0, { code: "NETWORK_ERROR" });
        }
        if (response.status === 200) {
          const body = response.body;
          const code = body && typeof body === "object" && typeof body.code === "string" ? body.code : "";
          if (!code) throw new SyncApiError(502, { code: "SYNC_RESPONSE_INVALID" });
          return code;
        }
        if (response.status === 404) return null;
        throw new SyncApiError(response.status, readApiError(response.body, "SYNC_UNAVAILABLE"));
      }
      throw new SyncApiError(0, { code: "NETWORK_ERROR" });
    }
    uploadPage(sessionToken, body) {
      return this.#send(LUOGU_SYNC_ENDPOINTS.page, "POST", {
        "X-Juxfe-Sync-Session": sessionToken
      }, body, parsePageResponse);
    }
    async #send(path, method, authorizationHeaders, body, parse, retry = true) {
      const headers = { Accept: "application/json", ...authorizationHeaders };
      const request = { url: `${this.#apiBase}${path}`, method, headers };
      if (body !== void 0) {
        headers["Content-Type"] = "application/json";
        request.body = JSON.stringify(body);
      }
      for (let attempt = 0; attempt < 3; attempt += 1) {
        let response;
        try {
          response = await this.#transport.request(request);
        } catch {
          if (retry && attempt < 2) {
            await this.#sleep(500 * (attempt + 1));
            continue;
          }
          throw new SyncApiError(0, { code: "NETWORK_ERROR" });
        }
        if (response.status < 200 || response.status >= 300) {
          const apiError = new SyncApiError(response.status, readApiError(response.body, "SYNC_UNAVAILABLE"));
          if (retry && attempt < 2 && (response.status === 408 || response.status >= 500) && apiError.code === "SYNC_UNAVAILABLE") {
            await this.#sleep(500 * (attempt + 1));
            continue;
          }
          throw apiError;
        }
        if (!parse) throw new SyncApiError(502, { code: "SYNC_RESPONSE_INVALID" });
        try {
          return parse(response.body);
        } catch (error) {
          if (error instanceof SyncApiError) throw error;
          throw new SyncApiError(502, { code: "SYNC_RESPONSE_INVALID" });
        }
      }
      throw new SyncApiError(0, { code: "NETWORK_ERROR" });
    }
  };
  function readApiError(value, fallback = "NETWORK_ERROR") {
    if (value && typeof value === "object") {
      const body = value;
      const nested = body.error && typeof body.error === "object" ? body.error : body;
      const metadata = nested.metadata && typeof nested.metadata === "object" && !Array.isArray(nested.metadata) ? nested.metadata : void 0;
      const candidate = typeof nested.reason === "string" ? nested.reason : typeof nested.code === "string" ? nested.code : typeof metadata?.code === "string" ? metadata.code : void 0;
      if (candidate && isSyncErrorCode(candidate)) {
        const nextAvailableAt = maybeNonNegativeInteger(nested.nextAvailableAt) ?? maybeNonNegativeInteger(metadata?.nextAvailableAt);
        const retryAfterSeconds = maybeNonNegativeInteger(nested.retryAfterSeconds) ?? maybeNonNegativeInteger(metadata?.retryAfterSeconds);
        return {
          code: candidate,
          ...nextAvailableAt !== void 0 ? { nextAvailableAt } : {},
          ...retryAfterSeconds !== void 0 ? { retryAfterSeconds } : {}
        };
      }
    }
    return { code: fallback };
  }
  var SYNC_ERROR_CODES = /* @__PURE__ */ new Set([
    "LUOGU_LOGIN_REQUIRED",
    "CONNECT_REQUIRED",
    "TOKEN_EXPIRED",
    "RISK_REACCEPT_REQUIRED",
    "LUOGU_UID_MISMATCH",
    "LUOGU_UID_ALREADY_BOUND",
    "SUBMIT_OWNER_CONFLICT",
    "SYNC_COOLDOWN",
    "SYNC_IN_PROGRESS",
    "SESSION_EXPIRED",
    "LUOGU_LAYOUT_CHANGED",
    "LUOGU_RECORDS_CHANGED",
    "LUOGU_BINDING_INVALID_REMOVED",
    "LUOGU_PAGE_UNAVAILABLE",
    "QOJ_LOGIN_REQUIRED",
    "QOJ_BINDING_REQUIRED",
    "QOJ_ACCOUNT_MISMATCH",
    "QOJ_SERVER_STALE",
    "QOJ_LAYOUT_CHANGED",
    "QOJ_PAGE_UNAVAILABLE",
    "QOJ_RECORDS_CHANGED",
    "SYNC_RESPONSE_INVALID",
    "WORKER_MESSAGE_ERROR",
    "SYNC_UNAVAILABLE",
    "NETWORK_ERROR"
  ]);
  function isSyncErrorCode(value) {
    return SYNC_ERROR_CODES.has(value);
  }
  function parseStartResponse(value) {
    const body = object(value);
    return {
      sessionId: nonEmptyString(body.sessionId),
      sessionToken: nonEmptyString(body.sessionToken),
      resumed: boolean(body.resumed),
      nextPage: positiveInteger(body.nextPage),
      pageDelayMs: positiveInteger(body.pageDelayMs),
      expiresAt: positiveInteger(body.expiresAt),
      nextAvailableAt: nonNegativeInteger(body.nextAvailableAt),
      ...typeof body.ojUid === "string" && body.ojUid !== "" ? { ojUid: body.ojUid } : {}
    };
  }
  function parseStatusResponse(value) {
    const body = object(value);
    const done = body.done === void 0 ? false : boolean(body.done);
    const connected = body.connected === void 0 ? false : boolean(body.connected);
    const completionReason = body.completionReason === void 0 ? "" : body.completionReason;
    // 后端 B3 的完成原因还有 page_limit（单会话页数/条数上限），同样要接受。
    if (completionReason !== "" && completionReason !== "checkpoint" && completionReason !== "remote_end" && completionReason !== "page_limit") {
      throw new Error("invalid response");
    }
    if (done && (!connected || completionReason === "")) throw new Error("invalid response");
    return {
      sessionId: nonEmptyString(body.sessionId),
      nextPage: positiveInteger(body.nextPage),
      inserted: nonNegativeInteger(body.inserted),
      processedPages: nonNegativeInteger(body.processedPages),
      totalPages: nonNegativeInteger(body.totalPages),
      expiresAt: positiveInteger(body.expiresAt),
      nextAvailableAt: nonNegativeInteger(body.nextAvailableAt),
      connected,
      done,
      completionReason,
      ...typeof body.ojUid === "string" && body.ojUid !== "" ? { ojUid: body.ojUid } : {}
    };
  }
  function parsePageResponse(value) {
    const body = object(value);
    const completionReason = body.completionReason;
    // 后端 B3 的完成原因还有 page_limit（单会话页数/条数上限），同样要接受。
    if (completionReason !== "" && completionReason !== "checkpoint" && completionReason !== "remote_end" && completionReason !== "page_limit") {
      throw new Error("invalid response");
    }
    return {
      connected: boolean(body.connected),
      done: boolean(body.done),
      completionReason,
      nextPage: positiveInteger(body.nextPage),
      // 后端 B3 返回 int32（重启次数），旧版脚本是 boolean；两种都接受。
      restart: typeof body.restart === "number" ? body.restart > 0 : boolean(body.restart),
      pageInserted: nonNegativeInteger(body.pageInserted),
      inserted: nonNegativeInteger(body.inserted),
      processedPages: nonNegativeInteger(body.processedPages),
      totalPages: nonNegativeInteger(body.totalPages),
      nextAvailableAt: nonNegativeInteger(body.nextAvailableAt)
    };
  }
  function parseTokenResponse(value) {
    const body = object(value);
    const authorizationId = body.authorizationId;
    if (!isUnsignedIntegerIdentifier(authorizationId)) {
      throw new Error("invalid response");
    }
    if (body.scope !== "oj.sync") throw new Error("invalid response");
    return {
      authorizationId,
      deviceToken: nonEmptyString(body.deviceToken),
      expiresAt: positiveInteger(body.expiresAt),
      scope: "oj.sync"
    };
  }
  function object(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid response");
    return value;
  }
  function nonEmptyString(value) {
    if (typeof value !== "string" || value.length === 0) throw new Error("invalid response");
    return value;
  }
  function boolean(value) {
    if (typeof value !== "boolean") throw new Error("invalid response");
    return value;
  }
  function positiveInteger(value) {
    const number = wireInteger(value);
    if (number <= 0) throw new Error("invalid response");
    return number;
  }
  function nonNegativeInteger(value) {
    const number = wireInteger(value);
    if (number < 0) throw new Error("invalid response");
    return number;
  }
  function maybeNonNegativeInteger(value) {
    try {
      return nonNegativeInteger(value);
    } catch {
      return void 0;
    }
  }
  function wireInteger(value) {
    if (typeof value === "number" && Number.isSafeInteger(value)) return value;
    if (typeof value === "string" && /^(?:0|[1-9]\d*)$/.test(value)) {
      const number = Number(value);
      if (Number.isSafeInteger(number)) return number;
    }
    throw new Error("invalid response");
  }
  function isUnsignedIntegerIdentifier(value) {
    return typeof value === "string" && /^[1-9]\d*$/.test(value) || typeof value === "number" && Number.isSafeInteger(value) && value > 0;
  }

  // ../../packages/shared/src/sync/machine.ts
  function createSyncState() {
    return { phase: "disconnected", nextPage: 1, inserted: 0, processedPages: 0, totalPages: 0 };
  }
  function reduceSyncState(state, event) {
    switch (event.type) {
      case "DISCONNECTED":
        return { ...createSyncState(), ...event.luoguUid ? { luoguUid: event.luoguUid } : {} };
      case "READY":
        return { ...createSyncState(), phase: "ready", luoguUid: event.luoguUid };
      case "START":
        return { ...state, phase: "starting", errorCode: void 0, nextAvailableAt: void 0 };
      case "STARTED":
        return {
          ...state,
          phase: "syncing",
          nextPage: event.nextPage,
          inserted: event.inserted,
          processedPages: event.processedPages ?? 0,
          totalPages: event.totalPages ?? 0,
          errorCode: void 0,
          nextAvailableAt: void 0
        };
      case "PROGRESS":
        return { ...state, phase: "syncing", ...event, errorCode: void 0, nextAvailableAt: void 0 };
      case "COMPLETED":
        return { ...state, phase: "completed", ...event, errorCode: void 0 };
      case "FAILED":
        if (event.code === "SYNC_COOLDOWN") {
          return { ...state, phase: "cooldown", errorCode: event.code, nextAvailableAt: event.nextAvailableAt };
        }
        return {
          ...state,
          phase: isRecoverable(event.code) ? "recoverable_error" : "blocking_error",
          errorCode: event.code,
          ...event.nextAvailableAt ? { nextAvailableAt: event.nextAvailableAt } : {}
        };
    }
  }
  function isRecoverable(code) {
    return code === "NETWORK_ERROR" || code === "LUOGU_PAGE_UNAVAILABLE" || code === "QOJ_PAGE_UNAVAILABLE" || code === "SYNC_RESPONSE_INVALID" || code === "WORKER_MESSAGE_ERROR" || code === "SYNC_UNAVAILABLE" || code === "LUOGU_RECORDS_CHANGED" || code === "QOJ_RECORDS_CHANGED" || code === "SESSION_EXPIRED" || code === "SYNC_IN_PROGRESS";
  }

  // ../../packages/shared/src/sync/runner.ts
  var systemClock = {
    now: () => Date.now(),
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
  };
  var QOJ_USERNAME = /^[A-Za-z0-9_]{1,64}$/;
  var LuoguSyncRunner = class {
    #adapter;
    #api;
    #onState;
    #confirmUidMismatch;
    #state = createSyncState();
    #prefetched;
    #expiredRestarted = false;
    constructor(adapter, options = {}) {
      this.#adapter = adapter;
      this.#api = new LuoguSyncApi(adapter.transport, options.apiBase);
      this.#clientVersion = options.clientVersion;
      if (options.platform) this.#adapter.platform = options.platform;
      this.#onState = options.onState;
      this.#confirmUidMismatch = options.confirmUidMismatch;
    }
    #clientVersion;
    get state() {
      return this.#state;
    }
    async initialize() {
      const session = await this.#adapter.storage.get(this.#storageKey("activeSession"));
      return session ? this.resume() : this.#prepareReady();
    }
    async #prepareReady() {
      try {
        const current = this.#adapter.getCurrentUserId ? { uid: await this.#adapter.getCurrentUserId() } : parseCurrentLuoguUser(await this.#adapter.luogu.getCurrentPageHtml());
        const authorization = await this.#authorization();
        if (!authorization) return this.#transition({ type: "DISCONNECTED", luoguUid: current.uid });
        if (this.#adapter.platform === "QOJ") return this.#transition({ type: "READY", luoguUid: current.uid || "QOJ" });
        if (this.#storedAccountConflicts(authorization.luoguUid, current.uid)) {
          return this.#transition({ type: "FAILED", code: "LUOGU_UID_MISMATCH" });
        }
        return this.#transition({ type: "READY", luoguUid: current.uid });
      } catch (error) {
        return this.#handleError(error);
      }
    }
    async start() {
      const stored = await this.#adapter.storage.get(this.#storageKey("activeSession"));
      if (stored) return this.resume();
      const authorization = await this.#authorization();
      if (!authorization) {
        const current = await this.#currentUserOrFallback("").catch(() => ({ uid: "" }));
        return this.#transition({ type: "DISCONNECTED", luoguUid: current.uid });
      }
      try {
        const current = await this.#currentUserOrFallback(authorization.luoguUid).catch(() => ({ uid: "" }));
        const platform = this.#adapter.platform ?? "LuoGu";
        const storedMatchesPlatform = /^[1-9]\d*$/.test(authorization.luoguUid);
        let ojUid = platform === "QOJ" ? current.uid || authorization.luoguUid : authorization.luoguUid;
        if (platform !== "QOJ" && storedMatchesPlatform && current.uid && current.uid !== authorization.luoguUid) {
          const confirmed = await this.#confirmUidMismatch?.(current.uid, authorization.luoguUid) ?? false;
          if (!confirmed) return this.#transition({ type: "READY", luoguUid: authorization.luoguUid });
        } else if (platform !== "QOJ" && current.uid) {
          ojUid = current.uid;
        }
        if (platform !== "QOJ" && !ojUid) return this.#transition({ type: "FAILED", code: "LUOGU_LOGIN_REQUIRED" });
        this.#transition({ type: "READY", luoguUid: platform === "QOJ" ? "QOJ" : ojUid });
        this.#transition({ type: "START" });
        const requestId = await this.#startRequestId();
        const versions = this.#clientVersion ? [this.#clientVersion] : authorization.clientVersion ? [authorization.clientVersion] : ["0.1.0", "0.1.1"];
        let started;
        for (const clientVersion of versions) {
          try {
            started = await this.#api.start(authorization.deviceToken, {
              clientKind: this.#adapter.kind,
              clientVersion,
              requestId,
              platform,
              ojUid
            });
            break;
          } catch (error) {
            if (!(error instanceof SyncApiError) || error.code !== "CONNECT_REQUIRED" || clientVersion === versions.at(-1)) {
              throw error;
            }
          }
        }
        if (!started) throw new SyncApiError(0, { code: "CONNECT_REQUIRED" });
        if (platform === "QOJ") {
          if (started.ojUid) {
            ojUid = started.ojUid;
          } else if (!QOJ_USERNAME.test(ojUid) || /^[1-9]\d*$/.test(ojUid)) {
            return this.#transition({ type: "FAILED", code: "QOJ_BINDING_REQUIRED" });
          }
        }
        const session = toActiveSession(
          started,
          ojUid,
          (this.#adapter.clock ?? systemClock).now()
        );
        session.loggedInLuoguUid = platform === "QOJ" ? ojUid : current.uid;
        await this.#saveSession(session);
        this.#transition({
          type: "STARTED",
          nextPage: session.nextPage,
          inserted: session.inserted,
          processedPages: session.processedPages,
          totalPages: session.totalPages
        });
        return await this.#runPages(session);
      } catch (error) {
        return this.#handleError(error);
      }
    }
    async resume() {
      const session = await this.#adapter.storage.get(this.#storageKey("activeSession"));
      if (!session) return this.#prepareReady();
      try {
        if (this.#adapter.platform !== "QOJ") {
          const current = await this.#currentUserOrFallback(session.loggedInLuoguUid ?? session.luoguUid);
          if (current.uid !== (session.loggedInLuoguUid ?? session.luoguUid)) throw new LuoguParseError("LUOGU_UID_MISMATCH");
        }
        const status = await this.#api.status(session.sessionToken);
        const restored = mergeStatus(session, status);
        if (status.done) {
          await this.#completeSession();
          return this.#transition({
            type: "COMPLETED",
            inserted: status.inserted,
            processedPages: status.processedPages,
            totalPages: status.totalPages,
            nextAvailableAt: status.nextAvailableAt
          });
        }
        await this.#saveSession(restored);
        this.#transition({
          type: "STARTED",
          nextPage: restored.nextPage,
          inserted: restored.inserted,
          processedPages: restored.processedPages,
          totalPages: restored.totalPages
        });
        return await this.#runPages(restored);
      } catch (error) {
        if (error instanceof SyncApiError && error.code === "SESSION_EXPIRED") {
          await this.#clearSession();
          if (!this.#expiredRestarted) {
            this.#expiredRestarted = true;
            return this.start();
          }
        }
        return this.#handleError(error);
      }
    }
    async #runPages(initial) {
      let session = initial;
      try {
        while (true) {
          await this.#waitUntil(session.nextPageNotBefore);
          const response = await this.#readRecordPage(session.luoguUid, session.nextPage);
          const page = (this.#adapter.parseRecordPage ?? parseLuoguRecordPage)(response.html, {
            expectedUid: session.luoguUid,
            ...session.loggedInLuoguUid ? { loggedInUid: session.loggedInLuoguUid } : {},
            page: session.nextPage,
            requestedUrl: response.requestedUrl,
            finalUrl: response.finalUrl
          });
          session = {
            ...session,
            nextPageNotBefore: (this.#adapter.clock ?? systemClock).now() + session.pageDelayMs
          };
          await this.#saveSession(session);
          const uploaded = await this.#api.uploadPage(session.sessionToken, {
            ...page,
            // 后端 B3 契约要求 ojUid；parser 里叫 luoguUid，这里显式映射（QOJ 同样适用）。
            ojUid: page.luoguUid,
            page: session.nextPage,
            platform: this.#adapter.platform ?? "LuoGu"
          });
          session = {
            ...session,
            nextPage: uploaded.nextPage,
            inserted: uploaded.inserted,
            processedPages: uploaded.processedPages,
            totalPages: uploaded.totalPages,
            nextAvailableAt: uploaded.nextAvailableAt
          };
          if (uploaded.done) {
            await this.#completeSession();
            return this.#transition({
              type: "COMPLETED",
              inserted: uploaded.inserted,
              processedPages: uploaded.processedPages,
              totalPages: uploaded.totalPages,
              nextAvailableAt: uploaded.nextAvailableAt
            });
          }
          await this.#saveSession(session);
          this.#transition({
            type: "PROGRESS",
            nextPage: session.nextPage,
            inserted: session.inserted,
            processedPages: session.processedPages,
            totalPages: session.totalPages
          });
        }
      } catch (error) {
        await this.#saveSession(session);
        return this.#handleError(error);
      }
    }
    #transition(event) {
      this.#state = reduceSyncState(this.#state, event);
      this.#onState?.(this.#state);
      return this.#state;
    }
    #handleError(error) {
      if (error instanceof SyncApiError) {
        const code = this.#codeForPlatform(error.code);
        if (code === "QOJ_SERVER_STALE") void this.#clearSession();
        return this.#transition({
          type: "FAILED",
          code,
          ...error.nextAvailableAt ? { nextAvailableAt: error.nextAvailableAt } : {}
        });
      }
      if (error instanceof LuoguParseError) {
        return this.#transition({ type: "FAILED", code: this.#codeForPlatform(error.code) });
      }
      return this.#transition({ type: "FAILED", code: "NETWORK_ERROR" });
    }
    #codeForPlatform(code) {
      return code;
    }
    async #authorization() {
      const shared = await this.#adapter.storage.get(STORAGE_KEYS.sharedAuthorization);
      if (shared?.deviceToken) return shared;
      const own = await this.#adapter.storage.get(this.#storageKey("authorization"));
      if (own?.deviceToken) return own;
      const other = this.#adapter.platform === "QOJ" ? "LuoGu" : "QOJ";
      return this.#adapter.storage.get(platformStorageKey(other, "authorization"));
    }
    #storedAccountConflicts(storedUid, currentUid) {
      if (!storedUid || !currentUid || storedUid === currentUid) return false;
      const numeric = /^[1-9]\d*$/;
      return numeric.test(storedUid) === numeric.test(currentUid);
    }
    async #readRecordPage(uid, page) {
      if (this.#prefetched?.uid === uid && this.#prefetched.page === page) {
        const cached = this.#prefetched.response;
        this.#prefetched = void 0;
        return cached;
      }
      return this.#adapter.luogu.fetchRecordPage(uid, page);
    }
    #storageKey(kind) {
      return platformStorageKey(this.#adapter.platform, kind);
    }
    async #currentUserOrFallback(fallbackUid) {
      if (this.#adapter.getCurrentUserId) return { uid: await this.#adapter.getCurrentUserId() };
      try {
        return parseCurrentLuoguUser(await this.#adapter.luogu.getCurrentPageHtml());
      } catch (error) {
        if (error instanceof LuoguParseError && error.code === "LUOGU_LOGIN_REQUIRED") {
          return { uid: fallbackUid };
        }
        throw error;
      }
    }
    #saveSession(session) {
      return this.#adapter.storage.set(this.#storageKey("activeSession"), session);
    }
    async #startRequestId() {
      const stored = await this.#adapter.storage.get(this.#storageKey("startRequestId"));
      if (stored) return stored;
      const created = createRandomState();
      await this.#adapter.storage.set(this.#storageKey("startRequestId"), created);
      return created;
    }
    async #clearSession() {
      await this.#adapter.storage.remove(this.#storageKey("activeSession"));
    }
    async #completeSession() {
      await this.#adapter.storage.set(
        this.#storageKey("lastSuccessfulSyncAt"),
        (this.#adapter.clock ?? systemClock).now()
      );
      await Promise.all([
        this.#adapter.storage.remove(this.#storageKey("activeSession")),
        this.#adapter.storage.remove(this.#storageKey("startRequestId"))
      ]);
    }
    async #waitUntil(timestamp) {
      const clock = this.#adapter.clock ?? systemClock;
      const remaining = timestamp - clock.now();
      if (remaining > 0) await clock.sleep(remaining);
    }
  };
  function toActiveSession(response, fallbackUid, now) {
    return {
      sessionId: response.sessionId,
      sessionToken: response.sessionToken,
      luoguUid: fallbackUid,
      nextPage: response.nextPage,
      pageDelayMs: response.pageDelayMs,
      inserted: response.inserted ?? 0,
      processedPages: response.processedPages ?? 0,
      totalPages: response.totalPages ?? 0,
      expiresAt: response.expiresAt,
      nextAvailableAt: response.nextAvailableAt,
      nextPageNotBefore: now
    };
  }
  function mergeStatus(session, status) {
    return {
      ...session,
      ...status,
      // The server knows the bound account; adopt it so a stale local uid (for
      // example a Luogu id kept by a shared device token) cannot cause a mismatch.
      luoguUid: status.ojUid ?? session.luoguUid,
      pageDelayMs: session.pageDelayMs,
      sessionToken: session.sessionToken,
      nextPageNotBefore: session.nextPageNotBefore
    };
  }

  // ../../packages/shared/src/sync/settings.ts
  var DEFAULT_AUTO_SYNC_HOURS = 6;
  var HOUR_IN_MILLISECONDS = 60 * 60 * 1e3;
  function normalizeAutoSyncHours(value) {
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 12) {
      return value;
    }
    return DEFAULT_AUTO_SYNC_HOURS;
  }
  function shouldAutoSync({
    hours,
    lastSuccessfulSyncAt,
    now
  }) {
    if (hours === 0) {
      return false;
    }
    if (lastSuccessfulSyncAt === void 0) {
      return true;
    }
    return now - lastSuccessfulSyncAt >= hours * HOUR_IN_MILLISECONDS;
  }

  // ../../packages/shared/src/ui/styles.ts
  var FLOATING_PANEL_STYLES = `
:host { all: initial; color-scheme: light dark; }
.root { position: fixed; left: 0; top: 0; z-index: 2147483000; font: 14px/1.45 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18212f; touch-action: none; }
.root.is-snapping { transition: transform 140ms cubic-bezier(.23,1,.32,1); }
button { font: inherit; cursor: pointer; border: 0; }
.capsule { box-sizing: border-box; display: flex; min-width: 40px; min-height: 96px; flex-direction: column; align-items: center; justify-content: center; gap: 9px; padding: 12px 9px; color: white; background: #2563eb; box-shadow: 0 8px 24px rgb(15 23 42 / 20%); white-space: nowrap; transition: transform 120ms cubic-bezier(.23,1,.32,1), opacity 120ms ease; }
.capsule[hidden] { display: none; }
.root[data-side="left"] .capsule { border-radius: 0 14px 14px 0; }
.root[data-side="right"] .capsule { border-radius: 14px 0 0 14px; }
.capsule:active { transform: scale(.97); }
.capsule-label { writing-mode: vertical-rl; letter-spacing: .04em; }
.capsule-status { box-sizing: border-box; width: 12px; height: 12px; flex: none; border: 2px solid rgb(255 255 255 / 58%); border-radius: 50%; background: rgb(255 255 255 / 92%); }
.capsule-status[data-state="disconnected"] { border-style: solid; background: transparent; }
.capsule-status[data-state="ready"] { border-radius: 3px; background: white; }
.capsule-status[data-state="completed"] { border-radius: 50% 50% 3px 50%; background: white; transform: rotate(45deg); }
.capsule-status[data-state="cooldown"] { border-style: dashed; background: transparent; }
.capsule-status[data-state="recoverable-error"] { border-radius: 2px; background: transparent; transform: rotate(45deg); }
.capsule-status[data-state="blocking-error"] { border-width: 3px 2px 2px; border-radius: 2px 2px 50% 50%; background: transparent; }
.capsule-status[data-active="true"] { border-color: rgb(255 255 255 / 38%); border-top-color: white; border-radius: 50%; background: transparent; animation: juxfe-spin 700ms linear infinite; }
@keyframes juxfe-spin { to { transform: rotate(360deg); } }
.card { box-sizing: border-box; position: absolute; top: 0; width: min(300px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow-y: auto; padding: 16px; border: 1px solid rgb(148 163 184 / 35%); border-radius: 14px; background: rgb(255 255 255 / 96%); box-shadow: 0 18px 50px rgb(15 23 42 / 22%); backdrop-filter: blur(14px); opacity: 0; transition: opacity 180ms cubic-bezier(.23,1,.32,1), transform 180ms cubic-bezier(.23,1,.32,1); }
.root[data-side="left"] .card { left: 12px; transform: translate(-6px, var(--juxfe-card-offset-y, 0px)) scale(.96); transform-origin: top left; }
.root[data-side="right"] .card { right: 12px; transform: translate(6px, var(--juxfe-card-offset-y, 0px)) scale(.96); transform-origin: top right; }
.root .card.is-visible { opacity: 1; transform: translate(0, var(--juxfe-card-offset-y, 0px)) scale(1); }
.root[data-side="left"] .card.is-closing { opacity: 0; transform: translate(-6px, var(--juxfe-card-offset-y, 0px)) scale(.96); }
.root[data-side="right"] .card.is-closing { opacity: 0; transform: translate(6px, var(--juxfe-card-offset-y, 0px)) scale(.96); }
.card[hidden] { display: none; }
.heading { margin: 0 0 8px; font-weight: 700; }
.status { min-height: 42px; margin: 0 0 4px; color: #475569; }
.last-sync { margin: 0 0 12px; font-size: 12px; color: #64748b; }
.last-sync[hidden] { display: none; }
.progress { display: block; width: 100%; height: 6px; margin: -4px 0 12px; accent-color: #2563eb; }
.progress[hidden] { display: none; }
.settings { display: flex; flex-direction: column; gap: 4px; margin: 0 0 12px; }
.settings-label { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #475569; }
.settings-select { min-width: 92px; padding: 5px 7px; border: 1px solid rgb(148 163 184 / 45%); border-radius: 7px; background: transparent; color: inherit; }
.actions { display: flex; gap: 8px; justify-content: flex-end; }
.action { border-radius: 9px; padding: 8px 12px; background: #2563eb; color: white; }
.close { background: transparent; color: #475569; }
@media (max-width: 480px) { .card { width: min(300px, calc(100vw - 24px)); } }
@media (prefers-reduced-motion: reduce) { .root.is-snapping { transition: none; } .card { transition: opacity 100ms ease; } .capsule { transition: opacity 100ms ease; } .capsule:active { transform: none; } .capsule-status[data-active="true"] { animation: none; } }
@media (prefers-color-scheme: dark) { .card { color: #f8fafc; background: rgb(15 23 42 / 96%); } .status, .last-sync, .close { color: #cbd5e1; } }
`;

  // ../../packages/shared/src/ui/floating-panel.ts
  var CAPSULE_CSS_WIDTH = 40;
  var CAPSULE_CSS_HEIGHT = 96;
  var ERROR_COPY = {
    LUOGU_LOGIN_REQUIRED: "\u8BF7\u5148\u767B\u5F55\u6D1B\u8C37",
    CONNECT_REQUIRED: "\u8BF7\u91CD\u65B0\u8FDE\u63A5 JUXFE Algo",
    TOKEN_EXPIRED: "\u8FDE\u63A5\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5 JUXFE Algo",
    RISK_REACCEPT_REQUIRED: "\u8BF7\u5728 JUXFE Algo \u786E\u8BA4\u540C\u6B65\u98CE\u9669\u540E\u91CD\u8BD5",
    LUOGU_UID_MISMATCH: "\u5F53\u524D\u767B\u5F55\u8D26\u53F7\u4E0E JUXFE Algo \u7ED1\u5B9A\u4E0D\u4E00\u81F4\uFF0C\u540C\u6B65\u65F6\u5C06\u4EE5 JUXFE Algo \u7ED1\u5B9A\u4E3A\u51C6",
    LUOGU_UID_ALREADY_BOUND: "\u8BE5\u6D1B\u8C37\u8D26\u53F7\u5DF2\u88AB\u4F7F\u7528\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458",
    SUBMIT_OWNER_CONFLICT: "\u63D0\u4EA4\u5F52\u5C5E\u51B2\u7A81\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458",
    SYNC_COOLDOWN: "\u8BF7\u7A0D\u540E\u518D\u540C\u6B65",
    SYNC_IN_PROGRESS: "\u540C\u6B65\u6B63\u5728\u542F\u52A8\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    SESSION_EXPIRED: "\u540C\u6B65\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u7A0D\u540E\u91CD\u65B0\u5F00\u59CB",
    LUOGU_LAYOUT_CHANGED: "\u8BF7\u66F4\u65B0 JUXFE Algo \u540C\u6B65\u63D2\u4EF6",
    LUOGU_RECORDS_CHANGED: "\u8BB0\u5F55\u6B63\u5728\u53D8\u5316\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    LUOGU_BINDING_INVALID_REMOVED: "\u539F\u6D1B\u8C37\u7ED1\u5B9A\u65E0\u6548\uFF0C\u76F8\u5173\u6570\u636E\u5DF2\u6E05\u7406\uFF0C\u8BF7\u91CD\u65B0\u7ED1\u5B9A",
    LUOGU_PAGE_UNAVAILABLE: "\u6D1B\u8C37\u6682\u65F6\u65E0\u6CD5\u8BBF\u95EE\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    QOJ_LOGIN_REQUIRED: "\u8BF7\u5148\u767B\u5F55 QOJ",
    QOJ_BINDING_REQUIRED: "\u8BF7\u5148\u5728 JUXFE Algo \u7ED1\u5B9A QOJ \u8D26\u53F7",
    QOJ_ACCOUNT_MISMATCH: "\u5F53\u524D QOJ \u8D26\u53F7\u4E0E\u540C\u6B65\u8D26\u53F7\u4E0D\u4E00\u81F4",
    QOJ_SERVER_STALE: "\u540C\u6B65\u670D\u52A1\u8FD8\u4E0D\u80FD\u5199\u5165 QOJ \u8BB0\u5F55",
    QOJ_LAYOUT_CHANGED: "\u8BF7\u66F4\u65B0 JUXFE Algo \u540C\u6B65\u63D2\u4EF6",
    QOJ_PAGE_UNAVAILABLE: "QOJ \u9875\u9762\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5728\u6D4F\u89C8\u5668\u5B8C\u6210\u9A8C\u8BC1\u540E\u7EE7\u7EED",
    QOJ_RECORDS_CHANGED: "QOJ \u8BB0\u5F55\u6B63\u5728\u53D8\u5316\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    SYNC_RESPONSE_INVALID: "\u540C\u6B65\u670D\u52A1\u8FD4\u56DE\u5F02\u5E38\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    WORKER_MESSAGE_ERROR: "\u540C\u6B65\u63D2\u4EF6\u6682\u65F6\u65E0\u6CD5\u54CD\u5E94\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5",
    SYNC_UNAVAILABLE: "\u540C\u6B65\u670D\u52A1\u6682\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    NETWORK_ERROR: "\u7F51\u7EDC\u4E2D\u65AD\uFF0C\u8BF7\u91CD\u8BD5"
  };
  function mountFloatingPanel(options) {
    const host = options.document.createElement("div");
    host.dataset.juxfeLuoguSync = "";
    const shadowRoot = host.attachShadow({ mode: "open" });
    const style = options.document.createElement("style");
    style.textContent = FLOATING_PANEL_STYLES;
    shadowRoot.append(style);
    const root = element(options.document, "div", "root");
    host.dataset.side = "right";
    root.dataset.side = "right";
    const capsule = button(options.document, "", "capsule");
    const capsuleLabel = element(options.document, "span", "capsule-label", "JUXFE Algo \u540C\u6B65");
    const capsuleStatus = element(options.document, "span", "capsule-status");
    capsuleStatus.setAttribute("aria-hidden", "true");
    capsule.append(capsuleLabel, capsuleStatus);
    capsule.setAttribute("aria-expanded", "false");
    const card = element(options.document, "section", "card");
    card.hidden = true;
    card.setAttribute("aria-label", "JUXFE Algo \u540C\u6B65\u63D2\u4EF6");
    const heading = element(options.document, "h2", "heading", "JUXFE Algo \u540C\u6B65\u63D2\u4EF6");
    const status = element(options.document, "p", "status");
    status.setAttribute("aria-live", "polite");
    const lastSync = element(options.document, "p", "last-sync");
    lastSync.hidden = true;
    const progress = options.document.createElement("progress");
    progress.className = "progress";
    progress.setAttribute("aria-label", "\u540C\u6B65\u8FDB\u5EA6");
    progress.hidden = true;
    const settings = element(options.document, "div", "settings");
    const settingsLabel = element(options.document, "label", "settings-label", "\u81EA\u52A8\u540C\u6B65");
    const autoSyncHours = options.document.createElement("select");
    autoSyncHours.className = "settings-select";
    autoSyncHours.dataset.setting = "auto-sync-hours";
    autoSyncHours.setAttribute("aria-label", "\u81EA\u52A8\u540C\u6B65\u95F4\u9694");
    for (let hours = 0; hours <= 12; hours += 1) {
      const option = options.document.createElement("option");
      option.value = String(hours);
      option.textContent = hours === 0 ? "\u5173\u95ED" : `${hours} \u5C0F\u65F6`;
      autoSyncHours.append(option);
    }
    autoSyncHours.value = String(DEFAULT_AUTO_SYNC_HOURS);
    settingsLabel.append(autoSyncHours);
    settings.append(settingsLabel);
    const actions = element(options.document, "div", "actions");
    const primary = button(options.document, "\u8FDE\u63A5 JUXFE Algo", "action");
    primary.dataset.action = "connect";
    const checkUpdate = button(options.document, "\u68C0\u67E5\u66F4\u65B0", "close");
    checkUpdate.dataset.action = "check-update";
    const close = button(options.document, "\u6536\u8D77", "close");
    close.dataset.action = "close";
    actions.append(close, checkUpdate, primary);
    card.append(heading, status, lastSync, progress, settings, actions);
    root.append(capsule, card);
    shadowRoot.append(root);
    options.document.body.append(host);
    let state = createSyncState();
    const now = options.now ?? Date.now;
    let cooldownTimer;
    let autoCollapseTimer;
    let cardAnimationTimer;
    let snapTimer;
    let relativeTimeTimer;
    const viewport = () => options.viewport ?? {
      width: options.document.defaultView?.innerWidth ?? 1024,
      height: options.document.defaultView?.innerHeight ?? 768
    };
    let currentPosition = { side: "right", offsetY: 0 };
    let hasExplicitPosition = false;
    const capsuleSize = () => {
      const rect = capsule.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return { width: rect.width, height: rect.height };
      const styles = options.document.defaultView?.getComputedStyle(capsule);
      return {
        width: Number.parseFloat(styles?.width ?? "0") || capsule.offsetWidth || CAPSULE_CSS_WIDTH,
        height: Number.parseFloat(styles?.height ?? "0") || capsule.offsetHeight || CAPSULE_CSS_HEIGHT
      };
    };
    const setPosition = (position) => {
      const size = viewport();
      const capsuleDimensions = capsuleSize();
      const offsetY = clamp(position.offsetY, 0, Math.max(0, size.height - capsuleDimensions.height));
      host.dataset.side = position.side;
      host.style.setProperty("--juxfe-offset-y", `${offsetY}px`);
      root.dataset.side = position.side;
      root.style.setProperty("--juxfe-offset-y", `${offsetY}px`);
      root.style.transform = restingTransform(position.side, offsetY, size.width, capsuleDimensions.width);
      currentPosition = { side: position.side, offsetY };
      hasExplicitPosition = true;
      return currentPosition;
    };
    const handleResize = () => {
      if (hasExplicitPosition) setPosition(currentPosition);
      if (!card.hidden) keepCardInViewport();
    };
    setPosition({ side: "right", offsetY: viewport().height * 0.44 });
    options.document.defaultView?.addEventListener("resize", handleResize);
    let hasDragged = false;
    if (options.position) {
      void Promise.resolve(options.position.get()).then((saved) => {
        if (hasDragged) return;
        if (isPanelPosition(saved)) {
          setPosition(saved);
        } else if (isLegacyPanelPosition(saved)) {
          const size = viewport();
          const dimensions = capsuleSize();
          const migrated = setPosition({
            side: saved.right + dimensions.width / 2 >= size.width / 2 ? "left" : "right",
            offsetY: size.height - saved.bottom - dimensions.height
          });
          void options.position?.set(migrated);
        }
      });
    }
    let drag;
    let suppressClick = false;
    capsule.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const size = viewport();
      const rect = capsule.getBoundingClientRect();
      drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startLeft: rect.left,
        startTop: rect.top,
        width: rect.width || capsuleSize().width,
        last: currentPosition,
        lastLeft: rect.left,
        lastTop: rect.top,
        moved: false
      };
      capsule.setPointerCapture?.(event.pointerId);
    });
    capsule.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      drag.moved ||= Math.abs(dx) > 4 || Math.abs(dy) > 4;
      const size = viewport();
      drag.lastLeft = clamp(drag.startLeft + dx, 0, Math.max(0, size.width - drag.width));
      drag.lastTop = clamp(drag.startTop + dy, 0, Math.max(0, size.height - capsuleSize().height));
      drag.last = {
        side: drag.lastLeft + drag.width / 2 < size.width / 2 ? "left" : "right",
        offsetY: drag.lastTop
      };
      root.dataset.dragging = "true";
      root.style.transform = `translate3d(${drag.lastLeft}px, ${drag.lastTop}px, 0)`;
    });
    const clearDrag = () => {
      delete root.dataset.dragging;
      drag = void 0;
    };
    const cancelDrag = () => {
      if (!drag) return;
      clearDrag();
      setPosition(currentPosition);
    };
    capsule.addEventListener("pointerup", (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const moved = drag.moved;
      let position = drag.last;
      if (moved) {
        root.classList.add("is-snapping");
        position = setPosition(position);
        if (snapTimer !== void 0) clearTimeout(snapTimer);
        snapTimer = setTimeout(() => {
          root.classList.remove("is-snapping");
          snapTimer = void 0;
        }, 140);
      }
      if (moved && options.position) {
        hasDragged = true;
        void options.position.set(position);
      }
      suppressClick = moved;
      clearDrag();
    });
    capsule.addEventListener("pointercancel", cancelDrag);
    capsule.addEventListener("lostpointercapture", cancelDrag);
    capsule.addEventListener("click", (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopImmediatePropagation();
        suppressClick = false;
      }
    }, true);
    const toggle = (open = card.hidden) => {
      if (cardAnimationTimer !== void 0) {
        clearTimeout(cardAnimationTimer);
        cardAnimationTimer = void 0;
      }
      if (open) {
        card.hidden = false;
        card.classList.remove("is-closing");
        keepCardInViewport();
        window.setTimeout(() => card.classList.add("is-visible"), 0);
      } else {
        card.classList.remove("is-visible");
        card.classList.add("is-closing");
        cardAnimationTimer = setTimeout(() => {
          card.hidden = true;
          card.classList.remove("is-closing");
          cardAnimationTimer = void 0;
        }, 180);
      }
      capsule.hidden = open;
      capsule.setAttribute("aria-expanded", String(open));
      if (open) primary.focus();
      else capsule.focus();
    };
    capsule.addEventListener("click", () => toggle(true));
    close.addEventListener("click", () => toggle(false));
    capsule.addEventListener("keydown", (event) => handleToggleKey(event, () => toggle(true)));
    close.addEventListener("keydown", (event) => handleToggleKey(event, () => toggle(false)));
    primary.addEventListener("click", () => {
      if (primary.dataset.action === "connect") options.onConnect?.();
      if (primary.dataset.action === "sync") options.onSync?.();
    });
    checkUpdate.addEventListener("click", () => {
      if (!options.onCheckUpdate || checkUpdate.disabled) return;
      checkUpdate.disabled = true;
      checkUpdate.textContent = "\u68C0\u67E5\u4E2D";
      void options.onCheckUpdate().then(
        (message) => {
          status.textContent = message;
        },
        () => {
          status.textContent = "\u68C0\u67E5\u66F4\u65B0\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5";
        }
      ).finally(() => {
        checkUpdate.disabled = false;
        checkUpdate.textContent = "\u68C0\u67E5\u66F4\u65B0";
      });
    });
    const panelSettings = options.settings ?? { get: () => void 0, set: () => void 0 };
    let settingChanged = false;
    autoSyncHours.addEventListener("change", () => {
      settingChanged = true;
      void panelSettings.set(STORAGE_KEYS.autoSyncHours, Number(autoSyncHours.value));
    });
    void Promise.resolve(panelSettings.get(STORAGE_KEYS.autoSyncHours)).then((stored) => {
      if (!settingChanged) autoSyncHours.value = String(normalizeAutoSyncHours(stored));
    });
    let destroyed = false;
    let completedSinceMount = false;
    let lastSuccessfulSyncAt;
    const renderLastSync = () => {
      if (lastSuccessfulSyncAt === void 0) return;
      lastSync.textContent = `\u4E0A\u6B21\u540C\u6B65 ${formatRelativeTime(lastSuccessfulSyncAt, now())}`;
      lastSync.hidden = false;
    };
    const startRelativeTimeTimer = () => {
      if (relativeTimeTimer !== void 0) clearInterval(relativeTimeTimer);
      relativeTimeTimer = setInterval(renderLastSync, 6e4);
    };
    void Promise.resolve(panelSettings.get(STORAGE_KEYS.lastSuccessfulSyncAt)).then((stored) => {
      if (destroyed || completedSinceMount || typeof stored !== "number" || !Number.isFinite(stored)) return;
      lastSuccessfulSyncAt = stored;
      renderLastSync();
      startRelativeTimeTimer();
    });
    const update = (next) => {
      const enteredCompleted = state.phase !== "completed" && next.phase === "completed";
      state = next;
      if (cooldownTimer !== void 0) {
        clearInterval(cooldownTimer);
        cooldownTimer = void 0;
      }
      if (autoCollapseTimer !== void 0) {
        clearTimeout(autoCollapseTimer);
        autoCollapseTimer = void 0;
      }
      const render = () => {
        const currentTime = now();
        const determinate = Number.isFinite(state.processedPages) && Number.isFinite(state.totalPages) && state.totalPages > 0 && state.processedPages >= 0;
        status.textContent = statusText(state, currentTime, options.accountLabel ?? "\u6D1B\u8C37 UID");
        const capsuleState = capsuleStateDetails(state);
        capsuleStatus.dataset.state = capsuleState.token;
        capsuleStatus.dataset.active = String(capsuleState.active);
        capsule.setAttribute("aria-label", `JUXFE Algo \u540C\u6B65\uFF0C${capsuleState.label}`);
        progress.hidden = state.phase !== "starting" && state.phase !== "syncing" && state.phase !== "completed";
        if (determinate) {
          progress.value = Math.min(100, Math.max(0, state.processedPages / state.totalPages * 100));
          progress.max = 100;
        } else {
          progress.removeAttribute("value");
        }
        primary.disabled = state.phase === "starting" || state.phase === "syncing" || (state.phase === "cooldown" || state.phase === "completed") && countdownSeconds(state.nextAvailableAt, currentTime) > 0;
      };
      if (enteredCompleted) {
        completedSinceMount = true;
        lastSuccessfulSyncAt = now();
        renderLastSync();
        startRelativeTimeTimer();
      }
      render();
      if (state.phase === "cooldown" || state.phase === "completed") {
        cooldownTimer = setInterval(() => {
          render();
          if (countdownSeconds(state.nextAvailableAt, now()) === 0 && cooldownTimer !== void 0) {
            clearInterval(cooldownTimer);
            cooldownTimer = void 0;
          }
        }, 1e3);
      }
      if (state.phase === "completed") {
        autoCollapseTimer = setTimeout(() => toggle(false), 2500);
      }
      const needsConnect = state.phase === "disconnected" || state.errorCode === "CONNECT_REQUIRED" || state.errorCode === "TOKEN_EXPIRED" || state.errorCode === "RISK_REACCEPT_REQUIRED" || state.errorCode === "LUOGU_BINDING_INVALID_REMOVED";
      primary.dataset.action = needsConnect ? "connect" : "sync";
      primary.textContent = needsConnect ? "\u8FDE\u63A5 JUXFE Algo" : "\u540C\u6B65";
    };
    update(state);
    return {
      host,
      shadowRoot,
      status,
      toggle,
      update,
      showError: (message) => {
        status.textContent = message;
      },
      settings: panelSettings,
      destroy: () => {
        destroyed = true;
        if (cooldownTimer !== void 0) clearInterval(cooldownTimer);
        if (autoCollapseTimer !== void 0) clearTimeout(autoCollapseTimer);
        if (cardAnimationTimer !== void 0) clearTimeout(cardAnimationTimer);
        if (snapTimer !== void 0) clearTimeout(snapTimer);
        if (relativeTimeTimer !== void 0) clearInterval(relativeTimeTimer);
        cooldownTimer = void 0;
        autoCollapseTimer = void 0;
        cardAnimationTimer = void 0;
        snapTimer = void 0;
        relativeTimeTimer = void 0;
        options.document.defaultView?.removeEventListener("resize", handleResize);
        host.remove();
      }
    };
    function keepCardInViewport() {
      card.style.removeProperty("--juxfe-card-offset-y");
      const rect = card.getBoundingClientRect();
      const height = viewport().height;
      const offsetY = clamp(0, 12 - rect.top, height - 12 - rect.bottom);
      card.style.setProperty("--juxfe-card-offset-y", `${offsetY}px`);
    }
  }
  function restingTransform(side, offsetY, viewportWidth, width) {
    const offsetX = side === "left" ? 0 : Math.max(0, viewportWidth - width);
    return `translate3d(${offsetX}px, ${offsetY}px, 0)`;
  }
  function isPanelPosition(value) {
    if (!value || typeof value !== "object") return false;
    const position = value;
    return (position.side === "left" || position.side === "right") && Number.isFinite(position.offsetY);
  }
  function isLegacyPanelPosition(value) {
    if (!value || typeof value !== "object") return false;
    const position = value;
    return Number.isFinite(position.right) && Number.isFinite(position.bottom);
  }
  function capsuleStateDetails(state) {
    if (state.phase === "starting" || state.phase === "syncing") return { token: "syncing", label: "\u6B63\u5728\u540C\u6B65", active: true };
    if (state.phase === "completed") return { token: "completed", label: "\u540C\u6B65\u5B8C\u6210", active: false };
    if (state.phase === "ready") return { token: "ready", label: "\u53EF\u4EE5\u540C\u6B65", active: false };
    if (state.phase === "cooldown") return { token: "cooldown", label: "\u540C\u6B65\u51B7\u5374\u4E2D", active: false };
    if (state.phase === "recoverable_error") return { token: "recoverable-error", label: "\u540C\u6B65\u53EF\u91CD\u8BD5", active: false };
    if (state.phase === "blocking_error") return { token: "blocking-error", label: "\u540C\u6B65\u9700\u8981\u5904\u7406", active: false };
    return { token: "disconnected", label: "\u672A\u8FDE\u63A5", active: false };
  }
  function formatRelativeTime(timestamp, now) {
    const elapsed = Math.max(0, now - timestamp);
    if (elapsed < 6e4) return "\u521A\u521A";
    if (elapsed < 36e5) return `${Math.floor(elapsed / 6e4)} \u5206\u949F\u524D`;
    if (elapsed < 864e5) return `${Math.floor(elapsed / 36e5)} \u5C0F\u65F6\u524D`;
    return `${Math.floor(elapsed / 864e5)} \u5929\u524D`;
  }
  function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  }
  function statusText(state, now, accountLabel = "\u6D1B\u8C37 UID") {
    if (state.errorCode && state.phase !== "cooldown") return ERROR_COPY[state.errorCode];
    switch (state.phase) {
      case "disconnected":
        return state.luoguUid ? `${accountLabel} ${state.luoguUid} \xB7 \u672A\u8FDE\u63A5 JUXFE Algo` : "\u672A\u8FDE\u63A5 JUXFE Algo";
      case "ready":
        return `${accountLabel} ${state.luoguUid ?? "-"} \xB7 \u5DF2\u8FDE\u63A5 JUXFE Algo`;
      case "starting":
        return "\u6B63\u5728\u5F00\u59CB\u540C\u6B65";
      case "syncing":
        return `\u7B2C ${state.nextPage} \u9875 \xB7 \u5171 ${state.totalPages || "-"} \u9875 \xB7 \u65B0\u589E ${state.inserted}`;
      case "completed":
        return completionText(state, now);
      case "cooldown":
        return `\u8BF7\u7A0D\u540E\u518D\u540C\u6B65 \xB7 ${countdown(state.nextAvailableAt, now)}`;
      case "recoverable_error":
      case "blocking_error":
        return state.errorCode ? ERROR_COPY[state.errorCode] : "\u540C\u6B65\u5931\u8D25";
    }
  }
  function completionText(state, now) {
    const remaining = countdownSeconds(state.nextAvailableAt, now);
    return remaining > 0 ? `\u540C\u6B65\u5B8C\u6210 \xB7 \u65B0\u589E ${state.inserted} \xB7 ${formatCountdown(remaining)} \u540E\u53EF\u518D\u6B21\u540C\u6B65` : `\u540C\u6B65\u5B8C\u6210 \xB7 \u65B0\u589E ${state.inserted}`;
  }
  function countdown(timestamp, now) {
    return formatCountdown(countdownSeconds(timestamp, now));
  }
  function formatCountdown(remaining) {
    const minutes = Math.floor(remaining / 60).toString().padStart(2, "0");
    const seconds = (remaining % 60).toString().padStart(2, "0");
    return `${minutes}:${seconds}`;
  }
  function countdownSeconds(timestamp, now) {
    return Math.max(0, Math.ceil(((timestamp === void 0 ? now : timestamp * 1e3) - now) / 1e3));
  }
  function element(document, tag, className, text2) {
    const value = document.createElement(tag);
    value.className = className;
    if (text2 !== void 0) value.textContent = text2;
    return value;
  }
  function button(document, text2, className) {
    const value = document.createElement("button");
    value.type = "button";
    value.className = className;
    value.textContent = text2;
    return value;
  }
  function handleToggleKey(event, activate) {
    if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
    event.preventDefault();
    activate();
  }

  // src/gm-adapter.ts
  var storedKeys = new Set(Object.values(STORAGE_KEYS));
  function createGmAdapter(options) {
    const pageOrigin = options.pageOrigin ?? options.document.location?.origin ?? "https://www.luogu.com.cn";
    if (options.platform === "QOJ") {
      if (pageOrigin !== "https://qoj.ac") throw new Error("Unsupported QOJ page origin");
    } else if (pageOrigin !== "https://www.luogu.com.cn" && pageOrigin !== "https://luogu.com.cn") {
      throw new Error("Unsupported Luogu page origin");
    }
    return {
      kind: "userscript",
      version: options.version ?? "0.1.0",
      platform: options.platform ?? "LuoGu",
      ...options.platform === "QOJ" ? {
        getCurrentUserId: async () => parseCurrentQojUser(options.document.documentElement.outerHTML).username,
        parseRecordPage: (html, parseOptions) => parseQojRecordPage(html, {
          page: parseOptions.page,
          requestedUrl: parseOptions.requestedUrl,
          finalUrl: parseOptions.finalUrl,
          expectedUsername: parseOptions.expectedUid
        })
      } : {},
      storage: createGmStorage(options.gm),
      transport: createGmTransport(options.gm),
      luogu: {
        getCurrentPageHtml: async () => options.document.documentElement.outerHTML,
        fetchRecordPage: async (uid, page) => {
          const requestedUrl = options.platform === "QOJ" ? `https://qoj.ac/submissions?submitter=${encodeURIComponent(uid)}&page=${page}` : `${pageOrigin}/record/list?user=${encodeURIComponent(uid)}&page=${page}`;
          for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
              if (options.platform === "QOJ") {
                const result = await fetchQojInPage(options.document, requestedUrl, options.fetchInPage, options.gm);
                if (result.status >= 200 && result.status < 300) {
                  return { html: result.html, requestedUrl, finalUrl: result.finalUrl || requestedUrl };
                }
                if (attempt === 2 || result.status !== 408 && result.status < 500) {
                  throw new LuoguParseError("QOJ_PAGE_UNAVAILABLE");
                }
              } else {
                const response = await options.fetch(requestedUrl, { credentials: "include", redirect: "follow" });
                if (response.ok || response.status === void 0) return { html: await response.text(), requestedUrl, finalUrl: response.url || requestedUrl };
                if (attempt === 2 || response.status !== 408 && response.status < 500) {
                  throw new LuoguParseError("LUOGU_PAGE_UNAVAILABLE");
                }
              }
            } catch (error) {
              if (error instanceof LuoguParseError || attempt === 2) {
                throw error instanceof LuoguParseError ? error : new LuoguParseError(options.platform === "QOJ" ? "QOJ_PAGE_UNAVAILABLE" : "LUOGU_PAGE_UNAVAILABLE");
              }
            }
            await (options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))))(500 * (attempt + 1));
          }
          throw new LuoguParseError(options.platform === "QOJ" ? "QOJ_PAGE_UNAVAILABLE" : "LUOGU_PAGE_UNAVAILABLE");
        }
      }
    };
  }
  async function fetchQojInPage(document, url, fetchInPage, gm) {
    const attempts = [];
    if (fetchInPage) {
      attempts.push(() => fetchInPage(url));
    } else {
      attempts.push(() => fetchQojPageInIframe(document, url));
      if (pageScriptNonce(document)) attempts.push(() => fetchQojPageInDocument(document, url));
      if (gm) attempts.push(() => fetchQojViaGm(gm, url));
    }
    let lastError;
    for (const attempt of attempts) {
      try {
        const result = await attempt();
        if (isQojChallenge(result.html)) throw new Error("qoj challenge page");
        return { status: result.status || 200, html: result.html, finalUrl: result.finalUrl || url };
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("qoj page request failed");
  }
  function fetchQojPageInIframe(document, url, timeoutMs = 15e3) {
    return new Promise((resolve, reject) => {
      const iframe = document.createElement("iframe");
      iframe.hidden = true;
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.display = "none";
      let settled = false;
      const cleanup = () => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      };
      const finish = (fn) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn();
      };
      const timer = setTimeout(() => finish(() => {
        cleanup();
        reject(new Error("qoj page request timed out"));
      }), timeoutMs);
      iframe.addEventListener("load", () => {
        let href = "";
        try {
          href = iframe.contentWindow?.location?.href ?? "";
        } catch {
          href = "";
        }
        if (!href.startsWith("https://qoj.ac/")) return;
        finish(() => {
          try {
            const html = iframe.contentDocument?.documentElement?.outerHTML ?? "";
            cleanup();
            if (!html) reject(new Error("qoj page request failed"));
            else resolve({ status: 200, html, finalUrl: href });
          } catch (error) {
            cleanup();
            reject(error instanceof Error ? error : new Error("qoj page request failed"));
          }
        });
      });
      iframe.addEventListener("error", () => finish(() => {
        cleanup();
        reject(new Error("qoj page request failed"));
      }));
      iframe.src = url;
      document.documentElement.appendChild(iframe);
    });
  }
  function fetchQojViaGm(gm, url, timeoutMs = 2e4) {
    if (!gm) return Promise.reject(new Error("qoj page request unavailable"));
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error("qoj page request timed out"));
      }, timeoutMs);
      const done = (fn) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn();
      };
      gm.xmlHttpRequest({
        method: "GET",
        url,
        headers: { Accept: "text/html" },
        anonymous: false,
        onload: (response) => done(() => resolve({
          status: response.status || 200,
          html: response.responseText,
          finalUrl: url
        })),
        onerror: () => done(() => reject(new Error("qoj page request failed"))),
        ontimeout: () => done(() => reject(new Error("qoj page request timed out")))
      });
    });
  }
  function fetchQojPageInDocument(document, url, timeoutMs = 2e4) {
    return new Promise((resolve, reject) => {
      const id = `juxfe-qoj-${Math.random().toString(36).slice(2)}`;
      const holder = document.createElement("textarea");
      holder.id = id;
      holder.hidden = true;
      document.documentElement.appendChild(holder);
      const script = document.createElement("script");
      const nonce = pageScriptNonce(document);
      if (nonce) script.nonce = nonce;
      script.textContent = `fetch(${JSON.stringify(url)},{credentials:"include",redirect:"follow"}).then(async(response)=>{const holder=document.getElementById(${JSON.stringify(id)});if(!holder)return;holder.value=await response.text();holder.dataset.status=String(response.status);holder.dataset.finalUrl=response.url;holder.dataset.done="1";}).catch((error)=>{const holder=document.getElementById(${JSON.stringify(id)});if(!holder)return;holder.dataset.error=String(error);holder.dataset.done="1";});`;
      document.documentElement.appendChild(script);
      script.remove();
      const started = Date.now();
      const timer = setInterval(() => {
        if (holder.dataset.done === "1") {
          clearInterval(timer);
          const error = holder.dataset.error;
          const status = Number(holder.dataset.status || "0");
          const html = holder.value;
          const finalUrl = holder.dataset.finalUrl || url;
          holder.remove();
          if (error) reject(new Error(error));
          else resolve({ status, html, finalUrl });
          return;
        }
        if (Date.now() - started > timeoutMs) {
          clearInterval(timer);
          holder.remove();
          reject(new Error("qoj page request timed out"));
        }
      }, 50);
    });
  }
  function pageScriptNonce(document) {
    const reference = document.querySelector("script[nonce]");
    if (!reference) return void 0;
    return reference.nonce || reference.getAttribute("nonce") || void 0;
  }
  function createGmStorage(gm) {
    return {
      get: async (key) => {
        requireStoredKey(key);
        return gm.getValue(key);
      },
      set: async (key, value) => {
        requireStoredKey(key);
        gm.setValue(key, value);
      },
      remove: async (key) => {
        requireStoredKey(key);
        gm.deleteValue(key);
      }
    };
  }
  function createGmTransport(gm) {
    return {
      request: (request) => new Promise((resolve, reject) => {
        if (new URL(request.url).origin !== JUXFE_AUTH_ORIGIN) {
          reject(new Error("JUXFE Algo transport only permits the configured origin"));
          return;
        }
        try {
          gm.xmlHttpRequest({
            method: request.method,
            url: request.url,
            headers: request.headers,
            ...request.body === void 0 ? {} : { data: request.body },
            anonymous: true,
            onload: (response) => resolve({ status: response.status, body: parseResponse(response.responseText) }),
            onerror: () => reject(new Error("GM request failed")),
            ontimeout: () => reject(new Error("GM request timed out"))
          });
        } catch (error) {
          reject(error);
        }
      })
    };
  }
  var USERSCRIPT_UPDATE_URL = "https://47.98.117.254/userscript/juxfe-algo-sync.meta.js";
  var USERSCRIPT_DOWNLOAD_URL = "https://47.98.117.254/userscript/juxfe-algo-sync.user.js";
  function checkUserscriptUpdate(gm, currentVersion, now = Date.now) {
    return new Promise((resolve, reject) => {
      gm.xmlHttpRequest({
        method: "GET",
        url: `${USERSCRIPT_UPDATE_URL}?t=${now()}`,
        headers: { Accept: "text/plain" },
        anonymous: true,
        onload: (response) => {
          try {
            if (response.status < 200 || response.status >= 300) throw new Error("update request failed");
            const match = /@version\s+(\d+\.\d+\.\d+)/.exec(String(response.responseText || ""));
            if (!match) throw new Error("invalid update response");
            const version = match[1];
            resolve(compareVersions(version, currentVersion) > 0 ? { kind: "update", version, downloadUrl: USERSCRIPT_DOWNLOAD_URL } : { kind: "latest", version: currentVersion });
          } catch (error) {
            reject(error);
          }
        },
        onerror: () => reject(new Error("update request failed")),
        ontimeout: () => reject(new Error("update request timed out"))
      });
    });
  }
  function compareVersions(left, right) {
    const a = left.split(".").map(Number);
    const b = right.split(".").map(Number);
    for (let index = 0; index < 3; index += 1) {
      if (a[index] !== b[index]) return (a[index] ?? 0) - (b[index] ?? 0);
    }
    return 0;
  }
  // F9：授权码领取轮询参数（postMessage 收不到时的兜底；谁先到用谁，settleAttempt 去重）。
  var AUTHORIZE_POLL_INTERVAL_MS = 1500;
  var AUTHORIZE_POLL_BACKOFF_MS = 3000;
  var AUTHORIZE_POLL_TIMEOUT_MS = 120000;
  var AUTHORIZE_POLL_MAX_ATTEMPTS = 60;
  function createGmAuthorization(options) {
    let removeListener;
    let currentAttempt;
    // 一次连接只允许结算一次：postMessage 快路径与轮询可能同时到达，避免重复换 token。
    const settleAttempt = (attempt) => {
      if (!attempt || attempt.settled) return false;
      attempt.settled = true;
      attempt.polling?.stop();
      attempt.polling = void 0;
      return true;
    };
    const finishWithCode = (code) => {
      const attempt = currentAttempt;
      if (!attempt || !settleAttempt(attempt)) return;
      void exchange(code, attempt.pending);
    };
    const failAttempt = (message) => {
      const attempt = currentAttempt;
      if (!attempt || !settleAttempt(attempt)) return;
      void clearPendingAuthorization();
      reportError(message);
    };
    const startClaimCodePolling = (attempt) => {
      const api = new LuoguSyncApi(options.transport);
      let stopped = false;
      let attempts = 0;
      let closedGrace = 0;
      let timer = void 0;
      const deadline = Date.now() + AUTHORIZE_POLL_TIMEOUT_MS;
      const stop = () => {
        stopped = true;
        if (timer !== void 0) options.window.clearTimeout(timer);
        timer = void 0;
      };
      const schedule = (delay) => {
        if (stopped || attempt.settled) return;
        timer = options.window.setTimeout(tick, delay);
      };
      const tick = async () => {
        timer = void 0;
        if (stopped || attempt.settled) return;
        if (Date.now() >= deadline || attempts >= AUTHORIZE_POLL_MAX_ATTEMPTS) {
          failAttempt("授权超时，请重试");
          return;
        }
        if (attempt.popup.closed) {
          // 弹窗已关闭：再给 2 次轮询机会（用户可能刚确认，授权码仍在写入 Redis）。
          if (closedGrace < 2) {
            closedGrace += 1;
            schedule(AUTHORIZE_POLL_INTERVAL_MS);
            return;
          }
          failAttempt("已取消或授权未完成，请重试");
          return;
        }
        attempts += 1;
        let delay = AUTHORIZE_POLL_INTERVAL_MS;
        try {
          const code = await api.claimCode(attempt.pending.state);
          if (stopped || attempt.settled) return;
          if (code) {
            finishWithCode(code);
            return;
          }
        } catch (error) {
          // 400 INVALID_STATE：state 非法说明本次连接状态已坏，立即停止并提示重新连接。
          if (error instanceof SyncApiError && error.status === 400) {
            failAttempt("连接状态已失效，请重新连接 JUXFE Algo。");
            return;
          }
          // 其余（网络错误 / 429 CLAIM_RATE_LIMITED / 5xx）：退避后重试，不打断 postMessage 快路径。
          delay = AUTHORIZE_POLL_BACKOFF_MS;
        }
        schedule(delay);
      };
      schedule(AUTHORIZE_POLL_INTERVAL_MS);
      return { stop };
    };
    const installReceiver = (pending, popup) => {
      removeListener?.();
      currentAttempt?.polling?.stop();
      const attempt = { pending, popup, settled: false, polling: void 0 };
      currentAttempt = attempt;
      const receive = createAuthorizationMessageReceiver({
        expectedState: pending.state,
        expectedSource: popup,
        accept: (message) => {
          finishWithCode(message.code);
        }
      });
      const listener = (event) => {
        if (receive(event)) return;
        // F7：denied 同样只要求 origin 精确 + state 匹配；event.source 不再硬校验。
        if (event.origin !== JUXFE_AUTH_ORIGIN) return;
        const denied = event.data;
        if (!denied || typeof denied !== "object" || denied.type !== "juxfe.sync.denied" || denied.state !== pending.state) return;
        failAttempt(denied.code === "USER_CANCELLED" ? "已取消授权" : "授权未完成，请重新连接 JUXFE Algo。");
      };
      options.window.addEventListener("message", listener);
      removeListener = () => options.window.removeEventListener("message", listener);
      // postMessage 仍为快路径；同时开始轮询兜底（先到先用，settleAttempt 去重）。
      attempt.polling = startClaimCodePolling(attempt);
    };
    const exchange = async (code, pending) => {
      try {
        const exchanged = await new LuoguSyncApi(options.transport).exchangeToken({
          code,
          verifier: pending.verifier,
          state: pending.state,
          scope: "oj.sync"
        });
        const authorization = {
          deviceToken: exchanged.deviceToken,
          luoguUid: pending.luoguUid,
          expiresAt: exchanged.expiresAt,
          riskVersion: RISK_VERSION,
          clientVersion: options.clientVersion
        };
        await options.storage.set(STORAGE_KEYS.sharedAuthorization, authorization);
        await options.storage.set(platformStorageKey(pending.platform, "authorization"), authorization);
        await options.storage.set(platformStorageKey(pending.platform === "QOJ" ? "LuoGu" : "QOJ", "authorization"), authorization);
      } catch {
        await clearPendingAuthorization();
        reportError("\u6388\u6743\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5 JUXFE Algo\u3002");
        return;
      }
      await clearPendingAuthorization();
      try {
        await options.onAuthorized();
      } catch {
        reportError("\u5DF2\u8FDE\u63A5 JUXFE Algo\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5\u540C\u6B65\u3002");
      }
    };
    const reportError = (message) => options.onError?.(message);
    const clearPendingAuthorization = async () => {
      try {
        await options.storage.remove(platformStorageKey(options.platform, "pendingAuthorization"));
      } catch {
      }
      removeListener?.();
      removeListener = void 0;
    };
    const openPopup = () => {
      // F7：固定 window name 会复用旧弹窗（opener 可能指向已刷新的旧页面），每次用唯一名字保证新窗口。
      const popupName = "juxfe-authorize-" + Math.random().toString(36).slice(2, 10);
      const popup = options.window.open("about:blank", popupName, "popup=yes,width=520,height=720");
      if (!popup) {
        reportError("\u65E0\u6CD5\u6253\u5F00\u6388\u6743\u7A97\u53E3\u3002\u8BF7\u5141\u8BB8\u5F39\u7A97\u540E\u91CD\u65B0\u8FDE\u63A5 JUXFE Algo\u3002");
        return void 0;
      }
      return popup;
    };
    const continueConnect = async (popup, luoguUid) => {
      try {
        const platform = options.platform ?? "LuoGu";
        if (platform === "QOJ" ? !/^[A-Za-z0-9_]{1,64}$/.test(luoguUid) : !/^[1-9]\d*$/.test(luoguUid)) {
          throw new Error("invalid OJ account");
        }
        const pkce = await (options.createPkce ?? createPkce)();
        const pending = {
          state: (options.createState ?? createRandomState)(),
          verifier: pkce.verifier,
          luoguUid,
          platform
        };
        await options.storage.set(platformStorageKey(platform, "pendingAuthorization"), pending);
        installReceiver(pending, popup);
        const query = new URLSearchParams({
          state: pending.state,
          code_challenge: pkce.challenge,
          code_challenge_method: "S256",
          oj_uid: pending.luoguUid,
          client_kind: "userscript",
          client_version: options.clientVersion,
          risk_version: RISK_VERSION,
          scope: "oj.sync",
          platform: pending.platform ?? "LuoGu",
          // 授权页据此计算 postMessage 的 targetOrigin（接收方 = 当前洛谷/QOJ 页面）。
          origin: options.window.location.origin
        });
        popup.location.href = `${DEFAULT_API_BASE}/plugin/sync/authorize?${query}`;
      } catch {
        popup.close();
        reportError(options.platform === "QOJ" ? "\u65E0\u6CD5\u8FDE\u63A5 JUXFE Algo\u3002\u8BF7\u786E\u8BA4\u5DF2\u767B\u5F55 QOJ \u540E\u91CD\u65B0\u8FDE\u63A5\u3002" : "\u65E0\u6CD5\u8FDE\u63A5 JUXFE Algo\u3002\u8BF7\u786E\u8BA4\u5DF2\u767B\u5F55\u6D1B\u8C37\u540E\u91CD\u65B0\u8FDE\u63A5\u3002");
      }
    };
    return {
      connect: async (luoguUid) => {
        const popup = openPopup();
        if (popup) await continueConnect(popup, luoguUid);
      },
      connectFromUserGesture: async (resolveLuoguUid) => {
        const popup = openPopup();
        if (!popup) return;
        try {
          await continueConnect(popup, await resolveLuoguUid());
        } catch {
          popup.close();
          reportError(options.platform === "QOJ" ? "\u8BF7\u5148\u767B\u5F55 QOJ \u540E\u91CD\u65B0\u8FDE\u63A5 JUXFE Algo\u3002" : "\u8BF7\u5148\u767B\u5F55\u6D1B\u8C37\u540E\u91CD\u65B0\u8FDE\u63A5 JUXFE Algo\u3002");
        }
      },
      resumePending: async () => {
        await options.storage.remove(platformStorageKey(options.platform, "pendingAuthorization"));
      },
      destroy: () => {
        if (currentAttempt) settleAttempt(currentAttempt);
        removeListener?.();
        removeListener = void 0;
        currentAttempt = void 0;
      }
    };
  }
  async function currentLuoguUid(adapter) {
    // D14：UID 只从页面解析，不回退读 Cookie；解析失败按「请先登录洛谷」提示。
    return parseCurrentLuoguUser(await adapter.luogu.getCurrentPageHtml()).uid;
  }
  function requireStoredKey(key) {
    if (!storedKeys.has(key)) throw new Error("unsupported GM storage key");
  }
  function parseResponse(responseText) {
    try {
      return JSON.parse(responseText);
    } catch {
      return responseText;
    }
  }

  // src/version.ts
  var CLIENT_VERSION = "0.1.4";

  // src/main.ts
  function initializeUserscript(runner) {
    return runner.initialize();
  }
  async function mountUserscript(options = {}) {
    const document = options.document ?? globalThis.document;
    const window2 = options.window ?? globalThis.window;
    const platform = detectPlatform(window2.location);
    if (!platform) return;
    const gm = options.gm ?? browserGmApi();
    const adapter = createGmAdapter({
      gm,
      document,
      fetch: options.fetch ?? globalThis.fetch,
      version: CLIENT_VERSION,
      platform
    });
    let panel;
    const runner = new LuoguSyncRunner(adapter, {
      clientVersion: CLIENT_VERSION,
      platform,
      onState: (state) => panel.update(state),
      confirmUidMismatch: async (loggedInUid, remoteUid) => window2.confirm(
        platform === "QOJ" ? `\u5F53\u524D\u767B\u5F55 QOJ \u7528\u6237 ${loggedInUid} \u4E0E\u5DF2\u6388\u6743\u7528\u6237 ${remoteUid} \u4E0D\u4E00\u81F4\uFF0C\u5C06\u4EE5\u5DF2\u6388\u6743\u7528\u6237 ${remoteUid} \u4E3A\u51C6\u3002\u662F\u5426\u7EE7\u7EED\uFF1F` : `\u5F53\u524D\u767B\u5F55\u6D1B\u8C37 UID ${loggedInUid} \u4E0E JUXFE Algo \u7ED1\u5B9A UID ${remoteUid} \u4E0D\u4E00\u81F4\uFF0C\u5C06\u4EE5 JUXFE Algo \u7ED1\u5B9A UID ${remoteUid} \u4E3A\u51C6\u3002\u662F\u5426\u7EE7\u7EED\uFF1F`
      )
    });
    const authorization = createGmAuthorization({
      gm,
      storage: adapter.storage,
      transport: adapter.transport,
      window: window2,
      clientVersion: CLIENT_VERSION,
      platform,
      onAuthorized: () => initializeUserscript(runner).then(() => void 0),
      onError: (message) => panel.showError(message)
    });
    const beginSync = async () => {
      await runner.start();
    };
    panel = mountFloatingPanel({
      document,
      position: {
        get: () => adapter.storage.get(STORAGE_KEYS.panelPosition),
        set: (position) => adapter.storage.set(STORAGE_KEYS.panelPosition, position)
      },
      settings: {
        get: (key) => adapter.storage.get(key),
        set: (key, value) => {
          void adapter.storage.set(key, value);
        }
      },
      accountLabel: platform === "QOJ" ? "QOJ \u7528\u6237" : "\u6D1B\u8C37 UID",
      onConnect: () => {
        void authorization.connectFromUserGesture(() => currentAccount(adapter, platform));
      },
      onSync: () => {
        void beginSync();
      },
      onCheckUpdate: async () => {
        const popup = window2.open("about:blank", "juxfe-luogu-update", "popup,width=520,height=720");
        try {
          const result = await checkUserscriptUpdate(gm, CLIENT_VERSION);
          if (result.kind === "latest") {
            popup?.close();
            return `\u5F53\u524D\u5DF2\u662F\u6700\u65B0\u7248\u672C v${result.version}`;
          }
          if (!popup) return `\u53D1\u73B0\u65B0\u7248\u672C v${result.version}\uFF0C\u8BF7\u5141\u8BB8\u5F39\u7A97\u540E\u518D\u68C0\u67E5`;
          popup.location.href = result.downloadUrl;
          return `\u53D1\u73B0\u65B0\u7248\u672C v${result.version}\uFF0C\u5DF2\u6253\u5F00\u5B89\u88C5\u9875`;
        } catch {
          popup?.close();
          return "\u68C0\u67E5\u66F4\u65B0\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5";
        }
      }
    });
    await authorization.resumePending();
    await initializeUserscript(runner);
    panel.update(runner.state);
    try {
      if (!(await adapter.storage.get(STORAGE_KEYS.migrationOldScriptWarned))) {
        window2.alert("JUXFE Algo 同步插件已启用。\n如果你之前安装过 JUXFE Algo 同步脚本，请先在 Tampermonkey 中删除旧脚本，避免两个脚本重复同步。");
        await adapter.storage.set(STORAGE_KEYS.migrationOldScriptWarned, true);
      }
    } catch {
    }
    if (platform === "QOJ" && await adapter.storage.get(STORAGE_KEYS.qojPendingSync)) {
      await adapter.storage.remove(STORAGE_KEYS.qojPendingSync);
      await runner.start();
      panel.update(runner.state);
    }
    let autoSyncTimer;
    const maybeAutoSync = async () => {
      if (runner.state.phase === "starting" || runner.state.phase === "syncing") return;
      const hours = normalizeAutoSyncHours(await adapter.storage.get(STORAGE_KEYS.autoSyncHours));
      const last = await adapter.storage.get(platformStorageKey(platform, "lastSuccessfulSyncAt"));
      if (typeof last !== "undefined" && typeof last !== "number") return;
      if (shouldAutoSync({ hours, lastSuccessfulSyncAt: last, now: Date.now() })) await runner.start();
    };
    await maybeAutoSync();
    autoSyncTimer = window2.setInterval(() => {
      void maybeAutoSync();
    }, 6e4);
    window2.addEventListener("pagehide", () => {
      if (autoSyncTimer !== void 0) window2.clearInterval(autoSyncTimer);
    }, { once: true });
  }
  function isLuoguPage(location) {
    return location.protocol === "https:" && (location.hostname === "www.luogu.com.cn" || location.hostname === "luogu.com.cn");
  }
  function detectPlatform(location) {
    if (isLuoguPage(location)) return "LuoGu";
    if (location.protocol === "https:" && location.hostname === "qoj.ac") return "QOJ";
    return void 0;
  }
  async function currentAccount(adapter, platform) {
    if (platform === "QOJ" && adapter.getCurrentUserId) return adapter.getCurrentUserId();
    return currentLuoguUid(adapter);
  }
  function browserGmApi() {
    return {
      getValue: (key) => GM_getValue(key, void 0),
      setValue: (key, value) => GM_setValue(key, value),
      deleteValue: (key) => GM_deleteValue(key),
      xmlHttpRequest: (request) => GM_xmlhttpRequest(request)
    };
  }
  if (typeof window !== "undefined" && detectPlatform(window.location)) {
    void mountUserscript();
  }
})();
