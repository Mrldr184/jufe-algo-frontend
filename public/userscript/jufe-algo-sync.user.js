// ==UserScript==
// @name         JUFE Algo OJ 同步
// @name:zh-CN   JUFE Algo 同步插件
// @name:en      JUFE Algo Sync Plugin
// @namespace    https://47.98.117.254
// @version      0.5.0
// @description  在当前洛谷、QOJ 或 AtCoder 登录态下同步提交记录到 JUFE Algo（只读取提交元数据）
// @match        https://www.luogu.com.cn/*
// @match        https://luogu.com.cn/*
// @match        https://qoj.ac/*
// @match        https://atcoder.jp/*
// @noframes
// @updateURL    https://47.98.117.254/userscript/jufe-algo-sync.meta.js
// @downloadURL  https://47.98.117.254/userscript/jufe-algo-sync.user.js
// @connect      47.98.117.254
// @connect      www.luogu.com.cn
// @connect      qoj.ac
// @connect      atcoder.jp
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// ==/UserScript==
"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // packages/oj-protocol/src/index.ts
  var PLUGIN_PLATFORMS = ["LUOGU", "QOJ", "ATCODER"];
  var PLUGIN_SITE_ORIGINS = {
    LUOGU: ["https://www.luogu.com.cn", "https://luogu.com.cn"],
    QOJ: ["https://qoj.ac"],
    ATCODER: ["https://atcoder.jp"]
  };
  var PLUGIN_AUTHORIZE_PATH = "/plugin/authorize";
  var PLUGIN_MESSAGE_PKCE = "jufe-algo:plugin-pkce";
  var PLUGIN_MESSAGE_CLAIM = "jufe-algo:plugin-claim";
  var PLUGIN_SCOPE = "oj.sync";
  var PLUGIN_LIMITS = {
    LUOGU: { perPage: 20, maxPages: 500, maxRecords: 1e4 },
    QOJ: { perPage: 100, maxPages: 200, maxRecords: 2e4 },
    ATCODER: { perPage: 100, maxPages: 2e3, maxRecords: 2e5 }
  };
  var asPluginPlatform = (value) => {
    const key = typeof value === "string" ? value.trim().toUpperCase() : "";
    return PLUGIN_PLATFORMS.includes(key) ? key : null;
  };

  // packages/userscript/src/config.ts
  var DEFAULT_API_ORIGIN = "https://47.98.117.254";
  var USERSCRIPT_VERSION = "0.5.0";

  // packages/userscript/src/copy.ts
  var PLATFORM_LABELS = {
    LUOGU: "洛谷",
    QOJ: "QOJ",
    ATCODER: "AtCoder"
  };
  function joinErrorCopy(info) {
    return info.reason + " " + info.nextStep;
  }
  var copy = {
    panel: {
      title: "JUFE Algo 同步插件",
      capsuleLabel: "JUFE 同步",
      version: (version) => "脚本版本 v" + version,
      progressAria: "同步进度"
    },
    buttons: {
      connect: "连接 JUFE Algo",
      sync: "立即同步",
      syncAgain: "再次同步",
      pause: "暂停",
      resume: "继续同步",
      retry: "重试",
      cooldown: "稍后重试",
      checkUpdate: "检查更新",
      checkingUpdate: "检查中…",
      forget: "清除本机连接",
      close: "收起"
    },
    guide: {
      ariaLabel: "连接步骤",
      stepLogin: (platformLabel) => "在当前页面登录" + (platformLabel ? platformLabel : "平台"),
      stepConnect: "点下方「连接 JUFE Algo」，在弹出页点「发起授权」",
      stepBack: "回到本页会立即开始同步",
      trust: "只读取提交记录（题号/结果/语言/时间），不上传代码、不读取密码。"
    },
    status: {
      connectedIdle: "已连接。点「立即同步」开始同步；开启自动同步后，打开页面会按所选间隔检查（最短 30 分钟一次，每天最多 24 次）。",
      keepOpen: "同步时请保持本页打开。"
    },
    meta: {
      platform: (label) => "平台：" + label,
      page: (nextPage, totalPages) => totalPages > 0 ? "第 " + nextPage + "/" + totalPages + " 页" : "第 " + nextPage + " 页",
      uploaded: (pages, records) => "已上传 " + pages + " 页 / " + records + " 条",
      restarts: (count) => "重扫 " + count + " 次",
      lastSync: (relative) => "上次同步 " + relative,
      cooldownSeconds: (seconds) => "约 " + seconds + " 秒后可重试",
      cooldownMinutes: (minutes) => "约 " + minutes + " 分钟后可重试",
      justNow: "刚刚",
      minutesAgo: (minutes) => minutes + " 分钟前",
      hoursAgo: (hours) => hours + " 小时前",
      daysAgo: (days) => days + " 天前"
    },
    settings: {
      label: "自动同步",
      ariaLabel: "自动同步间隔",
      noteOff: "已关闭自动同步：只在你手动点面板里的同步按钮时上传。",
      noteOn: (intervalLabel, dailyLimit) => "页面开着时按所选间隔（当前 " + intervalLabel + "，最短 30 分钟一次）检查，关闭页面前会补一次，每天最多自动同步 " + dailyLimit + " 次；页面没开时不会同步。",
      dailyLimit: (limit) => "今天已自动同步 " + limit + " 次，达到每日上限：自动同步暂停到明天；现在想同步请手动点面板里的同步按钮。",
      forgetNote: "只清除本机保存的连接；要彻底撤销授权，请到网页「管理授权」页撤销该设备。"
    },
    update: {
      availableOpened: (version) => "发现新版本 v" + version + "，已打开安装页",
      availableBlocked: (version) => "发现新版本 v" + version + "，请允许弹窗后再检查",
      latest: (version) => "当前已是最新版本 v" + version,
      failure: "检查更新失败，请稍后重试",
      checking: "正在检查最新版本…"
    },
    triggers: {
      pageOpen: "页面打开，检查是否需要自动同步…",
      periodic: "定时检查是否需要自动同步…",
      hidden: "页面切到后台，补一次同步…",
      visible: "页面回到前台，检查是否需要同步…",
      pageHide: "页面即将关闭，补一次同步…",
      afterAuth: "授权成功，正在开始同步…"
    },
    auth: {
      idle: "未连接：点「连接 JUFE Algo」打开授权页。",
      opening: "正在打开授权页…",
      opened: "已打开授权页：在网页上点「发起授权」，完成后面板会立即开始同步。",
      awaitingVerifier: "已收到授权页的校验参数，正在等待授权页完成领取…",
      receivingClaim: "已收到授权页的领取信息，正在完成连接…",
      claiming: "正在领取授权码…",
      exchanging: "正在完成连接…",
      connected: "已连接：开启自动同步后，打开页面会按间隔检查；也可随时手动同步。",
      connectedStored: "已连接：本机已保存同步凭据。",
      forgot: "已清除本机连接。要彻底撤销授权，请到网页「管理授权」页撤销该设备。",
      errors: {
        noPending: "没有进行中的授权，请先点「连接 JUFE Algo」。",
        verifierMissing: "没收到授权页的校验参数：请允许弹出窗口后重新点「连接 JUFE Algo」。",
        claimMissing: "没收到授权页的领取信息：请回到授权页重新点「发起授权」，或关闭弹窗后重新连接。",
        invalidClaimCode: "授权信息格式不对：请回到授权页重新点「发起授权」。",
        noPendingForClaim: "没有进行中的授权：请先点「连接 JUFE Algo」完成连接。",
        riskVersion: "授权规则已更新，请重新点「连接 JUFE Algo」并重新确认授权。",
        codeInvalid: "授权码无效或已使用，请重新点「连接 JUFE Algo」。",
        claimUsed: "领取码已被使用，请重新点「连接 JUFE Algo」。"
      }
    },
    sync: {
      initial: "尚未开始同步。",
      counting: "正在统计提交记录…",
      creating: "正在创建同步会话…",
      replayed: (page) => "已恢复上次同步，从第 " + page + " 页继续。",
      starting: "开始同步…",
      resuming: (page) => "继续上次同步，从第 " + page + " 页接着上传。",
      waiting: (seconds, page) => "限速等待 " + seconds + " 秒后继续（第 " + page + " 页）…",
      reading: (page) => "正在读取第 " + page + " 页…",
      uploaded: (pages, nextPage) => "已上传 " + pages + " 页，继续第 " + nextPage + " 页…",
      restarting: (restarts, max) => "远端记录发生变化，从第 1 页重扫（第 " + restarts + "/" + max + " 次）。",
      completed: (pages, records) => "同步完成：已上传 " + records + " 条记录（" + pages + " 页）。",
      paused: (page) => "已暂停：点「继续同步」从第 " + page + " 页接着上传。",
      cancelled: "已取消同步：下次点「继续同步」会从服务端断点继续。",
      interrupted: "上次同步未完成（离开页面或超过 30 分钟），不影响授权；开启自动同步时，下次打开页面会按间隔检查并继续，也可点「继续同步」。",
      restartingSession: "上次同步会话已结束，正在重新开始同步…"
    },
    errors: {
      loginRequired: {
        reason: "当前 OJ 页面未登录或登录已失效。",
        nextStep: "请在当前页面登录后点「重试」。"
      },
      challenge: {
        reason: "平台要求完成人机验证。",
        nextStep: "请先在平台页面手动完成验证，再点「重试」；插件不会自动重试。"
      },
      accountMismatch: {
        reason: "当前登录的 OJ 账号与授权账号不一致。",
        nextStep: "请换回已授权的账号后点「重试」；或先点「清除本机连接」，到网页撤销该平台授权后再点「连接 JUFE Algo」重新连接。"
      },
      accountConflict: {
        reason: "该授权已记录另一个 OJ 账号。",
        nextStep: "请先点「清除本机连接」，到网页撤销或解除该平台授权后再点「连接 JUFE Algo」，用当前账号重新连接。"
      },
      layoutChanged: {
        reason: "OJ 页面结构发生变化，插件无法解析。",
        nextStep: "请点「检查更新」升级脚本；仍失败请稍后再试。"
      },
      sourceInvalid: {
        reason: "OJ 页面解析结果异常。",
        nextStep: "请点「重试」；仍失败请点「检查更新」升级脚本。"
      },
      network: {
        reason: "无法连接 JUFE Algo 服务器（网络异常或被浏览器拦截）。",
        nextStep: "请检查网络后点「重试」。"
      },
      timeout: {
        reason: "请求超时，服务器没有及时响应。",
        nextStep: "请检查网络后点「重试」。"
      },
      upgradeRequired: {
        reason: "当前脚本版本过旧，服务端已不再支持。",
        nextStep: "请点「检查更新」升级脚本后再试。"
      },
      authorizationInvalid: {
        reason: "本机连接已失效（授权被撤销或设备已解绑）。",
        nextStep: "请点「连接 JUFE Algo」重新连接。"
      },
      sessionInvalid: {
        reason: "同步会话已结束。",
        nextStep: "请点「继续同步」重新开始；开启自动同步时，下次打开页面也会按间隔检查并继续。"
      },
      restartExceeded: {
        reason: "页面内容变化过于频繁，同步重启次数已达上限。",
        nextStep: "请稍后再点「重试」；已同步的数据不会丢失。"
      },
      limitExceeded: {
        reason: "同步数据量超过单次上限。",
        nextStep: "请稍后再试或联系管理员。"
      },
      pageOrder: {
        reason: "同步页顺序异常，已停止本次同步。",
        nextStep: "请点「重试」重新开始同步。"
      },
      digestMismatch: {
        reason: "同步数据校验不一致，已停止本次同步。",
        nextStep: "请点「重试」；仍失败请点「检查更新」升级脚本。"
      },
      riskVersion: {
        reason: "授权规则已更新。",
        nextStep: "请先点「清除本机连接」，到网页重新确认授权后再点「连接 JUFE Algo」重新连接。"
      },
      rateLimited: {
        reason: "操作过于频繁，服务器要求稍后再试。",
        nextStep: "请等待冷却倒计时结束，期间主按钮为「稍后重试」且不可点；结束后再点「重试」。"
      },
      busy: {
        reason: "已有同步正在进行。",
        nextStep: "请稍等片刻再点「重试」。"
      },
      server: {
        reason: "服务器暂时不可用。",
        nextStep: "请稍后点「重试」。"
      },
      requestRejected: {
        reason: "请求未通过服务端校验。",
        nextStep: "请点「重试」；仍失败请点「检查更新」升级脚本。"
      },
      protocol: {
        reason: "服务端响应格式不符合预期。",
        nextStep: "请点「检查更新」升级脚本；仍失败请稍后再试。"
      },
      invalidInput: {
        reason: "请求参数不符合插件要求。",
        nextStep: "请点「检查更新」升级脚本；仍失败请稍后再试。"
      },
      notFound: {
        reason: "同步会话不存在或已过期。",
        nextStep: "请点「重试」重新开始同步。"
      },
      noSession: {
        reason: "没有可继续的同步会话。",
        nextStep: "请点「重试」重新开始同步。"
      },
      pageUnavailable: {
        reason: "OJ 页面暂时不可用。",
        nextStep: "请稍后点「重试」。"
      },
      cancelled: {
        reason: "同步已取消。",
        nextStep: "点「继续同步」可从断点继续。"
      },
      unknown: {
        reason: "发生未知错误。",
        nextStep: "请稍后点「重试」；仍失败请点「检查更新」升级脚本。"
      }
    },
    protocol: {
      contexts: {
        init: "初始化插件客户端",
        digest: "计算分页摘要",
        claim: "领取授权码",
        token: "换取设备令牌",
        start: "创建同步会话",
        page: "上报同步分页",
        status: "查询同步会话"
      },
      detail: {
        baseUrlEmpty: "API 基址为空（应形如 https://example.org）。",
        baseUrlScheme: "API 基址必须以 http:// 或 https:// 开头。",
        protocolVersion: "协议版本必须是 ≥1 的整数。",
        timeout: "请求超时必须是正整数毫秒。",
        platform: "平台只能是 LUOGU、QOJ 或 ATCODER。",
        digest: "分页摘要必须是 64 位小写十六进制 SHA-256。",
        length: (label, min, max) => label + "长度应为 " + min + "~" + max + " 个字符。",
        perPageInteger: "per_page 必须是 ≥1 的整数。",
        perPageMax: (platform, max, current) => "平台 " + platform + " 每页最多 " + max + " 条（当前 " + current + "）。",
        remoteCount: (max) => "remote_count 必须是 0.." + max + " 的整数。",
        accountString: "account 必须是字符串。",
        accountTooLong: "account 不能超过 64 个字符。",
        pageInteger: "页码必须是 ≥1 的整数（1-based）。",
        recordsMax: (max) => "单页 records 不能超过 " + max + " 条。",
        hasNext: "has_next 必须是布尔值。",
        checkpointTooLong: "checkpoint 不能超过 128 个字符。",
        submittedAt: (index) => "第 " + index + " 条记录的 submitted_at 不是合法时间（应为 ISO-8601）。",
        noWebCrypto: "当前环境不支持 WebCrypto（crypto.subtle），无法计算 SHA-256；请升级浏览器。",
        noFetch: "当前环境没有可用的 fetch（GM 适配层负责注入 fetchImpl）。"
      },
      invalid: (context, detail) => context + "失败：" + detail,
      response: {
        missingField: (context, field) => context + "失败：服务端响应缺少字段 " + field + "。",
        notNumber: (context, field) => context + "失败：服务端响应字段 " + field + " 不是数字。",
        notBoolean: (context, field) => context + "失败：服务端响应字段 " + field + " 不是布尔值。",
        notObject: (context) => context + "失败：服务端响应不是 JSON 对象。",
        notJson: (context) => context + "失败：服务端响应不是合法 JSON。"
      },
      transport: {
        timeout: (context, seconds) => context + "失败：请求超时（" + seconds + " 秒），请检查网络后重试。",
        network: (context) => context + "失败：无法连接 JUFE Algo 服务器（网络异常或被浏览器拦截）。"
      },
      fallbackStatus(status) {
        switch (status) {
          case 400:
            return "请求参数不符合服务端要求。";
          case 401:
            return "插件连接已失效或授权已撤销，请重新连接。";
          case 403:
            return "没有权限执行该操作。";
          case 404:
            return "同步会话不存在或已过期，请重新发起同步。";
          case 409:
            return "当前状态不允许该操作，请稍后再试或重新发起同步。";
          case 413:
            return "上报内容过大。";
          case 415:
            return "请求格式不被支持。";
          case 422:
            return "请求内容未通过服务端校验，请重试或检查授权。";
          case 426:
            return "插件协议版本过旧，请升级插件到最新版本后重试。";
          case 429:
            return "请求过于频繁，请稍后再试。";
          case 500:
            return "服务器内部错误，请稍后再试。";
          case 502:
          case 503:
          case 504:
            return "服务器暂时不可用，请稍后再试。";
          default:
            return "服务端返回了未预期的状态码（HTTP " + status + "）。";
        }
      },
      restartExceeded: (prefix, maxRestarts) => prefix + "：同步重启次数已达上限（最多 " + maxRestarts + " 次），请稍后再试。",
      rateLimited: (prefix, base, retryAfterSeconds) => retryAfterSeconds === void 0 ? prefix + "：" + base : prefix + "：" + base + "（请在 " + retryAfterSeconds + " 秒后重试）",
      failed: (prefix, message) => prefix + "：" + message
    }
  };

  // packages/userscript/src/protocol.ts
  var PLUGIN_PROTOCOL_VERSION = 1;
  var PLUGIN_ENDPOINTS = {
    /** POST：claim_code → 一次性 plugin_code（公开，不读 Cookie）。 */
    claims: "/api/plugin/claims",
    /** POST：plugin_code + PKCE verifier → device token（永久有效至撤销）。 */
    tokens: "/api/plugin/tokens",
    /** POST：创建/恢复同步会话（201 新建 / 200 重放）。 */
    syncSessions: "/api/plugin/sync-sessions",
    /** GET：同步会话状态（可与 pages 端点并用同一 session token）。 */
    syncSession: (sessionId) => "/api/plugin/sync-sessions/" + encodeURIComponent(sessionId),
    /** POST：上报一页同步数据。 */
    syncSessionPages: (sessionId) => "/api/plugin/sync-sessions/" + encodeURIComponent(sessionId) + "/pages"
  };
  var PLUGIN_HEADERS = {
    /** 整数协议版本，必带。低于服务端最低版本 → 426 UPGRADE_REQUIRED。 */
    protocolVersion: "X-Plugin-Protocol-Version",
    /** device token（永久有效至撤销/解绑）：创建/恢复同步会话时带。 */
    deviceToken: "X-Plugin-Token",
    /** 同步会话 token（30 分钟 TTL）：pages / status 时带。 */
    sessionToken: "X-Plugin-Session-Token"
  };
  var PLUGIN_AUTHORIZATION_INVALID_CODE = "PLUGIN_AUTHORIZATION_INVALID";
  var PLUGIN_SYNC_SESSION_INVALID_CODE = "PLUGIN_SYNC_SESSION_INVALID";
  var PLUGIN_LEGACY_UNAUTHENTICATED_CODE = "UNAUTHENTICATED";
  var PLUGIN_SYNC_RESTART_EXCEEDED_CODE = "SYNC_RESTART_EXCEEDED";
  var PLUGIN_MAX_SYNC_RESTARTS = 3;
  var PLUGIN_MAX_RECORDS_PER_PAGE = 100;
  var PLUGIN_PER_PAGE_LIMITS = {
    LUOGU: PLUGIN_LIMITS.LUOGU.perPage,
    QOJ: PLUGIN_LIMITS.QOJ.perPage,
    ATCODER: PLUGIN_LIMITS.ATCODER.perPage
  };
  var DIGEST_FIELD_SEPARATOR = "";
  var DIGEST_RECORD_SEPARATOR = "";
  var PluginApiError = class extends Error {
    constructor(init) {
      super(init.message);
      __publicField(this, "kind");
      __publicField(this, "status");
      __publicField(this, "code");
      __publicField(this, "detail");
      __publicField(this, "credential");
      __publicField(this, "traceId");
      __publicField(this, "retryAfterSeconds");
      __publicField(this, "reason");
      this.name = "PluginApiError";
      this.kind = init.kind;
      this.status = init.status;
      this.code = init.code;
      this.detail = init.detail;
      this.credential = init.credential;
      this.traceId = init.traceId;
      this.retryAfterSeconds = init.retryAfterSeconds;
      this.reason = init.reason;
    }
  };
  function isSyncRestartExceeded(error) {
    return error instanceof PluginApiError && error.status === 409 && error.code === PLUGIN_SYNC_RESTART_EXCEEDED_CODE;
  }
  function isUnauthorizedError(error) {
    return error instanceof PluginApiError && error.status === 401;
  }
  function isAuthorizationInvalidError(error) {
    if (!isUnauthorizedError(error)) return false;
    if (error.code === PLUGIN_AUTHORIZATION_INVALID_CODE) return true;
    if (error.code === PLUGIN_SYNC_SESSION_INVALID_CODE) return false;
    if (error.credential === "device") return true;
    return false;
  }
  function isSessionInvalidError(error) {
    if (!isUnauthorizedError(error)) return false;
    if (error.code === PLUGIN_SYNC_SESSION_INVALID_CODE) return true;
    if (error.code === PLUGIN_AUTHORIZATION_INVALID_CODE) return false;
    if (error.credential === "session") return true;
    return false;
  }
  function toUserMessage(error) {
    if (error instanceof PluginApiError) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return copy.errors.unknown.reason + " " + copy.errors.unknown.nextStep;
  }
  var DEFAULT_TIMEOUT_MS = 15e3;
  var DEFAULT_CLIENT_KIND = "userscript";
  var MAX_CLAIM_CODE_LENGTH = 128;
  var MIN_CLAIM_CODE_LENGTH = 16;
  var MIN_CODE_VERIFIER_LENGTH = 43;
  var MAX_CODE_VERIFIER_LENGTH = 128;
  var MAX_CODE_LENGTH = 256;
  var MIN_REQUEST_ID_LENGTH = 8;
  var MAX_REQUEST_ID_LENGTH = 64;
  var MAX_REMOTE_COUNT = 1e7;
  var DIGEST_HEX_PATTERN = /^[0-9a-f]{64}$/;
  function invalidInput(context, detail) {
    return new PluginApiError({
      kind: "invalid-input",
      message: copy.protocol.invalid(context, detail)
    });
  }
  function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  function requireString(record, field, context) {
    const value = record[field];
    if (typeof value !== "string" || value === "") {
      throw new PluginApiError({
        kind: "protocol",
        message: copy.protocol.response.missingField(context, field)
      });
    }
    return value;
  }
  function requireNumber(record, field, context) {
    const value = record[field];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new PluginApiError({
        kind: "protocol",
        message: copy.protocol.response.notNumber(context, field)
      });
    }
    return value;
  }
  function requireBoolean(record, field, context) {
    const value = record[field];
    if (typeof value !== "boolean") {
      throw new PluginApiError({
        kind: "protocol",
        message: copy.protocol.response.notBoolean(context, field)
      });
    }
    return value;
  }
  function optionalString(record, field) {
    const value = record[field];
    return typeof value === "string" && value !== "" ? value : void 0;
  }
  function optionalNullableString(record, field) {
    const value = record[field];
    if (value === null) return null;
    return typeof value === "string" ? value : void 0;
  }
  function asRecord(value, context) {
    if (!isRecord(value)) {
      throw new PluginApiError({
        kind: "protocol",
        message: copy.protocol.response.notObject(context)
      });
    }
    return value;
  }
  function trimToLength(value, min, max, context, label) {
    const trimmed = value.trim();
    if (trimmed.length < min || trimmed.length > max) {
      throw invalidInput(context, copy.protocol.detail.length(label, min, max));
    }
    return trimmed;
  }
  function normalizeBaseUrl(raw) {
    const context = copy.protocol.contexts.init;
    if (typeof raw !== "string" || raw.trim() === "") {
      throw invalidInput(context, copy.protocol.detail.baseUrlEmpty);
    }
    const base = raw.trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(base)) {
      throw invalidInput(context, copy.protocol.detail.baseUrlScheme);
    }
    return base;
  }
  function normalizeProtocolVersionInput(raw) {
    if (raw === void 0) return PLUGIN_PROTOCOL_VERSION;
    if (!Number.isInteger(raw) || raw < 1) {
      throw invalidInput(copy.protocol.contexts.init, copy.protocol.detail.protocolVersion);
    }
    return raw;
  }
  function normalizeTimeout(raw) {
    if (raw === void 0) return DEFAULT_TIMEOUT_MS;
    if (!Number.isInteger(raw) || raw <= 0) {
      throw invalidInput(copy.protocol.contexts.init, copy.protocol.detail.timeout);
    }
    return raw;
  }
  function normalizePlatform(value) {
    if (!PLUGIN_PLATFORMS.includes(value)) {
      throw invalidInput(copy.protocol.contexts.start, copy.protocol.detail.platform);
    }
    return value;
  }
  function normalizeDigest(value) {
    const digest = value.trim().toLowerCase();
    if (!DIGEST_HEX_PATTERN.test(digest)) {
      throw invalidInput(copy.protocol.contexts.page, copy.protocol.detail.digest);
    }
    return digest;
  }
  function parseRetryAfter(response) {
    const raw = response.headers.get("Retry-After");
    if (!raw) return void 0;
    const trimmed = raw.trim();
    const seconds = Number.parseInt(trimmed, 10);
    if (Number.isInteger(seconds) && seconds >= 0) return seconds;
    const at = Date.parse(trimmed);
    if (Number.isFinite(at)) return Math.max(0, Math.ceil((at - Date.now()) / 1e3));
    return void 0;
  }
  function readProblem(value) {
    if (!isRecord(value)) return void 0;
    const problem = {};
    if (typeof value.type === "string") problem.type = value.type;
    if (typeof value.title === "string") problem.title = value.title;
    if (typeof value.status === "number") problem.status = value.status;
    if (typeof value.detail === "string") problem.detail = value.detail;
    if (typeof value.instance === "string") problem.instance = value.instance;
    if (typeof value.code === "string") problem.code = value.code;
    if (typeof value.trace_id === "string") problem.trace_id = value.trace_id;
    if (isRecord(value.metadata)) problem.metadata = value.metadata;
    return Object.keys(problem).length > 0 ? problem : void 0;
  }
  function kindForStatus(status) {
    if (status === 400) return "bad-request";
    if (status === 401) return "unauthorized";
    if (status === 404) return "not-found";
    if (status === 409) return "conflict";
    if (status === 422) return "unprocessable";
    if (status === 426) return "upgrade-required";
    if (status === 429) return "rate-limited";
    if (status >= 500) return "server";
    return "unknown";
  }
  function buildHttpErrorMessage(input) {
    const prefix = input.context + "失败";
    const detail = input.problem?.detail?.trim();
    if (input.problem?.code === PLUGIN_SYNC_RESTART_EXCEEDED_CODE) {
      return copy.protocol.restartExceeded(prefix, PLUGIN_MAX_SYNC_RESTARTS);
    }
    if (input.status === 429) {
      return copy.protocol.rateLimited(
        prefix,
        detail || copy.protocol.fallbackStatus(429),
        input.retryAfterSeconds
      );
    }
    return copy.protocol.failed(prefix, detail || copy.protocol.fallbackStatus(input.status));
  }
  async function readBody(response) {
    let text;
    try {
      text = await response.text();
    } catch {
      return { kind: "invalid" };
    }
    if (text.trim() === "") return { kind: "empty" };
    try {
      return { kind: "json", value: JSON.parse(text) };
    } catch {
      return { kind: "invalid" };
    }
  }
  function isAbortError(error) {
    return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
  }
  async function send(runtime, plan) {
    const url = runtime.baseUrl + plan.path;
    const headers = {
      Accept: "application/json",
      [PLUGIN_HEADERS.protocolVersion]: String(runtime.protocolVersion)
    };
    if (plan.headers) {
      for (const [name, value] of Object.entries(plan.headers)) headers[name] = value;
    }
    let body;
    if (plan.body !== void 0) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(plan.body);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), runtime.timeoutMs);
    let response;
    try {
      response = await runtime.fetchImpl(url, {
        method: plan.method,
        headers,
        body,
        signal: controller.signal,
        credentials: "omit",
        cache: "no-store"
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new PluginApiError({
          kind: "timeout",
          message: copy.protocol.transport.timeout(
            plan.context,
            Math.round(runtime.timeoutMs / 1e3)
          ),
          credential: plan.credential,
          reason: error
        });
      }
      throw new PluginApiError({
        kind: "network",
        message: copy.protocol.transport.network(plan.context),
        credential: plan.credential,
        reason: error
      });
    } finally {
      clearTimeout(timer);
    }
    const parsed = await readBody(response);
    if (!plan.okStatuses.includes(response.status)) {
      const problem = parsed.kind === "json" ? readProblem(parsed.value) : void 0;
      const retryAfterSeconds = parseRetryAfter(response);
      throw new PluginApiError({
        kind: kindForStatus(response.status),
        message: buildHttpErrorMessage({
          context: plan.context,
          status: response.status,
          problem,
          retryAfterSeconds
        }),
        status: response.status,
        code: problem?.code,
        detail: problem?.detail,
        credential: plan.credential,
        traceId: problem?.trace_id ?? response.headers.get("X-Request-ID") ?? void 0,
        retryAfterSeconds
      });
    }
    if (parsed.kind !== "json") {
      throw new PluginApiError({
        kind: "protocol",
        message: copy.protocol.response.notJson(plan.context),
        status: response.status,
        credential: plan.credential
      });
    }
    return { status: response.status, body: parsed.value, response };
  }
  function toClaimResponse(body, context) {
    const record = asRecord(body, context);
    const response = {
      plugin_code: requireString(record, "plugin_code", context),
      expires_at: requireString(record, "expires_at", context)
    };
    const challengeMethod = optionalString(record, "challenge_method");
    if (challengeMethod === "S256") response.challenge_method = "S256";
    return response;
  }
  function toTokenResponse(body, context) {
    const record = asRecord(body, context);
    const response = {
      token: requireString(record, "token", context),
      scope: requireString(record, "scope", context)
    };
    const expiresAt = optionalNullableString(record, "expires_at");
    if (typeof expiresAt === "string" && expiresAt !== "") response.expires_at = expiresAt;
    const riskVersion = optionalString(record, "risk_version");
    if (riskVersion !== void 0) response.risk_version = riskVersion;
    return response;
  }
  function toSyncLimits(value, context) {
    const record = asRecord(value, context);
    return {
      max_pages: requireNumber(record, "max_pages", context),
      max_records: requireNumber(record, "max_records", context),
      per_page: requireNumber(record, "per_page", context)
    };
  }
  var SYNC_SESSION_STATUSES = ["ACTIVE", "DONE", "TERMINATED"];
  function toSyncSession(body, context) {
    const record = asRecord(body, context);
    const rawStatus = record.status;
    const status = typeof rawStatus === "string" && SYNC_SESSION_STATUSES.includes(rawStatus) ? rawStatus : void 0;
    const rawToken = record.session_token;
    const sessionToken = typeof rawToken === "string" ? rawToken : "";
    if ((status === void 0 || status === "ACTIVE") && sessionToken === "") {
      requireString(record, "session_token", context);
    }
    const session = {
      session_id: requireString(record, "session_id", context),
      session_token: sessionToken,
      expected_page: requireNumber(record, "expected_page", context),
      page_delay_seconds: requireNumber(record, "page_delay_seconds", context),
      expires_at: requireString(record, "expires_at", context),
      limits: toSyncLimits(record.limits, context)
    };
    if (status !== void 0) session.status = status;
    return session;
  }
  function toPageReceipt(body, context) {
    const record = asRecord(body, context);
    const receipt = {
      page: requireNumber(record, "page", context),
      accepted: requireNumber(record, "accepted", context),
      duplicated: requireBoolean(record, "duplicated", context),
      completed: requireBoolean(record, "completed", context)
    };
    const nextExpectedPage = record.next_expected_page;
    if (typeof nextExpectedPage === "number" && Number.isFinite(nextExpectedPage)) {
      receipt.next_expected_page = nextExpectedPage;
    }
    const checkpoint = optionalNullableString(record, "checkpoint");
    if (checkpoint !== void 0) receipt.checkpoint = checkpoint;
    return receipt;
  }
  function toSessionState(body, context) {
    const record = asRecord(body, context);
    const state = {
      session_id: requireString(record, "session_id", context),
      platform: requireString(record, "platform", context),
      status: requireString(record, "status", context),
      pages_received: requireNumber(record, "pages_received", context),
      records_received: requireNumber(record, "records_received", context),
      expected_page: requireNumber(record, "expected_page", context),
      completed: requireBoolean(record, "completed", context),
      expires_at: requireString(record, "expires_at", context)
    };
    const checkpoint = optionalNullableString(record, "checkpoint");
    if (checkpoint !== void 0) state.checkpoint = checkpoint;
    const lastError = optionalNullableString(record, "last_error");
    if (lastError !== void 0) state.last_error = lastError;
    return state;
  }
  async function computePageDigest(records) {
    const canonical = records.map((record, index) => {
      const submittedMs = Date.parse(record.submitted_at);
      if (!Number.isFinite(submittedMs)) {
        throw invalidInput(
          copy.protocol.contexts.digest,
          copy.protocol.detail.submittedAt(index + 1)
        );
      }
      return record.external_submit_id + DIGEST_FIELD_SEPARATOR + record.problem_key + DIGEST_FIELD_SEPARATOR + record.verdict + DIGEST_FIELD_SEPARATOR + String(submittedMs);
    }).join(DIGEST_RECORD_SEPARATOR);
    return sha256Hex(canonical);
  }
  async function sha256Hex(input) {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      throw invalidInput(copy.protocol.contexts.digest, copy.protocol.detail.noWebCrypto);
    }
    const bytes = new TextEncoder().encode(input);
    const buffer = await subtle.digest("SHA-256", bytes);
    const view = new Uint8Array(buffer);
    let hex = "";
    for (const byte of view) hex += byte.toString(16).padStart(2, "0");
    return hex;
  }
  function createRequestId() {
    const bytes = new Uint8Array(16);
    const cryptoObject = globalThis.crypto;
    if (cryptoObject?.getRandomValues) {
      cryptoObject.getRandomValues(bytes);
    } else {
      for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = Math.floor(Math.random() * 256);
      }
    }
    let id = "";
    for (const byte of bytes) id += byte.toString(16).padStart(2, "0");
    return id;
  }
  function createPluginClient(options) {
    const baseUrl = normalizeBaseUrl(options.baseUrl);
    const protocolVersion = normalizeProtocolVersionInput(options.protocolVersion);
    const timeoutMs = normalizeTimeout(options.timeoutMs);
    const clientKind = (options.clientKind ?? DEFAULT_CLIENT_KIND).trim();
    const clientVersion = options.clientVersion?.trim() || void 0;
    const riskVersion = options.riskVersion?.trim() || void 0;
    const runtime = {
      baseUrl,
      protocolVersion,
      timeoutMs,
      fetchImpl: resolveFetch(options.fetchImpl)
    };
    const tokenContext = copy.protocol.contexts.token;
    const sessionContext = copy.protocol.contexts.start;
    const pageContext = copy.protocol.contexts.page;
    const statusContext = copy.protocol.contexts.status;
    return {
      baseUrl,
      protocolVersion,
      async claim(input) {
        const context = copy.protocol.contexts.claim;
        const claimCode = trimToLength(
          input.claimCode,
          MIN_CLAIM_CODE_LENGTH,
          MAX_CLAIM_CODE_LENGTH,
          context,
          "领取码"
        );
        const outcome = await send(runtime, {
          method: "POST",
          path: PLUGIN_ENDPOINTS.claims,
          context,
          credential: "none",
          body: { claim_code: claimCode },
          okStatuses: [200]
        });
        return toClaimResponse(outcome.body, context);
      },
      async exchangeToken(input) {
        const code = trimToLength(input.code, 1, MAX_CODE_LENGTH, tokenContext, "一次性 code");
        const codeVerifier = trimToLength(
          input.codeVerifier,
          MIN_CODE_VERIFIER_LENGTH,
          MAX_CODE_VERIFIER_LENGTH,
          tokenContext,
          "PKCE code_verifier"
        );
        const body = {
          code,
          code_verifier: codeVerifier
        };
        if (clientKind) body.client_kind = clientKind;
        if (clientVersion) body.client_version = clientVersion;
        const effectiveRiskVersion = input.riskVersion?.trim() || riskVersion;
        if (effectiveRiskVersion) body.risk_version = effectiveRiskVersion;
        const outcome = await send(runtime, {
          method: "POST",
          path: PLUGIN_ENDPOINTS.tokens,
          context: tokenContext,
          credential: "none",
          body,
          okStatuses: [200]
        });
        return toTokenResponse(outcome.body, tokenContext);
      },
      async createSyncSession(input) {
        const token = trimToLength(input.token, 1, 256, sessionContext, "device token");
        const platform = normalizePlatform(input.platform);
        const requestId = trimToLength(
          input.requestId,
          MIN_REQUEST_ID_LENGTH,
          MAX_REQUEST_ID_LENGTH,
          sessionContext,
          "request_id"
        );
        if (!Number.isInteger(input.perPage) || input.perPage < 1) {
          throw invalidInput(sessionContext, copy.protocol.detail.perPageInteger);
        }
        const perPageMax = PLUGIN_PER_PAGE_LIMITS[platform];
        if (input.perPage > perPageMax) {
          throw invalidInput(
            sessionContext,
            copy.protocol.detail.perPageMax(platform, perPageMax, input.perPage)
          );
        }
        if (!Number.isInteger(input.remoteCount) || input.remoteCount < 0 || input.remoteCount > MAX_REMOTE_COUNT) {
          throw invalidInput(sessionContext, copy.protocol.detail.remoteCount(MAX_REMOTE_COUNT));
        }
        let account;
        if (input.account !== void 0 && input.account !== null) {
          if (typeof input.account !== "string") {
            throw invalidInput(sessionContext, copy.protocol.detail.accountString);
          }
          const trimmed = input.account.trim();
          if (trimmed.length > 64) {
            throw invalidInput(sessionContext, copy.protocol.detail.accountTooLong);
          }
          if (trimmed) account = trimmed;
        }
        const outcome = await send(runtime, {
          method: "POST",
          path: PLUGIN_ENDPOINTS.syncSessions,
          context: sessionContext,
          credential: "device",
          headers: { [PLUGIN_HEADERS.deviceToken]: token },
          body: {
            platform,
            request_id: requestId,
            per_page: input.perPage,
            remote_count: input.remoteCount,
            ...account ? { account } : {}
          },
          okStatuses: [200, 201]
        });
        const session = {
          session: toSyncSession(outcome.body, sessionContext),
          replayed: outcome.status === 200
        };
        const location = outcome.response.headers.get("Location");
        if (location) session.location = location;
        return session;
      },
      async submitPage(input) {
        const sessionToken = trimToLength(input.sessionToken, 1, 256, pageContext, "会话 token");
        const sessionId = trimToLength(input.sessionId, 1, 128, pageContext, "会话 id");
        if (!Number.isInteger(input.page) || input.page < 1) {
          throw invalidInput(pageContext, copy.protocol.detail.pageInteger);
        }
        const records = input.records;
        if (!Array.isArray(records) || records.length > PLUGIN_MAX_RECORDS_PER_PAGE) {
          throw invalidInput(
            pageContext,
            copy.protocol.detail.recordsMax(PLUGIN_MAX_RECORDS_PER_PAGE)
          );
        }
        if (typeof input.hasNext !== "boolean") {
          throw invalidInput(pageContext, copy.protocol.detail.hasNext);
        }
        let checkpoint;
        if (input.checkpoint !== void 0 && input.checkpoint !== null) {
          const trimmed = input.checkpoint.trim();
          if (trimmed.length > 128) {
            throw invalidInput(pageContext, copy.protocol.detail.checkpointTooLong);
          }
          checkpoint = trimmed;
        } else {
          checkpoint = input.checkpoint;
        }
        const digest = input.digest ? normalizeDigest(input.digest) : await computePageDigest(records);
        const outcome = await send(runtime, {
          method: "POST",
          path: PLUGIN_ENDPOINTS.syncSessionPages(sessionId),
          context: pageContext,
          credential: "session",
          headers: { [PLUGIN_HEADERS.sessionToken]: sessionToken },
          body: {
            page: input.page,
            records,
            digest,
            has_next: input.hasNext,
            ...checkpoint !== void 0 ? { checkpoint } : {}
          },
          okStatuses: [200]
        });
        return toPageReceipt(outcome.body, pageContext);
      },
      async getSyncSession(input) {
        const sessionToken = trimToLength(input.sessionToken, 1, 256, statusContext, "会话 token");
        const sessionId = trimToLength(input.sessionId, 1, 128, statusContext, "会话 id");
        const outcome = await send(runtime, {
          method: "GET",
          path: PLUGIN_ENDPOINTS.syncSession(sessionId),
          context: statusContext,
          credential: "session",
          headers: { [PLUGIN_HEADERS.sessionToken]: sessionToken },
          okStatuses: [200]
        });
        return toSessionState(outcome.body, statusContext);
      }
    };
  }
  function resolveFetch(impl) {
    if (impl) return impl;
    const globalFetch = globalThis.fetch;
    if (typeof globalFetch !== "function") {
      throw invalidInput(copy.protocol.contexts.init, copy.protocol.detail.noFetch);
    }
    return (url, init) => globalFetch(url, init);
  }

  // packages/userscript/src/auth.ts
  var PLUGIN_CLIENT_KIND = "userscript";
  var PLUGIN_RISK_VERSION = "2026-12-04-v1";
  var AUTHORIZE_PAGE_PATH = PLUGIN_AUTHORIZE_PATH;
  var AUTHORIZE_MESSAGE_PKCE = PLUGIN_MESSAGE_PKCE;
  var AUTHORIZE_MESSAGE_CLAIM = PLUGIN_MESSAGE_CLAIM;
  var CLAIM_POLL_INTERVAL_MS = 1500;
  var CLAIM_POLL_MAX_ATTEMPTS = 20;
  var AUTHORIZE_POPUP_WIDTH = 520;
  var AUTHORIZE_POPUP_HEIGHT = 720;
  var PKCE_VERIFIER_PATTERN = /^[A-Za-z0-9_-]{43,128}$/;
  var CLAIM_CODE_MIN_LENGTH = 16;
  var CLAIM_CODE_MAX_LENGTH = 128;
  function base64Url(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function requireCrypto() {
    const cryptoApi = globalThis.crypto;
    if (!cryptoApi?.getRandomValues) {
      throw new Error("当前环境缺少 crypto.getRandomValues，无法生成 PKCE 参数");
    }
    return cryptoApi;
  }
  function createCodeVerifier() {
    const bytes = new Uint8Array(32);
    requireCrypto().getRandomValues(bytes);
    return base64Url(bytes);
  }
  async function createCodeChallenge(verifier) {
    const cryptoApi = globalThis.crypto;
    if (!cryptoApi?.subtle) {
      throw new Error("当前环境缺少 crypto.subtle，无法计算 PKCE challenge");
    }
    const digest = await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    return base64Url(new Uint8Array(digest));
  }
  async function createPkcePair() {
    const verifier = createCodeVerifier();
    const challenge = await createCodeChallenge(verifier);
    return { verifier, challenge };
  }
  function createAuthorizeState() {
    const bytes = new Uint8Array(24);
    requireCrypto().getRandomValues(bytes);
    return base64Url(bytes);
  }
  function buildAuthorizeUrl(input) {
    const base = input.apiOrigin.trim().replace(/\/+$/, "");
    const query = new URLSearchParams({
      state: input.state,
      code_challenge: input.codeChallenge,
      code_challenge_method: "S256",
      platform: input.platform,
      client_kind: PLUGIN_CLIENT_KIND,
      client_version: input.clientVersion,
      scope: PLUGIN_SCOPE
    });
    if (input.openerOrigin) query.set("origin", input.openerOrigin);
    return base + AUTHORIZE_PAGE_PATH + "?" + query.toString();
  }
  function buildPopupFeatures(width = AUTHORIZE_POPUP_WIDTH, height = AUTHORIZE_POPUP_HEIGHT) {
    const left = Math.max(0, Math.round((globalThis.screen?.width ?? width * 2) / 2 - width / 2));
    const top = Math.max(0, Math.round((globalThis.screen?.height ?? height * 2) / 2 - height / 2));
    return "popup=yes,width=" + width + ",height=" + height + ",left=" + left + ",top=" + top;
  }
  function isRecordValue(value) {
    return typeof value === "object" && value !== null;
  }
  function evaluateAuthorizeMessage(input) {
    const event = input.event ?? {};
    const expectedOrigin = input.apiOrigin.trim().replace(/\/+$/, "");
    if (typeof event.origin !== "string" || event.origin !== expectedOrigin) {
      return { accept: false, reason: "origin_mismatch" };
    }
    if (!isRecordValue(event.data)) return { accept: false, reason: "invalid_payload" };
    const data = event.data;
    if (data.type === AUTHORIZE_MESSAGE_PKCE) {
      const verifier = typeof data.code_verifier === "string" ? data.code_verifier : "";
      if (!PKCE_VERIFIER_PATTERN.test(verifier)) return { accept: false, reason: "invalid_payload" };
      const platform = asPluginPlatform(data.platform);
      if (input.expectedPlatform && platform && platform !== input.expectedPlatform) {
        return { accept: false, reason: "platform_mismatch" };
      }
      return { accept: true, kind: "pkce", platform, verifier };
    }
    if (data.type === AUTHORIZE_MESSAGE_CLAIM) {
      const claimCode = typeof data.claim_code === "string" ? data.claim_code.trim() : "";
      if (!CLAIM_CODE_PATTERN.test(claimCode)) return { accept: false, reason: "invalid_payload" };
      const platform = asPluginPlatform(data.platform);
      if (input.expectedPlatform && platform && platform !== input.expectedPlatform) {
        return { accept: false, reason: "platform_mismatch" };
      }
      const expiresAt = typeof data.expires_at === "string" ? data.expires_at : void 0;
      return { accept: true, kind: "claim", platform, claimCode, expiresAt };
    }
    return { accept: false, reason: "invalid_payload" };
  }
  function isRetryableClaimError(error) {
    if (!(error instanceof PluginApiError)) return false;
    if (error.kind === "network" || error.kind === "timeout") return true;
    if (error.kind === "rate-limited" || error.kind === "server") return true;
    if (error.kind === "conflict") return error.code === "IDEMPOTENCY_IN_PROGRESS";
    return false;
  }
  async function claimWithRetry(options) {
    const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    const intervalMs = options.intervalMs ?? CLAIM_POLL_INTERVAL_MS;
    const maxAttempts = Math.max(1, options.maxAttempts ?? CLAIM_POLL_MAX_ATTEMPTS);
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      options.onAttempt?.(attempt);
      try {
        return await options.client.claim({ claimCode: options.claimCode });
      } catch (error) {
        lastError = error;
        if (!isRetryableClaimError(error) || attempt === maxAttempts) throw error;
        await sleep(intervalMs);
      }
    }
    throw lastError;
  }
  var CLAIM_CODE_PATTERN = new RegExp(
    "^[A-Za-z0-9_-]{" + CLAIM_CODE_MIN_LENGTH + "," + CLAIM_CODE_MAX_LENGTH + "}$"
  );
  function createAuthorizationFlow(deps) {
    const now = deps.now ?? (() => Date.now());
    const originOf = deps.locationOrigin ?? (() => globalThis.location?.origin ?? "");
    const openPopup = deps.openPopup ?? ((url, target, features) => {
      globalThis.open?.(url, target, features);
    });
    const riskVersion = deps.riskVersion ?? PLUGIN_RISK_VERSION;
    let pending = null;
    let snapshot = {
      phase: "idle",
      platform: null,
      message: copy.auth.idle
    };
    const emit = (next) => {
      snapshot = next;
      deps.onChange?.(snapshot);
      return snapshot;
    };
    const authorizationErrorMessage = (error) => {
      if (error instanceof PluginApiError) {
        const detail = error.detail ?? "";
        if (error.kind === "upgrade-required") {
          return copy.errors.upgradeRequired.reason + " " + copy.errors.upgradeRequired.nextStep;
        }
        if (error.status === 422 && (detail.includes("授权规则") || error.message.includes("授权规则"))) {
          return copy.auth.errors.riskVersion;
        }
        if (error.kind === "unauthorized") return copy.auth.errors.codeInvalid;
        if (error.code === "ALREADY_EXISTS") return copy.auth.errors.claimUsed;
      }
      return toUserMessage(error);
    };
    const fail = (platform, error, errorCode) => {
      const message = authorizationErrorMessage(error);
      emit({ phase: "error", platform, message, errorCode });
      return { ok: false, message };
    };
    const exchangePending = async (code) => {
      if (!pending) {
        return fail(null, new Error(copy.auth.errors.noPending), "NO_PENDING");
      }
      const platform = pending.platform;
      const verifier = pending.pageVerifier ?? pending.localVerifier;
      if (!verifier) {
        return fail(platform, new Error(copy.auth.errors.verifierMissing), "PKCE_VERIFIER_MISSING");
      }
      emit({ phase: "exchanging", platform, message: copy.auth.exchanging });
      try {
        const response = await deps.client.exchangeToken({
          code,
          codeVerifier: verifier,
          riskVersion: riskVersion || void 0
        });
        const token = {
          token: response.token,
          ...response.expires_at ? { expiresAt: response.expires_at } : {},
          platform,
          scope: response.scope,
          savedAt: now()
        };
        deps.tokens.save(platform, token);
        pending = null;
        emit({
          phase: "connected",
          platform,
          message: copy.auth.connected
        });
        return { ok: true, message: snapshot.message, token };
      } catch (error) {
        return fail(
          platform,
          error,
          error instanceof PluginApiError ? error.code : "TOKEN_EXCHANGE_FAILED"
        );
      }
    };
    const claimPendingCode = async () => {
      if (!pending) throw new Error(copy.auth.errors.noPending);
      const claimCode = pending.claimCode;
      if (!claimCode) {
        throw new Error(copy.auth.errors.claimMissing);
      }
      const response = await claimWithRetry({
        client: deps.client,
        claimCode,
        sleep: deps.sleep,
        intervalMs: deps.claimIntervalMs,
        maxAttempts: deps.claimMaxAttempts
      });
      return response.plugin_code;
    };
    const flow = {
      async begin(platform) {
        emit({ phase: "awaiting-claim-code", platform, message: copy.auth.opening });
        let pair;
        try {
          pair = await createPkcePair();
        } catch (error) {
          const result = fail(platform, error, "PKCE_UNAVAILABLE");
          throw new Error(result.message, { cause: error });
        }
        const state = createAuthorizeState();
        const url = buildAuthorizeUrl({
          apiOrigin: deps.apiOrigin,
          platform,
          state,
          codeChallenge: pair.challenge,
          clientVersion: deps.clientVersion,
          openerOrigin: originOf()
        });
        pending = {
          platform,
          state,
          localVerifier: pair.verifier,
          openedAt: now()
        };
        const target = "jufe-authorize-" + Math.random().toString(36).slice(2, 10);
        try {
          openPopup(url, target, buildPopupFeatures());
        } catch {
        }
        emit({
          phase: "awaiting-claim-code",
          platform,
          message: copy.auth.opened
        });
        return { authorizationUrl: url, state };
      },
      acceptMessage(event) {
        const verdict = evaluateAuthorizeMessage({
          event,
          apiOrigin: deps.apiOrigin,
          expectedState: pending?.state,
          expectedPlatform: pending?.platform ?? null
        });
        if (!verdict.accept) return verdict;
        if (!pending) {
          return { accept: false, reason: "state_mismatch" };
        }
        if (verdict.kind === "pkce") {
          pending.pageVerifier = verdict.verifier;
          emit({
            phase: "awaiting-claim-code",
            platform: pending.platform,
            message: copy.auth.awaitingVerifier
          });
          return verdict;
        }
        if (verdict.kind === "claim") {
          pending.claimCode = verdict.claimCode;
          emit({
            phase: "claiming",
            platform: pending.platform,
            message: copy.auth.receivingClaim
          });
          void flow.submitClaimCode(verdict.claimCode, pending.platform);
          return verdict;
        }
        return verdict;
      },
      async submitClaimCode(claimCode, platform) {
        const trimmed = String(claimCode ?? "").trim();
        if (!CLAIM_CODE_PATTERN.test(trimmed)) {
          emit({
            phase: "error",
            platform: pending?.platform ?? platform ?? snapshot.platform,
            message: copy.auth.errors.invalidClaimCode,
            errorCode: "INVALID_CLAIM_CODE"
          });
          return { ok: false, message: snapshot.message };
        }
        if (!pending) {
          if (!platform) {
            emit({
              phase: "error",
              platform: null,
              message: copy.auth.errors.noPendingForClaim,
              errorCode: "NO_PENDING"
            });
            return { ok: false, message: snapshot.message };
          }
          emit({ phase: "claiming", platform, message: copy.auth.claiming });
          pending = {
            platform,
            state: "",
            localVerifier: "",
            claimCode: trimmed,
            openedAt: now()
          };
        } else {
          pending.claimCode = trimmed;
          emit({ phase: "claiming", platform: pending.platform, message: copy.auth.claiming });
        }
        let code;
        try {
          code = await claimPendingCode();
        } catch (error) {
          return fail(
            pending.platform,
            error,
            error instanceof PluginApiError ? error.code : "CLAIM_FAILED"
          );
        }
        return exchangePending(code);
      },
      forget(platform) {
        deps.tokens.clear(platform);
        if (pending && pending.platform === platform) pending = null;
        emit({
          phase: "idle",
          platform,
          message: copy.auth.forgot
        });
      },
      token(platform) {
        return deps.tokens.load(platform);
      },
      snapshot() {
        return snapshot;
      }
    };
    const platformHint = snapshot.platform;
    if (!platformHint) {
      for (const platform of PLUGIN_PLATFORMS) {
        const stored = flow.token(platform);
        if (stored) {
          snapshot = {
            phase: "connected",
            platform,
            message: copy.auth.connectedStored
          };
          break;
        }
      }
    }
    return flow;
  }

  // packages/userscript/src/gm.ts
  function resolveGmGlobals(scope = globalThis) {
    const candidate = scope ?? {};
    const globals = {};
    if (typeof candidate.GM_getValue === "function") {
      globals.getValue = candidate.GM_getValue;
    }
    if (typeof candidate.GM_setValue === "function") {
      globals.setValue = candidate.GM_setValue;
    }
    if (typeof candidate.GM_deleteValue === "function") {
      globals.deleteValue = candidate.GM_deleteValue;
    }
    if (typeof candidate.GM_xmlhttpRequest === "function") {
      globals.xmlHttpRequest = candidate.GM_xmlhttpRequest;
    }
    return globals;
  }
  function createMemoryStore(initial) {
    const map = new Map(Object.entries(initial ?? {}));
    return {
      persistent: false,
      get: (key) => map.get(key),
      set: (key, value) => {
        map.set(key, value);
      },
      remove: (key) => {
        map.delete(key);
      }
    };
  }
  function createKeyValueStore(gm) {
    if (!gm.getValue || !gm.setValue || !gm.deleteValue) return createMemoryStore();
    return {
      persistent: true,
      get: (key) => {
        try {
          return gm.getValue?.(key, void 0);
        } catch {
          return void 0;
        }
      },
      set: (key, value) => {
        try {
          gm.setValue?.(key, value);
        } catch {
        }
      },
      remove: (key) => {
        try {
          gm.deleteValue?.(key);
        } catch {
        }
      }
    };
  }
  function tokenStorageKey(apiOrigin, platform) {
    return "jufe-algo.token." + normalizeOriginKey(apiOrigin) + "." + platform;
  }
  function normalizeOriginKey(apiOrigin) {
    return apiOrigin.trim().replace(/\/+$/, "");
  }
  function readStoredToken(raw, platform) {
    let value = raw;
    if (typeof raw === "string") {
      try {
        value = JSON.parse(raw);
      } catch {
        return null;
      }
    }
    if (!value || typeof value !== "object") return null;
    const record = value;
    const token = typeof record.token === "string" ? record.token : "";
    if (!token) return null;
    const expiresAt = typeof record.expiresAt === "string" ? record.expiresAt : void 0;
    return {
      token,
      ...expiresAt ? { expiresAt } : {},
      platform,
      scope: typeof record.scope === "string" ? record.scope : void 0,
      savedAt: typeof record.savedAt === "number" ? record.savedAt : 0
    };
  }
  function createTokenStore(store, apiOrigin) {
    const key = (platform) => tokenStorageKey(apiOrigin, platform);
    return {
      load: (platform) => readStoredToken(store.get(key(platform)), platform),
      save: (platform, token) => store.set(key(platform), token),
      clear: (platform) => store.remove(key(platform)),
      clearAll: () => {
        for (const platform of PLUGIN_PLATFORMS) store.remove(key(platform));
      }
    };
  }
  function parseResponseHeaders(raw) {
    const headers = {};
    if (!raw) return headers;
    for (const line of raw.split(/\r?\n/)) {
      const index = line.indexOf(":");
      if (index <= 0) continue;
      const name = line.slice(0, index).trim().toLowerCase();
      const value = line.slice(index + 1).trim();
      if (name) headers[name] = value;
    }
    return headers;
  }
  function abortError(message = "请求已取消") {
    const error = new Error(message);
    error.name = "AbortError";
    return error;
  }
  function normalizeRequestHeaders(headers) {
    if (!headers) return {};
    if (typeof Headers !== "undefined" && headers instanceof Headers) {
      const record2 = {};
      headers.forEach((value, name) => {
        record2[name.toLowerCase()] = value;
      });
      return record2;
    }
    if (Array.isArray(headers)) {
      const record2 = {};
      for (const [name, value] of headers) record2[String(name).toLowerCase()] = String(value);
      return record2;
    }
    const record = {};
    for (const [name, value] of Object.entries(headers)) {
      record[name.toLowerCase()] = String(value);
    }
    return record;
  }
  function toFetchResponse(response) {
    const headers = parseResponseHeaders(response.responseHeaders);
    const text = typeof response.responseText === "string" ? response.responseText : "";
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      statusText: response.statusText ?? "",
      headers: {
        get: (name) => headers[name.toLowerCase()] ?? null
      },
      text: async () => text,
      json: async () => JSON.parse(text)
    };
  }
  function createGmFetch(xmlHttpRequest, defaultTimeoutMs = 15e3) {
    return (url, init) => new Promise((resolve, reject) => {
      const signal = init.signal;
      if (signal?.aborted) {
        reject(abortError());
        return;
      }
      const headers = normalizeRequestHeaders(init.headers);
      let settled = false;
      let handle;
      const onAbort = () => {
        handle?.abort?.();
        finish(() => reject(abortError()));
      };
      const finish = (fn) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        fn();
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      try {
        handle = xmlHttpRequest({
          method: (init.method ?? "GET").toUpperCase(),
          url,
          headers,
          data: typeof init.body === "string" ? init.body : void 0,
          timeout: defaultTimeoutMs,
          anonymous: true,
          onload: (response) => finish(() => resolve(toFetchResponse(response))),
          onerror: () => finish(() => reject(new Error("GM_xmlhttpRequest 网络错误（无法连接服务器）"))),
          ontimeout: () => finish(() => reject(abortError("请求超时"))),
          onabort: () => finish(() => reject(abortError()))
        });
      } catch (error) {
        finish(() => reject(error));
      }
    });
  }
  function resolveFetchImpl(gm, fallbackTimeoutMs = 15e3) {
    if (gm.xmlHttpRequest) return createGmFetch(gm.xmlHttpRequest, fallbackTimeoutMs);
    const globalFetch = globalThis.fetch;
    if (typeof globalFetch === "function") return globalFetch.bind(globalThis);
    throw new Error("当前环境没有可用的网络能力（既没有 GM_xmlhttpRequest 也没有 fetch）");
  }

  // packages/userscript/src/ojpages/types.ts
  var OjPageError = class extends Error {
    constructor(code, message) {
      super(message);
      __publicField(this, "code");
      this.name = "OjPageError";
      this.code = code;
    }
  };
  function asRecord2(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
  }
  function positiveInteger(value) {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : void 0;
  }
  function nonNegativeInteger(value) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : void 0;
  }
  function numericUid(value) {
    if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
    if (typeof value === "string" && /^[1-9][0-9]*$/.test(value)) return value;
    return void 0;
  }

  // packages/userscript/src/luoguLanguages.ts
  var LUOGU_LANGUAGE_NAMES = {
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
    34: "C++23"
  };
  var LUOGU_LANGUAGE_FALLBACK = "Others";
  function luoguLanguageName(language) {
    return LUOGU_LANGUAGE_NAMES[language] ?? LUOGU_LANGUAGE_FALLBACK;
  }

  // packages/userscript/src/ojpages/luogu.ts
  function luoguStatusToVerdict(status) {
    switch (status) {
      case 12:
        return "AC";
      case 2:
        return "COMPILE_ERROR";
      case 3:
        return "OUTPUT_LIMIT_EXCEEDED";
      case 4:
        return "MEMORY_LIMIT_EXCEEDED";
      case 5:
        return "TIME_LIMIT_EXCEEDED";
      case 6:
      case 11:
      case 14:
        return "WRONG_ANSWER";
      case 7:
        return "RUNTIME_ERROR";
      default:
        return "UNKNOWN";
    }
  }
  function extractLuoguContext(html) {
    if (/<title[^>]*>[^<]*(?:登录|login)[^<]*<\/title>/i.test(html)) {
      throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。");
    }
    const injected = /window\._feInjection\s*=\s*JSON\.parse\(decodeURIComponent\("((?:\\.|[^"\\])*)"\)\)/s.exec(
      html
    )?.[1];
    if (injected) {
      try {
        const context = asRecord2(JSON.parse(decodeURIComponent(injected)));
        if (context) return context;
      } catch {
      }
      throw new OjPageError("LAYOUT_CHANGED", "洛谷页面结构发生变化，插件无法解析；请升级插件版本。");
    }
    const lentille = /<script\b[^>]*\bid=["']lentille-context["'][^>]*>([\s\S]*?)<\/script\s*>/i.exec(
      html
    )?.[1];
    if (lentille) {
      try {
        const parsed = asRecord2(JSON.parse(lentille.trim()));
        if (parsed) {
          const nested = asRecord2(parsed.data);
          return nested ? { ...parsed, data: nested } : parsed;
        }
      } catch {
      }
    }
    throw new OjPageError("LAYOUT_CHANGED", "洛谷页面结构发生变化，插件无法解析；请升级插件版本。");
  }
  function parseLuoguCurrentUid(html) {
    const context = extractLuoguContext(html);
    const data = asRecord2(context.data);
    const direct = asRecord2(context.currentUser) ?? asRecord2(context.user) ?? asRecord2(data?.currentUser) ?? asRecord2(data?.user);
    const uid = numericUid(direct?.uid);
    if (!uid) throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。");
    return uid;
  }
  function readLuoguUidCookie(cookie) {
    const value = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("_uid="))?.slice(5);
    return value && /^[1-9][0-9]*$/.test(value) ? value : void 0;
  }
  function currentPageLuoguUid(html) {
    if (!html) return void 0;
    try {
      return parseLuoguCurrentUid(html);
    } catch {
      return void 0;
    }
  }
  function isLuoguLoginContext(context) {
    const data = asRecord2(context.data);
    const error = asRecord2(data?.error);
    const errorData = asRecord2(data?.errorData) ?? asRecord2(error?.errorData);
    return data?.needLogin === 1 || error?.needLogin === 1 || errorData?.needLogin === 1 || error?.errorType === "LuoguWeb\\Spilopelia\\Exception\\UserUnloginException";
  }
  function parseLuoguRecordPage(html, options) {
    const context = extractLuoguContext(html);
    if (isLuoguLoginContext(context)) {
      throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。");
    }
    const data = asRecord2(context.data);
    const currentData = asRecord2(context.currentData);
    const container = asRecord2(currentData?.records) ?? asRecord2(data?.records);
    const rawRecords = container?.result;
    const perPage = positiveInteger(container?.perPage);
    const remoteCount = nonNegativeInteger(container?.count);
    if (!Array.isArray(rawRecords) || perPage === void 0 || remoteCount === void 0) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。"
      );
    }
    if (perPage > 20 || rawRecords.length > perPage) {
      throw new OjPageError("LAYOUT_CHANGED", "洛谷记录页每页条数异常，插件已停止解析。");
    }
    if (rawRecords.length === 0 && remoteCount > (options.page - 1) * perPage) {
      throw new OjPageError("PAGE_UNAVAILABLE", "洛谷记录页返回空页但仍有记录，请稍后重试。");
    }
    const records = [];
    const seen = /* @__PURE__ */ new Set();
    for (const raw of rawRecords) {
      const record = asRecord2(raw);
      const problem = asRecord2(record?.problem);
      const user = asRecord2(record?.user);
      if (!record || !problem || !user) {
        throw new OjPageError(
          "LAYOUT_CHANGED",
          "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。"
        );
      }
      const rowUid = numericUid(user.uid);
      if (rowUid !== options.expectedUid) {
        throw new OjPageError(
          "ACCOUNT_MISMATCH",
          "洛谷记录页里的提交不属于当前登录账号，已停止同步。"
        );
      }
      const submitId = positiveInteger(record.id);
      const submitTime = positiveInteger(record.submitTime);
      const language = nonNegativeInteger(record.language);
      const status = typeof record.status === "number" && Number.isSafeInteger(record.status) ? record.status : void 0;
      const title = typeof problem.title === "string" ? problem.title : problem.name;
      const pid = typeof problem.pid === "string" ? problem.pid : "";
      if (submitId === void 0 || submitTime === void 0 || language === void 0 || status === void 0 || !/^[A-Za-z0-9_-]{1,64}$/.test(pid) || typeof title !== "string") {
        throw new OjPageError(
          "LAYOUT_CHANGED",
          "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。"
        );
      }
      const externalId = String(submitId);
      if (seen.has(externalId)) {
        throw new OjPageError("LAYOUT_CHANGED", "洛谷记录页出现重复提交号，插件已停止解析。");
      }
      seen.add(externalId);
      records.push({
        external_submit_id: externalId,
        problem_key: pid,
        problem_name: title.slice(0, 200),
        verdict: luoguStatusToVerdict(status),
        language: luoguLanguageName(language),
        submitted_at: new Date(submitTime * 1e3).toISOString()
      });
    }
    return {
      remoteCount,
      perPage,
      records,
      hasNext: options.page * perPage < remoteCount
    };
  }

  // packages/userscript/src/ojpages/html.ts
  function decodeHtmlEntities(value) {
    const codePoint = (code, whole) => Number.isInteger(code) && code >= 0 && code <= 1114111 ? String.fromCodePoint(code) : whole;
    return value.replace(/&nbsp;/gi, " ").replace(
      /&#x([0-9a-f]+);/gi,
      (whole, hex) => codePoint(Number.parseInt(hex, 16), whole)
    ).replace(/&#(d+);/g, (whole, decimal) => codePoint(Number.parseInt(decimal, 10), whole)).replace(/&apos;|&#39;/gi, "'").replace(/&quot;/gi, '"').replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&amp;/gi, "&");
  }
  function safeDecodeUriComponent(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  function htmlText(value) {
    return decodeHtmlEntities(value.replace(/<[^>]*>/g, " ")).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }
  function htmlRawText(value) {
    return decodeHtmlEntities(value.replace(/<[^>]*>/g, " ")).replace(/\u00a0/g, " ").trim();
  }
  function sameQojUsername(left, right) {
    const a = left.trim();
    const b = right.trim();
    return a === b || a.toLowerCase() === b.toLowerCase();
  }

  // packages/userscript/src/ojpages/qoj/page.ts
  function isQojChallenge(html) {
    return /Just a moment|cf-chl-|challenge-platform|cf-browser-verification|Attention Required/i.test(
      html
    );
  }
  function decodeQojLinkUsername(raw) {
    return safeDecodeUriComponent(decodeHtmlEntities(raw)).trim();
  }
  function decodeQojDisplayUsername(raw) {
    return htmlRawText(raw);
  }
  var QOJ_USERNAME_ELEMENT_PATTERN = /<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bclass=["'][^"']*\buoj-username\b[^"']*["'][^>]*>([\s\S]*?)<\/\1\s*>/i;
  function qojUsernameElementText(html) {
    const inner = QOJ_USERNAME_ELEMENT_PATTERN.exec(html)?.[2];
    if (inner === void 0) return void 0;
    const name = decodeQojDisplayUsername(inner);
    return name || void 0;
  }
  function qojProfileLinks(html) {
    const links = [];
    for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
      const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1];
      if (!hrefRaw) continue;
      const href = decodeHtmlEntities(hrefRaw);
      const raw = /\/user\/profile\/([^"'/?#<>\s]+)/i.exec(href)?.[1];
      if (!raw) continue;
      const username = decodeQojLinkUsername(raw);
      if (!username) continue;
      links.push({ index: match.index ?? 0, username });
    }
    return links;
  }
  function qojProfileLinkInNav(html, index) {
    const before = html.slice(Math.max(0, index - 4e3), index).toLowerCase();
    const lastNavOpen = Math.max(before.lastIndexOf("<nav"), before.lastIndexOf("<header"));
    const lastNavClose = Math.max(before.lastIndexOf("</nav>"), before.lastIndexOf("</header"));
    if (lastNavOpen > lastNavClose) return true;
    const tail = lastNavClose >= 0 ? before.slice(lastNavClose) : before;
    return /\b(?:class|id)\s*=\s*["'][^"']*(?:navbar|nav-item|nav-link|dropdown|navigation|uoj-navbar|menu)[^"']*["']/i.test(
      tail
    );
  }
  function parseQojCurrentUsername(html) {
    if (isQojChallenge(html)) {
      throw new OjPageError(
        "CHALLENGE",
        "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。"
      );
    }
    const logoutAt = html.search(/href\s*=\s*["'][^"']*\/logout(?:[?"'])/i);
    if (logoutAt < 0) throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。");
    const prefix = html.slice(0, logoutAt);
    const profiles = qojProfileLinks(prefix);
    const navProfile = profiles.filter((link) => qojProfileLinkInNav(prefix, link.index)).at(-1);
    if (navProfile) return navProfile.username;
    const spanName = qojUsernameElementText(prefix);
    if (spanName) return spanName;
    const fallback = profiles.at(-1);
    if (fallback) return fallback.username;
    throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。");
  }
  function qojTimeToIso(value) {
    const text = decodeHtmlEntities(value).replace(/\u00a0/g, " ").trim();
    if (!text) return void 0;
    const validParts = (year2, month2, day2, hour2, minute2, second2) => {
      if (year2 < 1e3 || year2 > 9999) return false;
      if (month2 < 1 || month2 > 12 || hour2 < 0 || hour2 > 23) return false;
      if (minute2 < 0 || minute2 > 59 || second2 < 0 || second2 > 59) return false;
      const daysInMonth = new Date(Date.UTC(year2, month2, 0)).getUTCDate();
      return day2 >= 1 && day2 <= daysInMonth;
    };
    const zoned = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})$/i.exec(
      text
    );
    if (zoned) {
      const [year2, month2, day2, hour2, minute2, second2] = zoned.slice(1, 7).map((part) => Number(part ?? 0));
      if (!validParts(year2, month2, day2, hour2, minute2, second2 ?? 0)) return void 0;
      const normalized = text.replace(" ", "T").replace(/z$/i, "Z").replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
      const milliseconds2 = Date.parse(normalized);
      return Number.isFinite(milliseconds2) ? new Date(milliseconds2).toISOString() : void 0;
    }
    const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(text);
    if (!local) return void 0;
    const [, year, month, day, hour, minute, second] = local.map((part) => Number(part));
    if (!validParts(year, month, day, hour, minute, second)) return void 0;
    const milliseconds = Date.UTC(year, month - 1, day, hour - 8, minute, second);
    return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : void 0;
  }
  function qojVerdictFromText(value) {
    let text = decodeHtmlEntities(value).replace(/\u00a0/g, " ").trim();
    let acceptedMark = false;
    const stripped = text.replace(/[✓✔✅]+\s*$/, "");
    if (stripped !== text) {
      acceptedMark = true;
      text = stripped.trim();
    }
    const lower = text.toLowerCase();
    if (!lower) return "UNKNOWN";
    if (acceptedMark && /^100(?:\.0+)?$/.test(lower)) return "AC";
    if (lower === "accepted" || lower === "ac") return "AC";
    if (lower.startsWith("wrong answer") || lower.startsWith("wrong")) return "WRONG_ANSWER";
    if (lower.startsWith("time limit")) return "TIME_LIMIT_EXCEEDED";
    if (lower.startsWith("memory limit")) return "MEMORY_LIMIT_EXCEEDED";
    if (lower.startsWith("runtime error")) return "RUNTIME_ERROR";
    if (lower.startsWith("compil")) return "COMPILE_ERROR";
    if (lower.startsWith("output limit")) return "OUTPUT_LIMIT_EXCEEDED";
    if (lower.startsWith("presentation")) return "PRESENTATION_ERROR";
    if (lower.startsWith("unaccepted") || lower.startsWith("fail")) return "WRONG_ANSWER";
    return "UNKNOWN";
  }

  // packages/userscript/src/ojpages/qoj/cells.ts
  function parseQojCells(rowHtml) {
    return [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td\s*>/gi)].map((match) => {
      const html = match[2] ?? "";
      return { attrs: match[1] ?? "", html, text: htmlText(html) };
    });
  }
  function parseQojHeader(html) {
    const thead = /<thead\b[^>]*>([\s\S]*?)<\/thead\s*>/i.exec(html)?.[1];
    let headerHtml = thead;
    if (!headerHtml) {
      const firstRow = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/i.exec(html)?.[1];
      if (firstRow && /<th\b/i.test(firstRow)) headerHtml = firstRow;
    }
    if (!headerHtml) return {};
    const labels = [...headerHtml.matchAll(/<(?:th|td)\b([^>]*)>([\s\S]*?)<\/(?:th|td)\s*>/gi)].map(
      (match) => htmlText(match[2] ?? "").toLowerCase()
    );
    const map = {};
    labels.forEach((raw, index) => {
      const label = raw.replace(/\s+/g, " ").trim();
      if (map.language === void 0 && /^(?:language|lang|语言|語言)$/.test(label)) {
        map.language = index;
      }
      if (map.time === void 0 && /^(?:time|submit time|submitted|submitted at|submission time|提交时间|时间)$/.test(label)) {
        map.time = index;
      }
      if (map.verdict === void 0 && /^(?:result|verdict|status|判题结果|结果|状态)$/.test(label)) {
        map.verdict = index;
      }
      if (map.score === void 0 && /^(?:score|分数|得分)$/.test(label)) map.score = index;
    });
    return map;
  }
  function isQojEmptyRow(row) {
    if (row.cells.length !== 1) return false;
    const cell = row.cells[0];
    if (!/\bcolspan\s*=/i.test(cell.attrs)) return false;
    const text = cell.text.trim().toLowerCase();
    return text === "" || text === "none" || text === "无";
  }
  function hasQojDataAnchor(rowHtml) {
    return /\/submission\/\d+|\/user\/profile\/|\/problem\/\d+|\buoj-username\b|\buoj-score\b|<time\b/i.test(
      rowHtml
    );
  }
  function isQojNonDataRow(row) {
    if (row.cells.length === 0) return true;
    if (isQojEmptyRow(row)) return true;
    if (/<th\b/i.test(row.rowHtml)) return true;
    if (hasQojDataAnchor(row.rowHtml)) return false;
    if (/<a\b[^>]*\bhref\s*=\s*["'][^"']*[?&](?:amp;)?page=\d+/i.test(row.rowHtml)) return true;
    if (row.cells.every(
      (cell) => cell.text.trim() === "" && !/<(?:img|svg|input|button)\b/i.test(cell.html)
    )) {
      return true;
    }
    return false;
  }
  var QOJ_LANGUAGE_TOKENS = [
    "c",
    "c++",
    "g++",
    "gcc",
    "clang",
    "clang++",
    "msvc",
    "vc++",
    "python",
    "pypy",
    "cpython",
    "py",
    "java",
    "openjdk",
    "kotlin",
    "scala",
    "rust",
    "go",
    "golang",
    "pascal",
    "delphi",
    "fpc",
    "c#",
    "csharp",
    "mono",
    "dotnet",
    ".net",
    "vb",
    "visual basic",
    "javascript",
    "node",
    "nodejs",
    "typescript",
    "js",
    "ts",
    "php",
    "ruby",
    "perl",
    "haskell",
    "ghc",
    "swift",
    "dart",
    "lua",
    "ocaml",
    "f#",
    "fsharp",
    "zig",
    "nim",
    "crystal",
    "julia",
    "fortran",
    "coffeescript",
    "octave",
    "prolog",
    "erlang",
    "elixir",
    "racket",
    "scheme",
    "clojure",
    "groovy",
    "vala",
    "d",
    "r",
    "objective-c",
    "objc",
    "haxe",
    "dlang",
    "brainfuck",
    "text",
    "common lisp",
    "cobol",
    "sql",
    "bash",
    "shell",
    "awk",
    "sed",
    "tcl",
    "verilog",
    "vhdl",
    "vim"
  ];
  function isQojLanguageText(value) {
    const text = decodeHtmlEntities(value).replace(/\u00a0/g, " ").trim().toLowerCase().replace(/\s+/g, " ");
    if (!text) return false;
    const candidates = text.startsWith("gnu ") ? [text, text.slice(4)] : [text];
    for (const candidate of candidates) {
      for (const token of QOJ_LANGUAGE_TOKENS) {
        if (!candidate.startsWith(token)) continue;
        const rest = candidate.slice(token.length);
        if (rest === "" || /^\s/.test(rest) || /^[\d(+._#-]/.test(rest)) return true;
      }
    }
    return false;
  }
  function looksLikeQojMetric(text) {
    const value = text.trim();
    if (!value) return true;
    if (qojTimeToIso(value)) return true;
    if (/^\d+(?:\.\d+)?\s*(?:ms|s|sec|secs|seconds?|mb|kb|gb|b|bytes?|kib|mib|gib|kb|kbytes?)?$/i.test(
      value
    )) {
      return true;
    }
    return /^\d{4}-\d{2}-\d{2}/.test(value);
  }
  function qojUsernameFromCell(cell) {
    const href = /\/user\/profile\/([^"'/?#<>\s]+)/i.exec(cell.html)?.[1];
    if (href) {
      const name = decodeQojLinkUsername(href);
      if (name) return name;
    }
    if (/\buoj-username\b/i.test(cell.attrs)) {
      const name = decodeQojDisplayUsername(cell.html);
      if (name) return name;
    }
    if (/\buoj-username\b/i.test(cell.html)) {
      const name = qojUsernameElementText(cell.html);
      if (name) return name;
    }
    return void 0;
  }

  // packages/userscript/src/ojpages/qoj/fields.ts
  function extractQojProblem(rowHtml) {
    for (const match of rowHtml.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
      const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1];
      if (!hrefRaw) continue;
      const pid2 = /\/problem\/(\d+)/i.exec(decodeHtmlEntities(hrefRaw))?.[1];
      if (!pid2) continue;
      return { pid: pid2, label: htmlText(match[2] ?? "") };
    }
    const pid = /\/problem\/(\d+)/i.exec(rowHtml)?.[1];
    if (pid) return { pid, label: "" };
    throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少题号，插件已停止解析。");
  }
  function extractQojScoreText(rowHtml) {
    const match = /<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bclass\s*=\s*["'][^"']*\buoj-score\b[^"']*["'][^>]*>([\s\S]*?)<\/\1\s*>/i.exec(
      rowHtml
    );
    if (!match) return void 0;
    return htmlText(match[2] ?? "");
  }
  function extractQojTimeFromCell(cellHtml) {
    for (const match of cellHtml.matchAll(/<time\b([^>]*)>([\s\S]*?)<\/time\s*>/gi)) {
      const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1];
      if (datetime) {
        const iso2 = qojTimeToIso(decodeHtmlEntities(datetime));
        if (iso2) return iso2;
      }
      const iso = qojTimeToIso(htmlText(match[2] ?? ""));
      if (iso) return iso;
    }
    return qojTimeToIso(htmlText(cellHtml));
  }
  function extractQojSubmittedAt(rowHtml, cells, header) {
    if (header.time !== void 0) {
      const mapped = extractQojTimeFromCell(cells[header.time]?.html ?? "");
      if (mapped) return mapped;
    }
    for (const match of rowHtml.matchAll(/<time\b([^>]*)>/gi)) {
      const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1];
      if (!datetime) continue;
      const iso = qojTimeToIso(decodeHtmlEntities(datetime));
      if (iso) return iso;
    }
    for (const match of rowHtml.matchAll(/<time\b[^>]*>([\s\S]*?)<\/time\s*>/gi)) {
      const iso = qojTimeToIso(htmlText(match[1] ?? ""));
      if (iso) return iso;
    }
    for (const cell of cells) {
      const iso = qojTimeToIso(cell.text);
      if (iso) return iso;
    }
    return void 0;
  }
  function extractQojLanguage(cells, header, submitterIndex, verdictIndex) {
    if (header.language !== void 0) {
      const mapped = cells[header.language]?.text ?? "";
      if (mapped && !looksLikeQojMetric(mapped)) return mapped;
    }
    for (let index = 0; index < cells.length; index += 1) {
      if (index === submitterIndex || index === verdictIndex) continue;
      const cell = cells[index];
      if (/\/problem\/\d+/i.test(cell.html)) continue;
      if (/\/user\/profile\//i.test(cell.html) || /\buoj-username\b/i.test(cell.html)) continue;
      if (/\buoj-score\b/i.test(cell.html) || /\buoj-score\b/i.test(cell.attrs)) continue;
      if (isQojLanguageText(cell.text)) return cell.text;
    }
    const fallbackIndex = submitterIndex + 4;
    const fallbackCell = cells[fallbackIndex];
    if (fallbackCell && fallbackIndex !== submitterIndex && fallbackIndex !== verdictIndex && !/\/problem\/\d+/i.test(fallbackCell.html) && !/\buoj-score\b/i.test(fallbackCell.html) && !looksLikeQojMetric(fallbackCell.text)) {
      return fallbackCell.text;
    }
    return "";
  }
  function assertQojRecordUrl(raw, options) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 同步请求地址不合法，已停止同步。");
    }
    if (parsed.origin !== "https://qoj.ac") {
      throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 页面跳转到了非预期站点，已停止同步。");
    }
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    if (path === "/login") {
      throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。");
    }
    if (path !== "/submissions") {
      throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 页面跳转到了非提交记录页，已停止同步。");
    }
    if (parsed.searchParams.get("page") !== String(options.page)) {
      throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 返回的页码与请求不一致，已停止同步。");
    }
    const submitter = parsed.searchParams.get("submitter");
    if (submitter === null || !sameQojUsername(submitter, options.expectedUsername)) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "当前 QOJ 账号与同步账号不一致，已停止同步（不会写入数据）。"
      );
    }
  }

  // packages/userscript/src/ojpages/qoj/record.ts
  function parseQojRecordPage(html, options) {
    if (isQojChallenge(html)) {
      throw new OjPageError(
        "CHALLENGE",
        "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。"
      );
    }
    if (/\/login(?:\?|["'])/i.test(html) && !/\/logout(?:\?|["'])/i.test(html)) {
      throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。");
    }
    if (options.requestedUrl !== void 0) assertQojRecordUrl(options.requestedUrl, options);
    if (options.finalUrl !== void 0) assertQojRecordUrl(options.finalUrl, options);
    const layoutChanged = () => new OjPageError("LAYOUT_CHANGED", "QOJ 提交页结构发生变化，插件无法解析；请升级插件版本。");
    const emptyPage = () => ({
      remoteCount: 0,
      perPage: 1,
      records: [],
      hasNext: false
    });
    const tbodyMatch = /<tbody\b[^>]*>([\s\S]*?)<\/tbody\s*>/i.exec(html);
    const tbody = tbodyMatch ? tbodyMatch[1] ?? "" : void 0;
    const container = tbody ?? html;
    const rawRows = [...container.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)].map(
      (match) => match[1] ?? ""
    );
    const rows = rawRows.map((rowHtml) => ({ rowHtml, cells: parseQojCells(rowHtml) })).filter((row) => row.cells.length > 0);
    if (rows.length === 0) {
      if (tbody !== void 0 && options.page === 1) return emptyPage();
      throw layoutChanged();
    }
    if (rows.length === 1 && isQojEmptyRow(rows[0])) {
      if (options.page === 1) return emptyPage();
      throw layoutChanged();
    }
    const dataRows = rows.filter((row) => !isQojNonDataRow(row));
    if (dataRows.length === 0) throw layoutChanged();
    const header = parseQojHeader(html);
    const records = [];
    const seen = /* @__PURE__ */ new Set();
    for (const row of dataRows) {
      const { rowHtml, cells } = row;
      let submitterIndex = -1;
      let submitter = "";
      for (let index = 0; index < cells.length; index += 1) {
        const name = qojUsernameFromCell(cells[index]);
        if (name) {
          submitterIndex = index;
          submitter = name;
          break;
        }
      }
      if (submitterIndex < 0 || !submitter) throw layoutChanged();
      const submitId = /\/submission\/(\d+)/i.exec(rowHtml)?.[1] ?? htmlText(cells[0]?.html ?? "").replace(/^#/, "").replace(/\s+/g, "");
      if (!/^[1-9][0-9]*$/.test(submitId)) {
        throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少提交号，插件已停止解析。");
      }
      const { pid, label } = extractQojProblem(rowHtml);
      const verdictIndex = header.verdict ?? header.score ?? submitterIndex + 1;
      let verdict;
      let verdictPresent = false;
      const scoreText = extractQojScoreText(rowHtml);
      if (scoreText) {
        const numeric = Number(scoreText.replace(/,/g, ""));
        if (Number.isFinite(numeric)) {
          verdict = numeric >= 100 ? "AC" : "UNKNOWN";
          verdictPresent = true;
        }
      }
      if (!verdictPresent) {
        const primaryText = cells[verdictIndex]?.text ?? "";
        if (primaryText) {
          verdictPresent = true;
          verdict = qojVerdictFromText(primaryText);
        }
        if (!verdict || verdict === "UNKNOWN") {
          for (let index = 0; index < cells.length; index += 1) {
            if (index === submitterIndex || index === verdictIndex) continue;
            const cell = cells[index];
            if (/\/problem\/\d+/i.test(cell.html)) continue;
            if (/\buoj-score\b/i.test(cell.html)) continue;
            const candidate = qojVerdictFromText(cell.text);
            if (candidate !== "UNKNOWN") {
              verdict = candidate;
              verdictPresent = true;
              break;
            }
          }
        }
      }
      if (!verdictPresent || !verdict) {
        throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少判题结果，插件已停止解析。");
      }
      const languageName = extractQojLanguage(cells, header, submitterIndex, verdictIndex);
      if (!languageName) {
        throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少语言信息，插件已停止解析。");
      }
      const submittedAt = extractQojSubmittedAt(rowHtml, cells, header);
      if (!submittedAt) {
        throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少合法的提交时间，插件已停止解析。");
      }
      if (!sameQojUsername(submitter, options.expectedUsername)) {
        throw new OjPageError(
          "ACCOUNT_MISMATCH",
          "当前 QOJ 账号与同步账号不一致，已停止同步（不会写入数据）。"
        );
      }
      if (seen.has(submitId)) {
        throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页出现重复提交号，插件已停止解析。");
      }
      seen.add(submitId);
      records.push({
        external_submit_id: submitId,
        problem_key: pid,
        problem_name: (label && label !== pid ? label : "#" + pid).slice(0, 200),
        verdict,
        language: languageName,
        submitted_at: submittedAt
      });
    }
    const hasNext = new RegExp("(?:[?&]|&amp;)page=" + (options.page + 1) + "(?:[^0-9]|$)", "i").test(
      html
    );
    return { remoteCount: records.length, perPage: Math.max(1, records.length), records, hasNext };
  }

  // packages/userscript/src/ojpages/atcoder/page.ts
  function isAtCoderChallenge(html) {
    return /Just a moment|cf-chl-|challenge-platform|cf-browser-verification|Attention Required|Sorry, you have been blocked|Checking your browser/i.test(
      html
    );
  }
  function isAtCoderLoginPage(html) {
    if (/<form\b[^>]*\baction\s*=\s*["'][^"']*\/login(?:\?[^"']*)?["']/i.test(html)) return true;
    if (/<title\b[^>]*>[^<]*(?:ログイン|Login|Sign in)[^<]*<\/title>/i.test(html)) return true;
    if (/<input\b[^>]*\bname\s*=\s*["']username["']/i.test(html) && /<input\b[^>]*\bname\s*=\s*["']password["']/i.test(html)) {
      return true;
    }
    return false;
  }
  function atCoderLoginError() {
    return new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。");
  }
  function atCoderChallengeError() {
    return new OjPageError(
      "CHALLENGE",
      "AtCoder 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。"
    );
  }
  function decodeAtCoderSegment(raw) {
    return safeDecodeUriComponent(decodeHtmlEntities(raw)).trim();
  }
  function atcoderTimeToIso(value) {
    const text = decodeHtmlEntities(value).replace(/\u00a0/g, " ").trim();
    if (!text) return void 0;
    const validParts = (year2, month2, day2, hour2, minute2, second2) => {
      if (year2 < 1e3 || year2 > 9999) return false;
      if (month2 < 1 || month2 > 12 || hour2 < 0 || hour2 > 23) return false;
      if (minute2 < 0 || minute2 > 59 || second2 < 0 || second2 > 59) return false;
      const daysInMonth = new Date(Date.UTC(year2, month2, 0)).getUTCDate();
      return day2 >= 1 && day2 <= daysInMonth;
    };
    const zoned = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\s*(Z|[+-]\d{2}:?\d{2})$/i.exec(
      text
    );
    if (zoned) {
      const year2 = Number(zoned[1]);
      const month2 = Number(zoned[2]);
      const day2 = Number(zoned[3]);
      const hour2 = Number(zoned[4]);
      const minute2 = Number(zoned[5]);
      const second2 = Number(zoned[6]);
      if (!validParts(year2, month2, day2, hour2, minute2, second2)) return void 0;
      const millis = zoned[7] ? "." + zoned[7].padEnd(3, "0") : "";
      const rawOffset = zoned[8].toUpperCase();
      const offset = rawOffset === "Z" ? "Z" : rawOffset.includes(":") ? rawOffset : rawOffset.slice(0, 3) + ":" + rawOffset.slice(3);
      const normalized = zoned[1] + "-" + zoned[2] + "-" + zoned[3] + "T" + zoned[4] + ":" + zoned[5] + ":" + zoned[6] + millis + offset;
      const milliseconds2 = Date.parse(normalized);
      return Number.isFinite(milliseconds2) ? new Date(milliseconds2).toISOString() : void 0;
    }
    const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(text);
    if (!local) return void 0;
    const year = Number(local[1]);
    const month = Number(local[2]);
    const day = Number(local[3]);
    const hour = Number(local[4]);
    const minute = Number(local[5]);
    const second = Number(local[6]);
    if (!validParts(year, month, day, hour, minute, second)) return void 0;
    const milliseconds = Date.UTC(year, month - 1, day, hour - 9, minute, second);
    return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : void 0;
  }
  var ATCODER_VERDICT_WORDS = {
    AC: "AC",
    ACCEPTED: "AC",
    WA: "WRONG_ANSWER",
    "WRONG ANSWER": "WRONG_ANSWER",
    TLE: "TIME_LIMIT_EXCEEDED",
    "TIME LIMIT EXCEEDED": "TIME_LIMIT_EXCEEDED",
    MLE: "MEMORY_LIMIT_EXCEEDED",
    "MEMORY LIMIT EXCEEDED": "MEMORY_LIMIT_EXCEEDED",
    OLE: "OUTPUT_LIMIT_EXCEEDED",
    "OUTPUT LIMIT EXCEEDED": "OUTPUT_LIMIT_EXCEEDED",
    PE: "PRESENTATION_ERROR",
    "PRESENTATION ERROR": "PRESENTATION_ERROR",
    RE: "RUNTIME_ERROR",
    "RUNTIME ERROR": "RUNTIME_ERROR",
    CE: "COMPILE_ERROR",
    "COMPILE ERROR": "COMPILE_ERROR",
    "COMPILATION ERROR": "COMPILE_ERROR",
    WJ: "UNKNOWN",
    WR: "UNKNOWN",
    JUDGING: "UNKNOWN",
    "WAITING FOR JUDGING": "UNKNOWN",
    "IN QUEUE": "UNKNOWN",
    QUEUED: "UNKNOWN",
    PENDING: "UNKNOWN",
    IE: "UNKNOWN"
  };
  function classifyAtCoderVerdict(value) {
    const text = decodeHtmlEntities(value).replace(/\u00a0/g, " ").trim().replace(/\s+/g, " ").toUpperCase();
    if (!text) return { verdict: "UNKNOWN", recognized: false };
    if (Object.prototype.hasOwnProperty.call(ATCODER_VERDICT_WORDS, text)) {
      return { verdict: ATCODER_VERDICT_WORDS[text], recognized: true };
    }
    return { verdict: "UNKNOWN", recognized: false };
  }
  function parseAtCoderHeader(html) {
    const thead = /<thead\b[^>]*>([\s\S]*?)<\/thead\s*>/i.exec(html)?.[1];
    let headerHtml = thead;
    if (!headerHtml) {
      const firstRow = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/i.exec(html)?.[1];
      if (firstRow && /<th\b/i.test(firstRow)) headerHtml = firstRow;
    }
    if (!headerHtml) return {};
    const labels = [...headerHtml.matchAll(/<(?:th|td)\b([^>]*)>([\s\S]*?)<\/(?:th|td)\s*>/gi)].map(
      (match) => htmlText(match[2] ?? "").toLowerCase()
    );
    const map = {};
    labels.forEach((raw, index) => {
      const label = raw.replace(/\s+/g, " ").trim();
      if (map.time === void 0 && /^(?:submission time|submit time|time|提出日時|提出時間|時間)$/.test(label)) {
        map.time = index;
      }
      if (map.task === void 0 && /^(?:task|problem|問題|タスク)$/.test(label)) map.task = index;
      if (map.user === void 0 && /^(?:user|username|ユーザー|ユーザ|提出者)$/.test(label)) {
        map.user = index;
      }
      if (map.language === void 0 && /^(?:language|言語)$/.test(label)) map.language = index;
      if (map.verdict === void 0 && /^(?:status|result|verdict|judge|結果|ステータス|判定)$/.test(label)) {
        map.verdict = index;
      }
    });
    return map;
  }
  function atCoderAnchors(html) {
    const anchors = [];
    for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
      const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1];
      if (!hrefRaw) continue;
      anchors.push({
        attrs: match[1] ?? "",
        href: decodeHtmlEntities(hrefRaw),
        text: htmlText(match[2] ?? "")
      });
    }
    return anchors;
  }
  function atCoderRows(html) {
    const tbodies = [...html.matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody\s*>/gi)].map(
      (match) => match[1] ?? ""
    );
    const containers = tbodies.length > 0 ? tbodies : [html];
    const rows = [];
    for (const container of containers) {
      for (const match of container.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)) {
        rows.push(match[1] ?? "");
      }
    }
    return rows;
  }
  function atCoderHasNextPage(html, page) {
    const target = page + 1;
    for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
      const href = decodeHtmlEntities(match[1] ?? "");
      try {
        const url = new URL(href, "https://atcoder.jp");
        if (url.origin !== "https://atcoder.jp") continue;
        if (!/\/submissions\/?$/.test(url.pathname)) continue;
        if (url.searchParams.get("page") === String(target)) return true;
      } catch {
      }
    }
    return new RegExp("(?:[?&]|&amp;)page=" + target + "(?:[^0-9]|$)", "i").test(html);
  }

  // packages/userscript/src/ojpages/atcoder/profile.ts
  function parseAtCoderHistoryContests(html) {
    if (isAtCoderChallenge(html)) throw atCoderChallengeError();
    if (isAtCoderLoginPage(html)) throw atCoderLoginError();
    const contests = [];
    const seen = /* @__PURE__ */ new Set();
    for (const anchor of atCoderAnchors(html)) {
      let url;
      try {
        url = new URL(anchor.href, "https://atcoder.jp");
      } catch {
        continue;
      }
      if (url.origin !== "https://atcoder.jp") continue;
      const match = /^\/contests\/([^/]+)(?:\/submissions)?\/?$/.exec(url.pathname);
      if (!match) continue;
      const contest = decodeAtCoderSegment(match[1] ?? "");
      if (!contest) continue;
      if (contest.toLowerCase() === "archive") continue;
      if (seen.has(contest)) continue;
      seen.add(contest);
      contests.push(contest);
    }
    return contests;
  }
  function parseAtCoderCurrentUsername(html) {
    if (isAtCoderChallenge(html)) throw atCoderChallengeError();
    if (isAtCoderLoginPage(html)) throw atCoderLoginError();
    const candidates = [];
    const lowerHtml = html.toLowerCase();
    for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
      const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1];
      if (!hrefRaw) continue;
      const href = decodeHtmlEntities(hrefRaw);
      const raw = /(?:^|\/)users\/([^"'/?#<>\s]+)/i.exec(href)?.[1];
      if (!raw) continue;
      const name = decodeAtCoderSegment(raw);
      if (!name) continue;
      const index = match.index ?? 0;
      const before = lowerHtml.slice(Math.max(0, index - 4e3), index);
      const lastNavOpen = Math.max(before.lastIndexOf("<nav"), before.lastIndexOf("<header"));
      const lastNavClose = Math.max(before.lastIndexOf("</nav>"), before.lastIndexOf("</header"));
      let priority = 0;
      if (lastNavOpen > lastNavClose) {
        priority = 4;
      } else {
        const lastClose = Math.max(
          before.lastIndexOf("</div>"),
          before.lastIndexOf("</ul>"),
          before.lastIndexOf("</section>"),
          before.lastIndexOf("</aside>"),
          lastNavClose
        );
        const tail = lastClose >= 0 ? before.slice(lastClose) : before;
        if (/\b(?:class|id)\s*=\s*["'][^"']*(?:navbar|nav-item|nav-link|navigation)[^"']*["']/i.test(
          tail
        )) {
          priority = 4;
        } else if (/\b(?:class|id)\s*=\s*["'][^"']*(?:dropdown|settings|account|user-menu|profile-menu)[^"']*["']/i.test(
          tail
        )) {
          priority = 3;
        } else if (/\b(?:class|id)\s*=\s*["'][^"']*staff[^"']*["']/i.test(tail)) {
          priority = 2;
        }
      }
      if (priority > 0) candidates.push({ name, priority, index });
    }
    if (candidates.length === 0) throw atCoderLoginError();
    const bestPriority = Math.max(...candidates.map((item) => item.priority));
    const best = candidates.filter((item) => item.priority === bestPriority).at(-1);
    if (!best) throw atCoderLoginError();
    return best.name;
  }

  // packages/userscript/src/ojpages/atcoder/submit-id.ts
  function fnv1a32Hex(input) {
    let hash = 2166136261;
    for (let index = 0; index < input.length; index += 1) {
      hash ^= input.charCodeAt(index);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  }
  function atCoderFallbackSubmitId(contest, taskId, submittedAt, occurrence) {
    const base = contest + ":" + taskId + ":" + submittedAt + ":" + String(occurrence);
    const readable = "atc:" + contest + ":" + taskId + ":" + String(Math.floor(Date.parse(submittedAt) / 1e3)) + ":" + String(occurrence);
    if (readable.length <= 64) return readable;
    return "atc:" + fnv1a32Hex(base + "#0") + ":" + fnv1a32Hex(base + "#1") + ":" + String(occurrence);
  }

  // packages/userscript/src/ojpages/atcoder/submissions.ts
  function assertAtCoderSubmissionUrl(raw, options) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 同步请求地址不合法，已停止同步。");
    }
    if (parsed.origin !== "https://atcoder.jp") {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面跳转到了非预期站点，已停止同步。");
    }
    const path = parsed.pathname.replace(/\/+$/, "");
    if (path === "/login") throw atCoderLoginError();
    const expectedPath = "/contests/" + encodeURIComponent(options.contest) + "/submissions";
    const decodedPath = safeDecodeUriComponent(path);
    if (decodedPath !== expectedPath) {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面跳转到了非提交记录页，已停止同步。");
    }
    const pageParam = parsed.searchParams.get("page");
    if (options.page > 1) {
      if (pageParam !== String(options.page)) {
        throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 返回的页码与请求不一致，已停止同步。");
      }
    } else if (pageParam !== null && pageParam !== "1") {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 返回的页码与请求不一致，已停止同步。");
    }
    const submitter = parsed.searchParams.get("f.User");
    if (submitter === null || !sameQojUsername(submitter, options.expectedUsername)) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "当前 AtCoder 账号与同步账号不一致，已停止同步（不会写入数据）。"
      );
    }
  }
  function parseAtCoderSubmissionsPage(html, options) {
    if (isAtCoderChallenge(html)) throw atCoderChallengeError();
    if (isAtCoderLoginPage(html)) throw atCoderLoginError();
    const page = options.page ?? 1;
    if (options.requestedUrl !== void 0) {
      assertAtCoderSubmissionUrl(options.requestedUrl, {
        contest: options.contest,
        expectedUsername: options.expectedUsername,
        page
      });
    }
    if (options.finalUrl !== void 0) {
      assertAtCoderSubmissionUrl(options.finalUrl, {
        contest: options.contest,
        expectedUsername: options.expectedUsername,
        page
      });
    }
    const header = parseAtCoderHeader(html);
    const rows = atCoderRows(html).map((rowHtml) => ({ rowHtml, cells: parseQojCells(rowHtml) })).filter((row) => row.cells.length > 0);
    const dataRows = rows.filter(
      (row) => /\/contests\/[^"'\s]+\/tasks\/[^"'\s]+|\/submissions\/\d+|\/users\/[^"'\s]+/i.test(row.rowHtml)
    );
    if (dataRows.length === 0) return { records: [], hasNext: false };
    const records = [];
    const seen = /* @__PURE__ */ new Set();
    const tupleCounts = /* @__PURE__ */ new Map();
    for (const { rowHtml, cells } of dataRows) {
      let submitter = "";
      if (header.user !== void 0) {
        const cell = cells[header.user];
        if (cell) {
          const href = atCoderAnchors(cell.html).map((anchor) => /\/users\/([^"'/?#<>\s]+)/i.exec(anchor.href)?.[1]).find((value) => value !== void 0);
          if (href) submitter = decodeAtCoderSegment(href);
        }
      }
      if (!submitter) {
        const href = atCoderAnchors(rowHtml).map((anchor) => /\/users\/([^"'/?#<>\s]+)/i.exec(anchor.href)?.[1]).find((value) => value !== void 0);
        if (href) submitter = decodeAtCoderSegment(href);
      }
      if (!submitter) {
        throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少提交者，插件已停止解析。");
      }
      if (!sameQojUsername(submitter, options.expectedUsername)) {
        throw new OjPageError(
          "ACCOUNT_MISMATCH",
          "当前 AtCoder 账号与同步账号不一致，已停止同步（不会写入数据）。"
        );
      }
      let taskId = "";
      let contest = "";
      let label = "";
      const taskSources = header.task !== void 0 && cells[header.task] ? [cells[header.task].html, rowHtml] : [rowHtml];
      let foundTask = false;
      for (const source of taskSources) {
        for (const anchor of atCoderAnchors(source)) {
          const match = /\/contests\/([^/?#]+)\/tasks\/([^/?#]+)/i.exec(anchor.href);
          if (!match) continue;
          contest = decodeAtCoderSegment(match[1] ?? "");
          taskId = decodeAtCoderSegment(match[2] ?? "");
          label = anchor.text;
          if (taskId) {
            foundTask = true;
            break;
          }
        }
        if (foundTask) break;
      }
      if (!foundTask || !taskId) {
        throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少题目链接，插件已停止解析。");
      }
      if (!contest) contest = options.contest;
      let submittedAt;
      const timeCell = header.time !== void 0 ? cells[header.time] : void 0;
      if (timeCell) submittedAt = atCoderTimeFromCell(timeCell.html);
      if (!submittedAt) {
        for (const match of rowHtml.matchAll(/<time\b([^>]*)>/gi)) {
          const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1];
          if (!datetime) continue;
          submittedAt = atcoderTimeToIso(datetime);
          if (submittedAt) break;
        }
      }
      if (!submittedAt) {
        for (const match of rowHtml.matchAll(/<time\b[^>]*>([\s\S]*?)<\/time\s*>/gi)) {
          submittedAt = atcoderTimeToIso(htmlText(match[1] ?? ""));
          if (submittedAt) break;
        }
      }
      if (!submittedAt) {
        for (const cell of cells) {
          submittedAt = atcoderTimeToIso(cell.text);
          if (submittedAt) break;
        }
      }
      if (!submittedAt) {
        throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少合法的提交时间，插件已停止解析。");
      }
      let verdict;
      if (/<[a-zA-Z][^>]*\bclass\s*=\s*["'][^"']*\blabel-success\b[^"']*["'][^>]*>/i.test(rowHtml)) {
        verdict = "AC";
      }
      if (!verdict && header.verdict !== void 0) {
        const classified = classifyAtCoderVerdict(cells[header.verdict]?.text ?? "");
        if (classified.recognized) verdict = classified.verdict;
      }
      if (!verdict) {
        for (const cell of cells) {
          if (/\/tasks\//i.test(cell.html) || /\/users\//i.test(cell.html)) continue;
          if (/<time\b/i.test(cell.html)) continue;
          const classified = classifyAtCoderVerdict(cell.text);
          if (classified.recognized) {
            verdict = classified.verdict;
            break;
          }
        }
      }
      if (!verdict) {
        for (const match of rowHtml.matchAll(
          /<span\b[^>]*\bclass\s*=\s*["'][^"']*\blabel\b[^"']*["'][^>]*>([\s\S]*?)<\/span\s*>/gi
        )) {
          const classified = classifyAtCoderVerdict(htmlText(match[1] ?? ""));
          if (classified.recognized) {
            verdict = classified.verdict;
            break;
          }
        }
      }
      if (!verdict) {
        throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少判题结果，插件已停止解析。");
      }
      const numericSubmitId = /\/submissions\/(\d+)/i.exec(rowHtml)?.[1];
      let languageName = "";
      if (header.language !== void 0) languageName = cells[header.language]?.text ?? "";
      if (!languageName) {
        for (const anchor of atCoderAnchors(rowHtml)) {
          if (!/\/submissions\/\d+(?:[/?#]|$)/i.test(anchor.href)) continue;
          const text = anchor.text;
          if (!text) continue;
          if (/^(?:detail|詳細|submission|提出)$/i.test(text)) continue;
          if (atcoderTimeToIso(text)) continue;
          if (numericSubmitId && text === numericSubmitId) continue;
          languageName = text;
          break;
        }
      }
      if (!languageName) {
        const excluded = /* @__PURE__ */ new Set();
        if (header.task !== void 0) excluded.add(header.task);
        if (header.user !== void 0) excluded.add(header.user);
        if (header.verdict !== void 0) excluded.add(header.verdict);
        if (header.time !== void 0) excluded.add(header.time);
        for (let index = 0; index < cells.length; index += 1) {
          if (excluded.has(index)) continue;
          const cell = cells[index];
          if (/\/tasks\//i.test(cell.html) || /\/users\//i.test(cell.html) || /<time\b/i.test(cell.html)) {
            continue;
          }
          const text = cell.text;
          if (!text) continue;
          if (/\d+\s*(?:ms|s|sec|seconds?|mb|kb|gb|b|bytes?|kib|mib|pts?)?$/i.test(text)) continue;
          if (/^(?:detail|詳細)$/i.test(text)) continue;
          if (label && text === label) continue;
          if (numericSubmitId && text === numericSubmitId) continue;
          if (classifyAtCoderVerdict(text).recognized) continue;
          languageName = text;
          break;
        }
      }
      if (!languageName) {
        throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少语言信息，插件已停止解析。");
      }
      const tupleKey = contest + ":" + taskId + ":" + submittedAt;
      const occurrence = tupleCounts.get(tupleKey) ?? 0;
      tupleCounts.set(tupleKey, occurrence + 1);
      let externalId = numericSubmitId ?? atCoderFallbackSubmitId(contest, taskId, submittedAt, occurrence);
      if (externalId.length > 64) {
        externalId = atCoderFallbackSubmitId(contest, taskId, submittedAt, occurrence);
      }
      if (seen.has(externalId)) continue;
      seen.add(externalId);
      const record = {
        external_submit_id: externalId,
        problem_key: taskId,
        verdict,
        language: languageName,
        submitted_at: submittedAt
      };
      if (label) record.problem_name = label.slice(0, 200);
      records.push(record);
    }
    const hasNext = records.length > 0 && atCoderHasNextPage(html, page);
    return { records, hasNext };
  }
  function atCoderTimeFromCell(cellHtml) {
    for (const match of cellHtml.matchAll(/<time\b([^>]*)>/gi)) {
      const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1];
      if (!datetime) continue;
      const iso = atcoderTimeToIso(datetime);
      if (iso) return iso;
    }
    for (const match of cellHtml.matchAll(/<time\b[^>]*>([\s\S]*?)<\/time\s*>/gi)) {
      const iso = atcoderTimeToIso(htmlText(match[1] ?? ""));
      if (iso) return iso;
    }
    return atcoderTimeToIso(htmlText(cellHtml));
  }

  // packages/userscript/src/ojpages/urls.ts
  function assertOjOrigin(platform, origin) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 站点地址不合法，已停止同步。");
    }
    if (!PLUGIN_SITE_ORIGINS[platform].includes(parsed.origin)) {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 站点不在允许抓取的范围内，已停止同步。");
    }
    return parsed.origin;
  }
  function buildOjRecordUrl(platform, origin, account, page) {
    const base = assertOjOrigin(platform, origin);
    if (platform === "LUOGU") {
      return base + "/record/list?user=" + encodeURIComponent(account) + "&page=" + String(page);
    }
    if (platform === "ATCODER") {
      return base + "/users/" + encodeURIComponent(account) + "/history";
    }
    return base + "/submissions?page=" + String(page) + "&submitter=" + encodeURIComponent(account);
  }

  // packages/userscript/src/ojpages/atcoder/urls.ts
  function buildAtCoderHistoryUrl(origin, account) {
    const base = assertOjOrigin("ATCODER", origin);
    return base + "/users/" + encodeURIComponent(account) + "/history";
  }
  function buildAtCoderSubmissionsUrl(origin, contest, account, page) {
    const base = assertOjOrigin("ATCODER", origin);
    const stem = base + "/contests/" + encodeURIComponent(contest) + "/submissions";
    const query = "?f.User=" + encodeURIComponent(account);
    return page > 1 ? stem + query + "&page=" + String(page) : stem + query;
  }

  // packages/userscript/src/ojpages/source-options.ts
  var PLUGIN_PAGE_FETCH_RETRIES = 3;
  var PLUGIN_PAGE_RETRY_BASE_MS = 500;
  var defaultRetrySleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
  function isTransientFetchError(error) {
    if (error instanceof OjPageError) return error.code === "PAGE_UNAVAILABLE";
    return true;
  }

  // packages/userscript/src/ojpages/atcoder/source.ts
  function createAtCoderOjPageSource(options) {
    const origin = assertOjOrigin("ATCODER", options.origin);
    const account = options.account.trim();
    if (!account) {
      throw new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。");
    }
    const perPage = options.perPage ?? PLUGIN_PER_PAGE_LIMITS.ATCODER;
    const maxPages = PLUGIN_LIMITS.ATCODER.maxPages;
    const retrySleep = options.retrySleep ?? defaultRetrySleep;
    const freshState = () => ({
      contests: null,
      contestIndex: 0,
      currentContest: null,
      contestPage: 1,
      buffer: [],
      seenIds: /* @__PURE__ */ new Set(),
      exhausted: false
    });
    let state = freshState();
    let generation = 0;
    let queue = Promise.resolve();
    const pages = /* @__PURE__ */ new Map();
    const pending = /* @__PURE__ */ new Map();
    const stale = () => new OjPageError("PAGE_UNAVAILABLE", "AtCoder 提交页抓取已重置，请重试。");
    const fetchHtmlOnce = async (url) => {
      const response = await options.fetchPage(url);
      const html = response.text;
      if (isAtCoderChallenge(html)) throw atCoderChallengeError();
      const finalUrl = response.url || url;
      let parsed;
      try {
        parsed = new URL(finalUrl);
      } catch {
        parsed = void 0;
      }
      if (parsed) {
        if (parsed.origin !== "https://atcoder.jp") {
          throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面跳转到了非预期站点，已停止同步。");
        }
        const path = parsed.pathname.replace(/\/+$/, "") || "/";
        if (path === "/login" || path.startsWith("/login/")) throw atCoderLoginError();
      }
      if (isAtCoderLoginPage(html)) throw atCoderLoginError();
      if (response.status === 401 || response.status === 403) {
        throw new OjPageError(
          "LOGIN_REQUIRED",
          "AtCoder 登录态已失效或访问被拒绝，请重新登录后再同步。"
        );
      }
      if (response.status === 404) {
        throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 记录页暂时不可用，请稍后重试。");
      }
      if (response.status < 200 || response.status >= 300) {
        throw new OjPageError(
          "PAGE_UNAVAILABLE",
          "AtCoder 记录页返回 HTTP " + response.status + "，请稍后重试。"
        );
      }
      return { html, finalUrl };
    };
    const fetchHtmlWithRetry = async (url) => {
      let retries = 0;
      for (; ; ) {
        try {
          return await fetchHtmlOnce(url);
        } catch (error) {
          if (!isTransientFetchError(error) || retries >= PLUGIN_PAGE_FETCH_RETRIES) throw error;
          retries += 1;
          await retrySleep(PLUGIN_PAGE_RETRY_BASE_MS * 2 ** (retries - 1));
        }
      }
    };
    const assertGeneration = (gen) => {
      if (gen !== generation) throw stale();
    };
    const loadContests = async (currentState, gen) => {
      if (currentState.contests !== null) return currentState.contests;
      const url = buildAtCoderHistoryUrl(origin, account);
      const { html, finalUrl } = await fetchHtmlWithRetry(url);
      assertGeneration(gen);
      let parsedFinal;
      try {
        parsedFinal = new URL(finalUrl);
      } catch {
        parsedFinal = void 0;
      }
      if (parsedFinal) {
        const expectedPath = "/users/" + encodeURIComponent(account) + "/history";
        if (safeDecodeUriComponent(parsedFinal.pathname.replace(/\/+$/, "")) !== expectedPath) {
          throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 历史页跳转到了非预期地址，已停止同步。");
        }
      }
      const contests = parseAtCoderHistoryContests(html);
      assertGeneration(gen);
      currentState.contests = contests;
      return contests;
    };
    const fetchNextRawBatch = async (currentState, gen) => {
      const contests = await loadContests(currentState, gen);
      assertGeneration(gen);
      while (currentState.contestIndex < contests.length) {
        const contest = contests[currentState.contestIndex];
        if (currentState.currentContest !== contest) {
          currentState.currentContest = contest;
          currentState.contestPage = 1;
        }
        const page = currentState.contestPage;
        const url = buildAtCoderSubmissionsUrl(origin, contest, account, page);
        const { html, finalUrl } = await fetchHtmlWithRetry(url);
        assertGeneration(gen);
        const parsed = parseAtCoderSubmissionsPage(html, {
          expectedUsername: account,
          contest,
          page,
          requestedUrl: url,
          finalUrl
        });
        assertGeneration(gen);
        if (parsed.records.length === 0) {
          currentState.contestIndex += 1;
          currentState.currentContest = null;
          currentState.contestPage = 1;
          if (currentState.contestIndex >= contests.length) currentState.exhausted = true;
          continue;
        }
        if (parsed.hasNext) {
          currentState.contestPage = page + 1;
        } else {
          currentState.contestIndex += 1;
          currentState.currentContest = null;
          currentState.contestPage = 1;
          if (currentState.contestIndex >= contests.length) currentState.exhausted = true;
        }
        return parsed.records;
      }
      currentState.exhausted = true;
      return [];
    };
    const generateLogicalPage = async (currentState, gen) => {
      const records = [];
      while (records.length < perPage) {
        if (currentState.buffer.length > 0) {
          records.push(currentState.buffer.shift());
          continue;
        }
        if (currentState.exhausted) break;
        const raw = await fetchNextRawBatch(currentState, gen);
        assertGeneration(gen);
        for (const record of raw) {
          if (currentState.seenIds.has(record.external_submit_id)) continue;
          currentState.seenIds.add(record.external_submit_id);
          currentState.buffer.push(record);
        }
      }
      const hasNext = records.length > 0 && (currentState.buffer.length > 0 || !currentState.exhausted);
      return { records, hasNext };
    };
    const load = (page) => {
      const cached = pages.get(page);
      if (cached) return Promise.resolve(cached);
      const inFlight = pending.get(page);
      if (inFlight) return inFlight;
      const gen = generation;
      const stateForGen = state;
      const previous = queue;
      const task = previous.catch(() => void 0).then(async () => {
        assertGeneration(gen);
        while (pages.size < page) {
          const nextPage = pages.size + 1;
          const slice = await generateLogicalPage(stateForGen, gen);
          assertGeneration(gen);
          pages.set(nextPage, slice);
          if (slice.records.length === 0 && !slice.hasNext) {
            while (pages.size < page) {
              pages.set(pages.size + 1, { records: [], hasNext: false });
            }
          }
        }
        return pages.get(page);
      });
      const wrapped = task.then(
        (slice) => {
          if (pending.get(page) === wrapped) pending.delete(page);
          return slice;
        },
        (error) => {
          if (pending.get(page) === wrapped) pending.delete(page);
          throw error;
        }
      );
      pending.set(page, wrapped);
      queue = wrapped.then(
        () => void 0,
        () => void 0
      );
      return wrapped;
    };
    return {
      platform: "ATCODER",
      perPage,
      async remoteCount() {
        return 0;
      },
      async fetchPage(page) {
        if (!Number.isInteger(page) || page < 1 || page > maxPages) {
          throw new OjPageError(
            "PAGE_LIMIT",
            "AtCoder 提交记录超过单次同步页数上限（" + maxPages + " 页），本次已停止。"
          );
        }
        return load(page);
      },
      prefetch(page) {
        if (!Number.isInteger(page) || page < 1 || page > maxPages) return;
        if (page > pages.size + 1) return;
        if (pages.has(page) || pending.has(page)) return;
        void load(page).catch(() => {
        });
      },
      reset() {
        generation += 1;
        state = freshState();
        pages.clear();
        pending.clear();
        queue = Promise.resolve();
      }
    };
  }

  // packages/userscript/src/ojpages/source.ts
  function createOjPageSource(options) {
    if (options.platform === "ATCODER") return createAtCoderOjPageSource(options);
    const platform = options.platform;
    const perPage = options.perPage ?? PLUGIN_PER_PAGE_LIMITS[platform];
    const maxPages = PLUGIN_LIMITS[platform].maxPages;
    const retrySleep = options.retrySleep ?? defaultRetrySleep;
    const cache = /* @__PURE__ */ new Map();
    const pending = /* @__PURE__ */ new Map();
    let generation = 0;
    let totalRecords = null;
    const fetchOnce = async (page) => {
      const requestedUrl = buildOjRecordUrl(platform, options.origin, options.account, page);
      const response = await options.fetchPage(requestedUrl);
      if (platform === "QOJ" && isQojChallenge(response.text)) {
        throw new OjPageError(
          "CHALLENGE",
          "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。"
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new OjPageError("LOGIN_REQUIRED", "OJ 登录态已失效，请重新登录后再同步。");
      }
      if (response.status === 404) {
        throw new OjPageError("PAGE_UNAVAILABLE", "OJ 记录页暂时不可用，请稍后重试。");
      }
      if (response.status < 200 || response.status >= 300) {
        throw new OjPageError(
          "PAGE_UNAVAILABLE",
          "OJ 记录页返回 HTTP " + response.status + "，请稍后重试。"
        );
      }
      return platform === "LUOGU" ? parseLuoguRecordPage(response.text, { expectedUid: options.account, page }) : parseQojRecordPage(response.text, {
        expectedUsername: options.account,
        page,
        requestedUrl,
        finalUrl: response.url || requestedUrl
      });
    };
    const fetchWithRetry = async (page) => {
      let retries = 0;
      for (; ; ) {
        try {
          return await fetchOnce(page);
        } catch (error) {
          if (!isTransientFetchError(error) || retries >= PLUGIN_PAGE_FETCH_RETRIES) throw error;
          retries += 1;
          await retrySleep(PLUGIN_PAGE_RETRY_BASE_MS * 2 ** (retries - 1));
        }
      }
    };
    const load = (page) => {
      const cached = cache.get(page);
      if (cached) return Promise.resolve(cached);
      const inFlight = pending.get(page);
      if (inFlight) return inFlight;
      const startedAt = generation;
      const task = fetchWithRetry(page).then(
        (parsed) => {
          pending.delete(page);
          if (startedAt === generation) cache.set(page, parsed);
          return parsed;
        },
        (error) => {
          pending.delete(page);
          throw error;
        }
      );
      void task.catch(() => {
      });
      pending.set(page, task);
      return task;
    };
    return {
      platform,
      perPage,
      async remoteCount() {
        if (totalRecords !== null) return totalRecords;
        const first = await load(1);
        totalRecords = platform === "LUOGU" ? first.remoteCount : first.hasNext ? 0 : first.records.length;
        return totalRecords;
      },
      async fetchPage(page) {
        const slice = await load(page);
        return { records: slice.records, hasNext: slice.hasNext };
      },
      prefetch(page) {
        if (pending.size > 0) return;
        if (page < 1 || page > maxPages) return;
        if (cache.has(page)) return;
        void load(page).catch(() => {
        });
      },
      reset() {
        generation += 1;
        cache.clear();
        pending.clear();
      }
    };
  }

  // packages/userscript/src/ojpages/discover.ts
  async function discoverOjAccount(input) {
    const base = assertOjOrigin(input.platform, input.origin);
    if (input.platform === "LUOGU") {
      const fromPage = currentPageLuoguUid(input.currentPageHtml);
      if (fromPage) return fromPage;
      const fromCookie = readLuoguUidCookie(input.cookie ?? "");
      if (fromCookie) return fromCookie;
      const response2 = await input.fetchPage(base + "/");
      if (response2.status < 200 || response2.status >= 300) {
        throw new OjPageError("PAGE_UNAVAILABLE", "OJ 页面暂时无法访问，请稍后重试。");
      }
      return parseLuoguCurrentUid(response2.text);
    }
    if (input.platform === "ATCODER") {
      if (input.currentPageHtml) {
        try {
          return parseAtCoderCurrentUsername(input.currentPageHtml);
        } catch (error) {
          if (error instanceof OjPageError && error.code === "CHALLENGE") throw error;
        }
      }
      const homeUrl = base + "/";
      const response2 = await input.fetchPage(homeUrl);
      const html = response2.text;
      if (isAtCoderChallenge(html)) {
        throw new OjPageError(
          "CHALLENGE",
          "AtCoder 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。"
        );
      }
      let finalPath = "";
      try {
        finalPath = new URL(response2.url || homeUrl).pathname.replace(/\/+$/, "") || "/";
      } catch {
      }
      if (finalPath === "/login" || isAtCoderLoginPage(html)) {
        throw new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。");
      }
      if (response2.status === 401 || response2.status === 403) {
        throw new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。");
      }
      if (response2.status < 200 || response2.status >= 300) {
        throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面暂时无法访问，请稍后重试。");
      }
      return parseAtCoderCurrentUsername(html);
    }
    const response = await input.fetchPage(base + "/submissions");
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 页面暂时无法访问，请稍后重试。");
    }
    return parseQojCurrentUsername(response.text);
  }

  // packages/userscript/src/autosync.ts
  var MINUTE_MS = 60 * 1e3;
  var MIN_AUTO_SYNC_MINUTES = 30;
  var DEFAULT_AUTO_SYNC_MINUTES = 30;
  var AUTO_SYNC_DAILY_LIMIT = 24;
  var AUTO_SYNC_TICK_MS = 30 * MINUTE_MS;
  var AUTO_SYNC_MINUTE_OPTIONS = [0, 30, 60, 120, 360];
  function normalizeAutoSyncMinutes(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_AUTO_SYNC_MINUTES;
    if (value === 0) return 0;
    const rounded = Math.round(value);
    if (rounded < MIN_AUTO_SYNC_MINUTES) return MIN_AUTO_SYNC_MINUTES;
    let chosen = MIN_AUTO_SYNC_MINUTES;
    for (const option of AUTO_SYNC_MINUTE_OPTIONS) {
      if (option > 0 && option <= rounded) chosen = option;
    }
    return chosen;
  }
  function legacyAutoSyncHoursToMinutes(hours) {
    if (typeof hours !== "number" || !Number.isFinite(hours)) return void 0;
    return normalizeAutoSyncMinutes(hours * 60);
  }
  function resolveAutoSyncMinutes(storedMinutes, legacyHours) {
    if (typeof storedMinutes === "number" && Number.isFinite(storedMinutes)) {
      return normalizeAutoSyncMinutes(storedMinutes);
    }
    const migrated = legacyAutoSyncHoursToMinutes(legacyHours);
    return migrated ?? DEFAULT_AUTO_SYNC_MINUTES;
  }
  function autoSyncIntervalLabel(minutes) {
    if (minutes === 0) return "关闭";
    if (minutes < 60) return minutes + " 分钟";
    const hours = minutes / 60;
    return Number.isInteger(hours) ? hours + " 小时" : minutes + " 分钟";
  }
  function shouldAutoSync(input) {
    if (input.minutes === 0) return false;
    const effectiveMinutes = Math.max(MIN_AUTO_SYNC_MINUTES, input.minutes);
    if (input.lastSuccessfulSyncAt === void 0) return true;
    return input.now - input.lastSuccessfulSyncAt >= effectiveMinutes * MINUTE_MS;
  }
  function utcDayKey(now) {
    return new Date(now).toISOString().slice(0, 10);
  }
  function decideAutoSync(input) {
    if (input.minutes === 0) return "off";
    if (input.running) return "busy";
    if (!shouldAutoSync({
      minutes: input.minutes,
      lastSuccessfulSyncAt: input.lastSuccessfulSyncAt,
      now: input.now
    })) {
      return "not-due";
    }
    const lastAttemptAt = input.throttle.lastAttemptAt;
    if (lastAttemptAt !== void 0 && Number.isFinite(lastAttemptAt) && input.now - lastAttemptAt < MIN_AUTO_SYNC_MINUTES * MINUTE_MS) {
      return "interval";
    }
    const day = utcDayKey(input.now);
    const count = input.throttle.day === day ? input.throttle.count : 0;
    if (count >= AUTO_SYNC_DAILY_LIMIT) return "daily-limit";
    return "ok";
  }
  function autoSyncPausedNotice(decision) {
    if (decision !== "daily-limit") return "";
    return copy.settings.dailyLimit(AUTO_SYNC_DAILY_LIMIT);
  }
  function parseThrottleState(raw) {
    if (!raw || typeof raw !== "object") return { day: "", count: 0 };
    const record = raw;
    const lastAttemptAt = record.lastAttemptAt;
    const day = record.day;
    const count = record.count;
    return {
      lastAttemptAt: typeof lastAttemptAt === "number" && Number.isFinite(lastAttemptAt) ? lastAttemptAt : void 0,
      day: typeof day === "string" ? day : "",
      count: typeof count === "number" && Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
    };
  }
  function recordAutoSyncAttempt(throttle, now) {
    const day = utcDayKey(now);
    return {
      lastAttemptAt: now,
      day,
      count: (throttle.day === day ? throttle.count : 0) + 1
    };
  }
  function createAutoSyncScheduler(options) {
    const tickMs = options.tickMs ?? AUTO_SYNC_TICK_MS;
    let handle;
    let disposed = false;
    const tick = () => {
      if (disposed || options.document.hidden === true) return;
      options.trigger(copy.triggers.periodic);
    };
    const start = () => {
      if (disposed || handle !== void 0 || options.document.hidden === true) return;
      handle = options.setInterval(tick, tickMs);
    };
    const stop = () => {
      if (handle === void 0) return;
      options.clearInterval(handle);
      handle = void 0;
    };
    const onVisibilityChange = () => {
      if (disposed) return;
      if (options.document.hidden === true) {
        stop();
        options.trigger(copy.triggers.hidden);
        return;
      }
      options.trigger(copy.triggers.visible);
      start();
    };
    const onPageHide = () => {
      if (disposed) return;
      stop();
      options.trigger(copy.triggers.pageHide);
    };
    const onPageShow = () => {
      if (disposed || options.document.hidden === true) return;
      start();
    };
    options.document.addEventListener("visibilitychange", onVisibilityChange);
    options.window.addEventListener("pagehide", onPageHide);
    options.window.addEventListener("pageshow", onPageShow);
    return {
      start,
      stop,
      dispose() {
        if (disposed) return;
        disposed = true;
        stop();
        options.document.removeEventListener("visibilitychange", onVisibilityChange);
        options.window.removeEventListener("pagehide", onPageHide);
        options.window.removeEventListener("pageshow", onPageShow);
      }
    };
  }

  // packages/userscript/src/sync.ts
  var SyncRunError = class extends Error {
    constructor(code, message, retryAt) {
      super(message);
      __publicField(this, "code");
      __publicField(this, "retryAt");
      this.name = "SyncRunError";
      this.code = code;
      this.retryAt = retryAt;
    }
  };
  var MAX_PAGE_DELAY_SECONDS = 60;
  var defaultSleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
  function createInitialProgress(platform = null) {
    return {
      phase: "idle",
      platform,
      pagesReceived: 0,
      recordsReceived: 0,
      nextPage: 1,
      totalPages: 0,
      restarts: 0,
      message: copy.sync.initial
    };
  }
  function plannedPages(remoteCount, perPage) {
    if (perPage <= 0 || remoteCount <= 0) return 0;
    return Math.ceil(remoteCount / perPage);
  }
  function validateSlice(slice, perPage, page) {
    if (!Array.isArray(slice.records)) {
      throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：第 " + page + " 页不是记录数组。");
    }
    if (slice.records.length > perPage) {
      throw new SyncRunError(
        "SOURCE_INVALID",
        "OJ 页面解析失败：第 " + page + " 页记录数 " + slice.records.length + " 超过每页上限 " + perPage + "。"
      );
    }
    const seen = /* @__PURE__ */ new Set();
    for (const record of slice.records) {
      if (!record || typeof record.external_submit_id !== "string" || record.external_submit_id === "") {
        throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：存在缺少提交号的记录。");
      }
      if (seen.has(record.external_submit_id)) {
        throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：同一页出现重复提交号。");
      }
      seen.add(record.external_submit_id);
    }
    if (typeof slice.hasNext !== "boolean") {
      throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：缺少 has_next 信息。");
    }
  }
  var COOLDOWN_DEFAULT_SECONDS = 5 * 60;
  function errorCopyInfo(info, errorCode, extra = {}) {
    return {
      reason: info.reason,
      nextStep: info.nextStep,
      message: joinErrorCopy(info),
      errorCode,
      retryAt: extra.retryAt,
      cooldown: extra.cooldown ?? false
    };
  }
  function errorText(value) {
    return (value ?? "").trim();
  }
  function isOjErrorCode(code) {
    return code === "LOGIN_REQUIRED" || code === "CHALLENGE" || code === "LAYOUT_CHANGED" || code === "ACCOUNT_MISMATCH" || code === "PAGE_UNAVAILABLE" || code === "PAGE_LIMIT";
  }
  function describeSyncError(error, nowMs = Date.now()) {
    if (error instanceof SyncRunError) {
      switch (error.code) {
        case "SYNC_SESSION_ENDED":
          return errorCopyInfo(copy.errors.sessionInvalid, error.code);
        case "RESTART_EXCEEDED":
          return errorCopyInfo(copy.errors.restartExceeded, error.code);
        case "PAGE_LIMIT":
          return errorCopyInfo(copy.errors.limitExceeded, error.code);
        case "PAGE_ORDER":
          return errorCopyInfo(copy.errors.pageOrder, error.code);
        case "SOURCE_INVALID":
          return errorCopyInfo(copy.errors.sourceInvalid, error.code);
        case "NO_SESSION":
          return errorCopyInfo(copy.errors.noSession, error.code);
        case "PAUSED":
        case "CANCELLED":
          return errorCopyInfo(copy.errors.cancelled, error.code);
        default:
          break;
      }
    }
    if (isSyncRestartExceeded(error)) {
      return errorCopyInfo(copy.errors.restartExceeded, "SYNC_RESTART_EXCEEDED");
    }
    if (error instanceof PluginApiError) {
      const code = error.code;
      const detail = errorText(error.detail);
      const message = errorText(error.message);
      if (isSessionInvalidError(error)) {
        return errorCopyInfo(copy.errors.sessionInvalid, code ?? PLUGIN_SYNC_SESSION_INVALID_CODE);
      }
      if (isAuthorizationInvalidError(error)) {
        return errorCopyInfo(copy.errors.authorizationInvalid, code ?? "PLUGIN_AUTHORIZATION_INVALID");
      }
      if (error.kind === "unauthorized") {
        return errorCopyInfo(copy.errors.authorizationInvalid, code ?? "UNAUTHORIZED");
      }
      if (error.kind === "upgrade-required") {
        return errorCopyInfo(copy.errors.upgradeRequired, code ?? "UPGRADE_REQUIRED");
      }
      if (error.kind === "rate-limited" || error.kind === "conflict" && error.retryAfterSeconds !== void 0) {
        const seconds = error.retryAfterSeconds ?? COOLDOWN_DEFAULT_SECONDS;
        const reason = detail || copy.errors.rateLimited.reason;
        return errorCopyInfo(
          { reason, nextStep: copy.errors.rateLimited.nextStep },
          code ?? "RATE_LIMITED",
          { retryAt: nowMs + seconds * 1e3, cooldown: true }
        );
      }
      if (error.kind === "conflict" && (code === "SYNC_COOLDOWN" || code === "SYNC_IN_PROGRESS")) {
        return errorCopyInfo(
          { reason: copy.errors.busy.reason, nextStep: copy.errors.rateLimited.nextStep },
          code,
          { retryAt: nowMs + COOLDOWN_DEFAULT_SECONDS * 1e3, cooldown: true }
        );
      }
      if (error.kind === "conflict" && (code === "SYNC_SESSION_BUSY" || code === "SYNC_STATE_CONFLICT" || detail.includes("已有同步") || detail.includes("状态已变化"))) {
        return errorCopyInfo(
          {
            reason: detail || copy.errors.busy.reason,
            nextStep: copy.errors.busy.nextStep
          },
          code ?? "SYNC_SESSION_BUSY"
        );
      }
      if (error.kind === "conflict" && (detail.includes("页面变化") || detail.includes("重启次数") || message.includes("重启次数"))) {
        return errorCopyInfo(copy.errors.restartExceeded, code ?? "SYNC_RESTART_EXCEEDED");
      }
      if (error.kind === "unprocessable") {
        if (detail.includes("另一个 OJ 账号") || detail.includes("另一个账号") || (code ?? "").includes("ACCOUNT")) {
          return errorCopyInfo(copy.errors.accountConflict, code ?? "UNPROCESSABLE");
        }
        if (code === "SYNC_LIMIT_EXCEEDED" || detail.includes("超过上限") || detail.includes("超过单次")) {
          return errorCopyInfo(copy.errors.limitExceeded, code ?? "SYNC_LIMIT_EXCEEDED");
        }
        if (code === "SYNC_DIGEST_MISMATCH" || detail.includes("摘要校验失败")) {
          return errorCopyInfo(copy.errors.digestMismatch, code ?? "SYNC_DIGEST_MISMATCH");
        }
        if (code === "SYNC_PAGE_ORDER" || detail.includes("页顺序")) {
          return errorCopyInfo(copy.errors.pageOrder, code ?? "SYNC_PAGE_ORDER");
        }
        if (detail.includes("授权规则") || message.includes("授权规则")) {
          return errorCopyInfo(copy.errors.riskVersion, code ?? "UNPROCESSABLE");
        }
        return errorCopyInfo(
          {
            reason: detail || message || copy.errors.requestRejected.reason,
            nextStep: copy.errors.requestRejected.nextStep
          },
          code ?? "UNPROCESSABLE"
        );
      }
      if (error.kind === "network") {
        return errorCopyInfo(copy.errors.network, code ?? "NETWORK_ERROR");
      }
      if (error.kind === "timeout") {
        return errorCopyInfo(copy.errors.timeout, code ?? "TIMEOUT");
      }
      if (error.kind === "server") {
        return errorCopyInfo(
          {
            reason: detail || copy.errors.server.reason,
            nextStep: copy.errors.server.nextStep
          },
          code ?? "SERVER_ERROR"
        );
      }
      if (error.kind === "not-found") {
        return errorCopyInfo(
          {
            reason: detail || copy.errors.notFound.reason,
            nextStep: copy.errors.notFound.nextStep
          },
          code ?? "NOT_FOUND"
        );
      }
      if (error.kind === "protocol") {
        return errorCopyInfo(copy.errors.protocol, code ?? "PROTOCOL_ERROR");
      }
      if (error.kind === "invalid-input" || error.kind === "bad-request") {
        return errorCopyInfo(
          {
            reason: detail || message || copy.errors.invalidInput.reason,
            nextStep: copy.errors.invalidInput.nextStep
          },
          code ?? "INVALID_INPUT"
        );
      }
      return errorCopyInfo(
        {
          reason: detail || message || copy.errors.unknown.reason,
          nextStep: copy.errors.unknown.nextStep
        },
        code ?? "SYNC_UNAVAILABLE"
      );
    }
    if (error instanceof Error) {
      const code = typeof error.code === "string" ? String(error.code) : "OJ_PAGE_ERROR";
      if (code === "LOGIN_REQUIRED") return errorCopyInfo(copy.errors.loginRequired, code);
      if (code === "CHALLENGE") return errorCopyInfo(copy.errors.challenge, code);
      if (code === "LAYOUT_CHANGED") return errorCopyInfo(copy.errors.layoutChanged, code);
      if (code === "ACCOUNT_MISMATCH") return errorCopyInfo(copy.errors.accountMismatch, code);
      if (code === "PAGE_LIMIT") return errorCopyInfo(copy.errors.limitExceeded, code);
      if (code === "PAGE_UNAVAILABLE") {
        return errorCopyInfo(
          {
            reason: error.message || copy.errors.pageUnavailable.reason,
            nextStep: copy.errors.pageUnavailable.nextStep
          },
          code
        );
      }
      if (isOjErrorCode(code)) {
        return errorCopyInfo(copy.errors.pageUnavailable, code);
      }
      return errorCopyInfo(
        {
          reason: error.message || toUserMessage(error),
          nextStep: copy.errors.unknown.nextStep
        },
        code
      );
    }
    return errorCopyInfo(copy.errors.unknown, "UNKNOWN");
  }
  async function runSync(options) {
    const now = options.now ?? (() => Date.now());
    const sleep = options.sleep ?? defaultSleep;
    const source = options.source;
    const platform = source.platform;
    const perPage = source.perPage;
    let progress = createInitialProgress(platform);
    const emit = (patch) => {
      const next = { ...progress, ...patch };
      if (patch.phase !== void 0 && patch.phase !== "error" && patch.phase !== "cooldown" && patch.nextStep === void 0) {
        delete next.nextStep;
      }
      progress = next;
      options.onProgress?.(progress);
      return progress;
    };
    let session = options.session ?? null;
    let pageDelayMs = 0;
    let totalPages = session?.totalPages ?? 0;
    let restarts = session?.restarts ?? 0;
    let currentPage = session?.expectedPage ?? 1;
    const interruption = () => {
      if (options.isCancelled?.()) {
        throw new SyncRunError("CANCELLED", copy.errors.cancelled.reason);
      }
      if (options.shouldPause?.()) {
        throw new SyncRunError("PAUSED", copy.sync.paused(currentPage));
      }
    };
    const continuation = () => {
      if (!session) throw new SyncRunError("NO_SESSION", copy.errors.noSession.reason);
      return {
        requestId: options.requestId,
        platform,
        sessionId: session.sessionId,
        sessionToken: session.sessionToken,
        expectedPage: currentPage,
        totalPages,
        restarts
      };
    };
    try {
      if (!session) {
        emit({ phase: "starting", message: copy.sync.counting });
        const remoteCount = await source.remoteCount();
        const pages = plannedPages(remoteCount, perPage);
        totalPages = pages;
        emit({ phase: "starting", message: copy.sync.creating, totalPages });
        const started = await options.client.createSyncSession({
          token: options.token,
          platform,
          requestId: options.requestId,
          perPage,
          remoteCount,
          account: options.account
        });
        const sessionStatus = started.session.status;
        if (sessionStatus !== void 0 && sessionStatus !== "ACTIVE") {
          throw new SyncRunError("SYNC_SESSION_ENDED", copy.sync.restartingSession);
        }
        const limits = started.session.limits;
        const maxPages = limits.max_pages > 0 ? limits.max_pages : pages;
        if (pages > maxPages) {
          throw new SyncRunError(
            "PAGE_LIMIT",
            "记录数超过单次同步上限（" + maxPages + " 页 / " + limits.max_records + " 条），本次已停止；请稍后再试或联系管理员。"
          );
        }
        pageDelayMs = Math.min(
          MAX_PAGE_DELAY_SECONDS,
          Math.max(0, Math.floor(started.session.page_delay_seconds))
        ) * 1e3;
        session = {
          requestId: options.requestId,
          platform,
          sessionId: started.session.session_id,
          sessionToken: started.session.session_token,
          expectedPage: started.session.expected_page,
          totalPages,
          restarts
        };
        currentPage = started.session.expected_page;
        emit({
          phase: "syncing",
          sessionId: session.sessionId,
          nextPage: currentPage,
          totalPages,
          message: started.replayed ? copy.sync.replayed(currentPage) : copy.sync.starting
        });
      } else {
        emit({
          phase: "syncing",
          sessionId: session.sessionId,
          nextPage: currentPage,
          totalPages,
          restarts,
          message: copy.sync.resuming(currentPage)
        });
      }
      let nextSubmitAt = 0;
      let emptyPageSent = false;
      while (true) {
        interruption();
        source.prefetch?.(currentPage);
        const waitMs = nextSubmitAt - now();
        if (waitMs > 0) {
          emit({
            phase: "syncing",
            nextPage: currentPage,
            message: copy.sync.waiting(Math.ceil(waitMs / 1e3), currentPage)
          });
          await sleep(waitMs);
          interruption();
        }
        emit({
          phase: "syncing",
          nextPage: currentPage,
          message: copy.sync.reading(currentPage)
        });
        const slice = await source.fetchPage(currentPage);
        validateSlice(slice, perPage, currentPage);
        if (slice.records.length === 0 && !slice.hasNext) {
          if (emptyPageSent) {
            throw new SyncRunError(
              "PAGE_LIMIT",
              "远端记录数与服务端预期不一致：已到最后一页但服务端仍要求继续上传。"
            );
          }
          emptyPageSent = true;
        }
        const digest = await computePageDigest(slice.records);
        if (totalPages <= 0 || currentPage + 1 <= totalPages) {
          source.prefetch?.(currentPage + 1);
        }
        const submittedAt = now();
        const receipt = await options.client.submitPage({
          sessionToken: session.sessionToken,
          sessionId: session.sessionId,
          page: currentPage,
          records: slice.records,
          hasNext: slice.hasNext,
          checkpoint: slice.checkpoint,
          digest
        });
        nextSubmitAt = submittedAt + pageDelayMs;
        if (!receipt.duplicated) {
          progress = {
            ...progress,
            pagesReceived: progress.pagesReceived + 1,
            recordsReceived: progress.recordsReceived + receipt.accepted
          };
        }
        if (receipt.completed) {
          const state = await readFinalState(options.client, session, receipt);
          const finalProgress = emit({
            phase: "completed",
            sessionId: void 0,
            nextPage: 1,
            pagesReceived: state.pages_received,
            recordsReceived: state.records_received,
            message: copy.sync.completed(state.pages_received, state.records_received)
          });
          return { status: "completed", state, progress: finalProgress };
        }
        const nextExpected = receipt.next_expected_page ?? currentPage + 1;
        if (nextExpected === 1 && currentPage > 1) {
          restarts += 1;
          if (restarts > PLUGIN_MAX_SYNC_RESTARTS) {
            throw new SyncRunError("RESTART_EXCEEDED", copy.errors.restartExceeded.reason);
          }
          source.reset?.();
          currentPage = 1;
          emit({
            phase: "restarting",
            restarts,
            nextPage: 1,
            message: copy.sync.restarting(restarts, PLUGIN_MAX_SYNC_RESTARTS)
          });
          continue;
        }
        if (nextExpected <= currentPage) {
          throw new SyncRunError(
            "PAGE_ORDER",
            "服务端回执页码异常（next_expected_page=" + nextExpected + "），已停止本次同步。"
          );
        }
        currentPage = nextExpected;
        if (totalPages > 0 && currentPage > totalPages + 1) {
          throw new SyncRunError("PAGE_LIMIT", "服务端要求的页码超过远端总页数，已停止本次同步。");
        }
        if (totalPages === 0 && slice.hasNext) {
          totalPages = currentPage;
        }
        emit({
          phase: "syncing",
          nextPage: currentPage,
          pagesReceived: progress.pagesReceived,
          recordsReceived: progress.recordsReceived,
          restarts,
          message: copy.sync.uploaded(progress.pagesReceived, currentPage)
        });
      }
    } catch (error) {
      if (error instanceof SyncRunError && error.code === "SYNC_SESSION_ENDED") throw error;
      if (isSessionInvalidError(error)) throw error;
      if (error instanceof SyncRunError && error.code === "PAUSED") {
        const paused = emit({
          phase: "paused",
          nextPage: currentPage,
          sessionId: session?.sessionId,
          message: copy.sync.paused(currentPage)
        });
        return { status: "paused", continuation: continuation(), progress: paused };
      }
      if (error instanceof SyncRunError && error.code === "CANCELLED") {
        emit({
          phase: "paused",
          nextPage: currentPage,
          sessionId: session?.sessionId,
          message: copy.sync.cancelled
        });
        return { status: "paused", continuation: continuation(), progress };
      }
      const info = describeSyncError(error, now());
      emit({
        phase: info.cooldown ? "cooldown" : "error",
        errorCode: info.errorCode,
        retryAt: info.retryAt,
        nextPage: currentPage,
        sessionId: session?.sessionId,
        message: info.reason,
        nextStep: info.nextStep
      });
      if (error instanceof PluginApiError || error instanceof SyncRunError) throw error;
      throw new SyncRunError(info.errorCode, info.message, info.retryAt);
    }
  }
  async function readFinalState(client, session, receipt) {
    try {
      return await client.getSyncSession({
        sessionToken: session.sessionToken,
        sessionId: session.sessionId
      });
    } catch {
      const expiresAt = new Date(Date.now() + 30 * 60 * 1e3).toISOString();
      return {
        session_id: session.sessionId,
        platform: session.platform,
        status: "DONE",
        pages_received: receipt.page,
        records_received: receipt.accepted,
        expected_page: receipt.page,
        completed: true,
        expires_at: expiresAt,
        last_error: null
      };
    }
  }

  // packages/userscript/src/ui.ts
  function autoSyncNoteText(minutes) {
    if (minutes === 0) return copy.settings.noteOff;
    return copy.settings.noteOn(autoSyncIntervalLabel(minutes), AUTO_SYNC_DAILY_LIMIT);
  }
  var PANEL_STYLES = [
    ":host{all:initial;color-scheme:light dark}",
    ".root{position:fixed;left:0;top:0;z-index:2147483000;font:13px/1.5 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;color:#18212f;touch-action:none;will-change:transform}",
    ".root.is-snapping{transition:transform 140ms cubic-bezier(.23,1,.32,1)}",
    ".root[data-dragging] .capsule{cursor:grabbing}",
    "button{font:inherit;cursor:pointer;border:0}",
    "[hidden]{display:none !important}",
    ".capsule{box-sizing:border-box;display:flex;min-width:40px;min-height:96px;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:12px 9px;color:#fff;background:#2563eb;border-radius:14px 0 0 14px;box-shadow:0 8px 24px rgb(15 23 42/20%);white-space:nowrap;cursor:grab}",
    ".root[data-side=left] .capsule{border-radius:0 14px 14px 0}",
    ".capsule-label{writing-mode:vertical-rl;letter-spacing:.04em}",
    ".capsule-status{box-sizing:border-box;width:12px;height:12px;flex:none;border:2px solid rgb(255 255 255/58%);border-radius:50%;background:rgb(255 255 255/92%)}",
    ".capsule-status[data-state=syncing],.capsule-status[data-state=starting],.capsule-status[data-state=restarting]{border-color:rgb(255 255 255/38%);border-top-color:#fff;border-radius:50%;background:transparent;animation:jufe-spin .7s linear infinite}",
    ".capsule-status[data-state=error]{border-radius:2px;background:transparent;transform:rotate(45deg)}",
    ".capsule-status[data-state=cooldown]{border-style:dashed;background:transparent}",
    ".capsule-status[data-state=completed]{border-radius:50% 50% 3px 50%;background:#fff;transform:rotate(45deg)}",
    ".capsule-status[data-state=interrupted],.capsule-status[data-state=paused]{border-radius:50%;background:rgb(255 255 255/92%)}",
    "@keyframes jufe-spin{to{transform:rotate(360deg)}}",
    ".card{box-sizing:border-box;position:absolute;top:0;right:0;width:min(320px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow-y:auto;padding:14px;border:1px solid rgb(148 163 184/35%);border-radius:14px;background:rgb(255 255 255/97%);box-shadow:0 18px 50px rgb(15 23 42/22%);opacity:0;transform:translateY(4px) scale(.98);transition:opacity 140ms ease,transform 140ms ease;pointer-events:none}",
    ".root[data-side=left] .card{right:auto;left:0}",
    ".card.is-visible{opacity:1;transform:none;pointer-events:auto}",
    ".card.is-closing{opacity:0;transform:translateY(4px) scale(.96);transition-duration:180ms}",
    ".heading{margin:0 0 2px;font-weight:700}",
    ".version{margin:0 0 8px;font-size:11px;color:#64748b}",
    ".status{min-height:42px;margin:0 0 6px;color:#475569}",
    ".status[data-tone=error]{color:#b91c1c}",
    ".status[data-tone=warn]{color:#b45309}",
    ".status[data-tone=success]{color:#047857}",
    ".next-step{margin:0 0 8px;font-size:12px;color:#334155}",
    ".hint{margin:0 0 8px;font-size:11px;color:#64748b}",
    ".guide{margin:0 0 10px;padding:10px;border:1px solid rgb(148 163 184/35%);border-radius:10px;background:rgb(248 250 252/80%)}",
    ".guide-steps{margin:0 0 8px;padding-left:18px;font-size:12px;line-height:1.6;color:#334155}",
    ".guide-steps li{margin:0 0 3px}",
    ".trust{margin:0;font-size:11px;line-height:1.5;color:#475569}",
    ".last-sync{margin:0 0 6px;font-size:11px;color:#64748b}",
    ".meta{margin:0 0 10px;font-size:11px;color:#64748b}",
    ".forget-note{margin:0 0 10px;font-size:11px;line-height:1.5;color:#64748b}",
    ".progress{display:block;width:100%;height:6px;margin:0 0 12px;accent-color:#2563eb}",
    ".settings{display:flex;flex-direction:column;gap:4px;margin:0 0 10px;font-size:12px;color:#475569}",
    ".settings-note{margin:0;font-size:11px;line-height:1.5;color:#64748b}",
    ".settings-note-warn{color:#b45309}",
    ".settings-label{display:flex;align-items:center;justify-content:space-between;gap:12px}",
    ".settings-select{min-width:92px;padding:5px 7px;border:1px solid rgb(148 163 184/45%);border-radius:7px;background:transparent;color:inherit}",
    ".actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}",
    ".action{border-radius:9px;padding:7px 12px;background:#2563eb;color:#fff}",
    ".action:disabled{opacity:.55;cursor:default}",
    ".link{background:transparent;color:#475569;padding:7px 4px}",
    "@media (prefers-reduced-motion:reduce){.capsule-status{animation:none}}"
  ].join("");
  function createElement(document, tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== void 0) element.textContent = text;
    return element;
  }
  function primaryActionFor(view, nowMs = Date.now()) {
    const { progress, authorized } = view;
    switch (progress.phase) {
      case "starting":
      case "syncing":
      case "restarting":
        return { action: "pause", label: copy.buttons.pause, disabled: false };
      case "paused":
      case "interrupted":
        return {
          action: authorized ? "resume" : "connect",
          label: authorized ? copy.buttons.resume : copy.buttons.connect,
          disabled: false
        };
      case "cooldown": {
        const cooling = progress.retryAt === void 0 || progress.retryAt > nowMs;
        return cooling ? { action: "retry", label: copy.buttons.cooldown, disabled: true } : { action: "retry", label: copy.buttons.retry, disabled: false };
      }
      case "error":
        return {
          action: authorized ? "retry" : "connect",
          label: authorized ? copy.buttons.retry : copy.buttons.connect,
          disabled: false
        };
      case "completed":
        return {
          action: authorized ? "sync" : "connect",
          label: authorized ? copy.buttons.syncAgain : copy.buttons.connect,
          disabled: false
        };
      case "idle":
      default:
        return {
          action: authorized ? "sync" : "connect",
          label: authorized ? copy.buttons.sync : copy.buttons.connect,
          disabled: false
        };
    }
  }
  function cooldownText(retryAt, now) {
    if (!retryAt || retryAt <= now) return "";
    const seconds = Math.ceil((retryAt - now) / 1e3);
    if (seconds >= 60) return copy.meta.cooldownMinutes(Math.ceil(seconds / 60));
    return copy.meta.cooldownSeconds(seconds);
  }
  function isPanelPosition(value) {
    if (!value || typeof value !== "object") return false;
    const position = value;
    return (position.side === "left" || position.side === "right") && typeof position.offsetY === "number" && Number.isFinite(position.offsetY);
  }
  function formatRelativeTime(timestamp, current) {
    const minutes = Math.floor(Math.max(0, current - timestamp) / 6e4);
    if (minutes < 1) return copy.meta.justNow;
    if (minutes < 60) return copy.meta.minutesAgo(minutes);
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return copy.meta.hoursAgo(hours);
    return copy.meta.daysAgo(Math.floor(hours / 24));
  }
  function statusToneFor(phase) {
    if (phase === "error") return "error";
    if (phase === "cooldown") return "warn";
    if (phase === "completed") return "success";
    return "neutral";
  }
  function statusTextFor(view) {
    const { progress, authorized } = view;
    if (progress.phase === "idle" && progress.message === copy.sync.initial) {
      return authorized ? copy.status.connectedIdle : copy.auth.idle;
    }
    return progress.message;
  }
  function metaTextFor(view, now) {
    const state = view.progress;
    const pieces = [];
    if (view.platformLabel) pieces.push(copy.meta.platform(view.platformLabel));
    const activePhases = [
      "starting",
      "syncing",
      "restarting",
      "paused",
      "interrupted",
      "cooldown",
      "error"
    ];
    if (activePhases.includes(state.phase)) {
      pieces.push(copy.meta.page(state.nextPage, state.totalPages));
    }
    if (activePhases.includes(state.phase) || state.phase === "completed" || state.pagesReceived > 0 || state.recordsReceived > 0) {
      pieces.push(copy.meta.uploaded(state.pagesReceived, state.recordsReceived));
    }
    if (state.restarts > 0) pieces.push(copy.meta.restarts(state.restarts));
    const cooldown = cooldownText(state.retryAt, now);
    if (cooldown) pieces.push(cooldown);
    return pieces.join(" · ");
  }
  function mountSyncPanel(options) {
    const document = options.document;
    const now = options.now ?? (() => Date.now());
    const host = createElement(document, "div");
    host.dataset.jufeAlgoSync = "";
    const shadow = host.attachShadow({ mode: "open" });
    const style = createElement(document, "style");
    style.textContent = PANEL_STYLES;
    shadow.append(style);
    const root = createElement(document, "div", "root");
    const capsule = createElement(document, "button", "capsule");
    capsule.type = "button";
    capsule.setAttribute("aria-expanded", "false");
    const capsuleLabel = createElement(
      document,
      "span",
      "capsule-label",
      copy.panel.capsuleLabel
    );
    const capsuleStatus = createElement(document, "span", "capsule-status");
    capsuleStatus.setAttribute("aria-hidden", "true");
    capsule.append(capsuleLabel, capsuleStatus);
    const card = createElement(document, "section", "card");
    card.hidden = true;
    card.setAttribute("aria-label", copy.panel.title);
    const heading = createElement(document, "h2", "heading", copy.panel.title);
    const versionLine = createElement(
      document,
      "p",
      "version",
      options.version ? copy.panel.version(options.version) : ""
    );
    const guide = createElement(document, "div", "guide");
    guide.dataset.testid = "connect-guide";
    guide.setAttribute("aria-label", copy.guide.ariaLabel);
    const guideSteps = createElement(document, "ol", "guide-steps");
    const guideStepLogin = createElement(document, "li");
    const guideStepConnect = createElement(
      document,
      "li",
      void 0,
      copy.guide.stepConnect
    );
    const guideStepBack = createElement(document, "li", void 0, copy.guide.stepBack);
    guideSteps.append(guideStepLogin, guideStepConnect, guideStepBack);
    const trust = createElement(document, "p", "trust", copy.guide.trust);
    trust.dataset.testid = "trust-note";
    guide.append(guideSteps, trust);
    const status = createElement(document, "p", "status");
    status.setAttribute("aria-live", "polite");
    status.dataset.testid = "sync-status";
    const nextStep = createElement(document, "p", "next-step");
    nextStep.dataset.testid = "sync-next-step";
    nextStep.hidden = true;
    const hint = createElement(document, "p", "hint");
    hint.dataset.testid = "sync-hint";
    hint.hidden = true;
    const lastSync = createElement(document, "p", "last-sync");
    lastSync.dataset.testid = "last-sync";
    lastSync.hidden = true;
    const meta = createElement(document, "p", "meta");
    meta.dataset.testid = "sync-meta";
    const progress = document.createElement("progress");
    progress.className = "progress";
    progress.setAttribute("aria-label", copy.panel.progressAria);
    progress.hidden = true;
    const settings = createElement(document, "div", "settings");
    const settingsLabel = createElement(
      document,
      "label",
      "settings-label",
      copy.settings.label
    );
    const autoSync = document.createElement("select");
    autoSync.className = "settings-select";
    autoSync.dataset.setting = "auto-sync-minutes";
    autoSync.setAttribute("aria-label", copy.settings.ariaLabel);
    for (const minutes of AUTO_SYNC_MINUTE_OPTIONS) {
      const option = document.createElement("option");
      option.value = String(minutes);
      option.textContent = autoSyncIntervalLabel(minutes);
      autoSync.append(option);
    }
    autoSync.value = String(
      normalizeAutoSyncMinutes(options.autoSyncMinutes ?? DEFAULT_AUTO_SYNC_MINUTES)
    );
    autoSync.addEventListener("change", () => {
      if (autoSync.disabled) return;
      const minutes = normalizeAutoSyncMinutes(Number(autoSync.value));
      note.textContent = autoSyncNoteText(minutes);
      options.onAutoSyncChange?.(minutes);
    });
    settingsLabel.append(autoSync);
    const note = createElement(document, "p", "settings-note");
    note.dataset.testid = "auto-sync-note";
    note.textContent = autoSyncNoteText(Number(autoSync.value));
    const pauseNote = createElement(document, "p", "settings-note settings-note-warn");
    pauseNote.dataset.testid = "auto-sync-paused";
    pauseNote.hidden = true;
    settings.append(settingsLabel, note, pauseNote);
    const updateNote = createElement(document, "p", "meta");
    updateNote.dataset.testid = "update-note";
    updateNote.hidden = true;
    const forgetNote = createElement(
      document,
      "p",
      "forget-note",
      copy.settings.forgetNote
    );
    forgetNote.dataset.testid = "forget-note";
    forgetNote.hidden = true;
    const actions = createElement(document, "div", "actions");
    const updateButton = createElement(
      document,
      "button",
      "link",
      copy.buttons.checkUpdate
    );
    updateButton.type = "button";
    updateButton.dataset.action = "check-update";
    updateButton.addEventListener("click", () => {
      if (!options.onCheckUpdate || updateButton.disabled) return;
      updateButton.disabled = true;
      updateButton.textContent = copy.buttons.checkingUpdate;
      updateNote.hidden = false;
      updateNote.textContent = copy.update.checking;
      void options.onCheckUpdate().then((message) => {
        updateNote.textContent = message;
      }).catch(() => {
        updateNote.textContent = copy.update.failure;
      }).finally(() => {
        updateButton.disabled = false;
        updateButton.textContent = copy.buttons.checkUpdate;
      });
    });
    const forgetButton = createElement(
      document,
      "button",
      "link",
      copy.buttons.forget
    );
    forgetButton.type = "button";
    forgetButton.dataset.action = "forget";
    forgetButton.addEventListener("click", () => options.onAction("forget"));
    const closeButton = createElement(
      document,
      "button",
      "link",
      copy.buttons.close
    );
    closeButton.type = "button";
    closeButton.dataset.action = "close";
    closeButton.addEventListener("click", () => toggle(false));
    const primary = createElement(document, "button", "action");
    primary.type = "button";
    primary.dataset.action = "primary";
    primary.addEventListener("click", () => {
      const action = primary.dataset.intent;
      if (action) options.onAction(action);
    });
    actions.append(updateButton, forgetButton, closeButton, primary);
    card.append(
      heading,
      versionLine,
      guide,
      status,
      nextStep,
      hint,
      lastSync,
      meta,
      progress,
      settings,
      updateNote,
      forgetNote,
      actions
    );
    root.append(capsule, card);
    shadow.append(root);
    document.body.append(host);
    const ANIMATION_OPEN_MS = 140;
    const ANIMATION_CLOSE_MS = 180;
    const AUTO_COLLAPSE_MS = 2500;
    const RELATIVE_REFRESH_MS = 6e4;
    const CAPSULE_FALLBACK = { width: 40, height: 96 };
    const viewport = () => ({
      width: document.defaultView?.innerWidth ?? 1024,
      height: document.defaultView?.innerHeight ?? 768
    });
    const capsuleSize = () => {
      const rect = capsule.getBoundingClientRect();
      return {
        width: rect.width || capsule.offsetWidth || CAPSULE_FALLBACK.width,
        height: rect.height || capsule.offsetHeight || CAPSULE_FALLBACK.height
      };
    };
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    let currentPosition = { side: "right", offsetY: viewport().height * 0.42 };
    let hasExplicitPosition = false;
    let hasDragged = false;
    const setPosition = (position) => {
      const size = viewport();
      const dimensions = capsuleSize();
      const offsetY = clamp(position.offsetY, 0, Math.max(0, size.height - dimensions.height));
      host.dataset.side = position.side;
      root.dataset.side = position.side;
      root.style.transform = position.side === "left" ? "translate3d(0, " + offsetY + "px, 0)" : "translate3d(" + Math.max(0, size.width - dimensions.width) + "px, " + offsetY + "px, 0)";
      currentPosition = { side: position.side, offsetY };
      hasExplicitPosition = true;
      return currentPosition;
    };
    const handleResize = () => {
      if (hasExplicitPosition) setPosition(currentPosition);
    };
    document.defaultView?.addEventListener("resize", handleResize);
    setPosition({ side: "right", offsetY: viewport().height * 0.42 });
    if (options.position) {
      void Promise.resolve(options.position.get()).then((saved) => {
        if (hasDragged) return;
        if (isPanelPosition(saved)) setPosition(saved);
      });
    }
    let drag = null;
    let suppressClick = false;
    let snapTimer;
    const stopDragListeners = () => {
      document.removeEventListener("pointermove", onMouseMove);
      document.removeEventListener("pointerup", onMouseUp);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
    const onMouseMove = (event) => {
      if (!drag) return;
      const size = viewport();
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      drag.moved || (drag.moved = Math.abs(dx) > 4 || Math.abs(dy) > 4);
      drag.lastLeft = clamp(drag.startLeft + dx, 0, Math.max(0, size.width - drag.width));
      drag.lastTop = clamp(drag.startTop + dy, 0, Math.max(0, size.height - drag.height));
      drag.position = {
        side: drag.lastLeft + drag.width / 2 < size.width / 2 ? "left" : "right",
        offsetY: drag.lastTop
      };
      root.dataset.dragging = "true";
      root.classList.remove("is-snapping");
      root.style.transform = "translate3d(" + drag.lastLeft + "px, " + drag.lastTop + "px, 0)";
    };
    const onMouseUp = () => {
      if (!drag) return;
      const moved = drag.moved;
      const position = drag.position;
      stopDragListeners();
      drag = null;
      delete root.dataset.dragging;
      if (!moved) {
        setPosition(currentPosition);
        return;
      }
      suppressClick = true;
      hasDragged = true;
      root.classList.add("is-snapping");
      const saved = setPosition(position);
      if (snapTimer !== void 0) clearTimeout(snapTimer);
      snapTimer = setTimeout(() => root.classList.remove("is-snapping"), ANIMATION_OPEN_MS);
      void options.position?.set(saved);
    };
    const startDrag = (event) => {
      if (event.button !== 0 || drag) return;
      const size = viewport();
      const dimensions = capsuleSize();
      const rect = capsule.getBoundingClientRect();
      const startLeft = rect.width > 0 ? rect.left : currentPosition.side === "left" ? 0 : Math.max(0, size.width - dimensions.width);
      const startTop = rect.height > 0 ? rect.top : currentPosition.offsetY;
      drag = {
        startX: event.clientX,
        startY: event.clientY,
        startLeft,
        startTop,
        width: dimensions.width,
        height: dimensions.height,
        moved: false,
        lastLeft: startLeft,
        lastTop: startTop,
        position: currentPosition
      };
      document.addEventListener("pointermove", onMouseMove);
      document.addEventListener("pointerup", onMouseUp);
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    };
    capsule.addEventListener("pointerdown", startDrag);
    capsule.addEventListener("mousedown", startDrag);
    let openTimer;
    let closeTimer;
    let autoCollapseTimer;
    let relativeTimer;
    const isOpen = () => !card.hidden && !card.classList.contains("is-closing");
    const toggle = (open) => {
      const next = open === void 0 ? !isOpen() : open;
      if (next) {
        if (closeTimer !== void 0) {
          clearTimeout(closeTimer);
          closeTimer = void 0;
        }
        card.hidden = false;
        card.classList.remove("is-closing");
        card.classList.remove("is-visible");
        if (openTimer !== void 0) clearTimeout(openTimer);
        openTimer = setTimeout(() => {
          card.classList.add("is-visible");
          openTimer = void 0;
        }, 0);
      } else {
        if (openTimer !== void 0) {
          clearTimeout(openTimer);
          openTimer = void 0;
        }
        card.classList.remove("is-visible");
        card.classList.add("is-closing");
        if (closeTimer !== void 0) clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
          card.hidden = true;
          card.classList.remove("is-closing");
          closeTimer = void 0;
        }, ANIMATION_CLOSE_MS);
      }
      capsule.setAttribute("aria-expanded", next ? "true" : "false");
    };
    capsule.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      toggle();
    });
    let timer;
    let lastView = null;
    const renderLastSync = () => {
      const timestamp = lastView?.lastSuccessAt;
      if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
        lastSync.hidden = true;
        return;
      }
      lastSync.hidden = false;
      lastSync.textContent = copy.meta.lastSync(formatRelativeTime(timestamp, now()));
    };
    const render = () => {
      const view = lastView;
      if (!view) return;
      const { progress: state } = view;
      const action = primaryActionFor(view, now());
      const tone = statusToneFor(state.phase);
      capsuleStatus.dataset.state = state.phase;
      capsule.dataset.state = state.phase;
      card.dataset.tone = tone;
      status.dataset.tone = tone;
      status.textContent = statusTextFor(view);
      nextStep.hidden = !state.nextStep;
      nextStep.textContent = state.nextStep ?? "";
      const syncing = state.phase === "starting" || state.phase === "syncing" || state.phase === "restarting";
      hint.hidden = !syncing;
      hint.textContent = syncing ? copy.status.keepOpen : "";
      meta.textContent = metaTextFor(view, now());
      if (state.totalPages > 0) {
        progress.hidden = false;
        progress.max = state.totalPages;
        progress.value = Math.min(state.pagesReceived, state.totalPages);
      } else {
        progress.hidden = true;
        progress.max = 1;
        progress.value = 0;
      }
      primary.textContent = action.label;
      primary.disabled = action.disabled;
      primary.dataset.intent = action.action;
      guide.hidden = view.authorized;
      guideStepLogin.textContent = copy.guide.stepLogin(view.platformLabel);
      settings.hidden = !view.authorized;
      autoSync.disabled = !view.authorized;
      forgetButton.hidden = !view.authorized;
      forgetNote.hidden = !view.authorized;
      const autoSyncNotice = view.autoSyncNotice ?? "";
      pauseNote.hidden = autoSyncNotice === "";
      pauseNote.textContent = autoSyncNotice;
      renderLastSync();
    };
    relativeTimer = setInterval(renderLastSync, RELATIVE_REFRESH_MS);
    const handle = {
      host,
      update(view) {
        const enteredCompleted = lastView?.progress.phase !== "completed" && view.progress.phase === "completed";
        lastView = view;
        render();
        if (autoCollapseTimer !== void 0) {
          clearTimeout(autoCollapseTimer);
          autoCollapseTimer = void 0;
        }
        if (enteredCompleted) {
          autoCollapseTimer = setTimeout(() => {
            autoCollapseTimer = void 0;
            toggle(false);
          }, AUTO_COLLAPSE_MS);
        }
        if (options.countdown !== false && !timer) {
          timer = setInterval(render, 1e3);
        }
      },
      isOpen() {
        return isOpen();
      },
      toggle(open) {
        toggle(open);
      },
      destroy() {
        if (timer !== void 0) {
          clearInterval(timer);
          timer = void 0;
        }
        if (relativeTimer !== void 0) {
          clearInterval(relativeTimer);
          relativeTimer = void 0;
        }
        if (openTimer !== void 0) clearTimeout(openTimer);
        if (closeTimer !== void 0) clearTimeout(closeTimer);
        if (autoCollapseTimer !== void 0) clearTimeout(autoCollapseTimer);
        if (snapTimer !== void 0) clearTimeout(snapTimer);
        stopDragListeners();
        document.defaultView?.removeEventListener("resize", handleResize);
        host.remove();
      }
    };
    return handle;
  }

  // packages/userscript/src/update.ts
  var parseUserscriptMetaVersion = (meta) => {
    const match = /@version\s+(\d+\.\d+\.\d+)\b/.exec(meta);
    return match?.[1] ?? null;
  };
  var compareVersions = (left, right) => {
    const a = left.split(".").map(Number);
    const b = right.split(".").map(Number);
    for (let index = 0; index < 3; index += 1) {
      const diff = (a[index] ?? 0) - (b[index] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };
  var checkUserscriptUpdate = async (input) => {
    const separator = input.metaUrl.includes("?") ? "&" : "?";
    const metaUrl = input.metaUrl + separator + "t=" + (input.now?.() ?? Date.now());
    const response = await input.fetchImpl(metaUrl, {
      cache: "no-store",
      headers: { Accept: "text/plain" }
    });
    if (!response.ok) throw new Error(copy.update.failure);
    const latest = parseUserscriptMetaVersion(await response.text());
    if (!latest) throw new Error(copy.update.failure);
    return compareVersions(latest, input.currentVersion) > 0 ? { kind: "available", version: latest, downloadUrl: input.downloadUrl } : { kind: "latest", version: input.currentVersion };
  };

  // packages/userscript/src/index.ts
  var STORAGE_KEYS = {
    /** API 基址覆盖（部署迁移用；默认用构建注入值）。 */
    apiOrigin: "jufe-algo.api-origin",
    /** 自动同步间隔（分钟，0=关闭）。 */
    autoSyncMinutes: "jufe-algo.auto-sync-minutes",
    /** 旧版自动同步间隔（小时，0=关闭）：只读，读到就换算成分钟并迁移。 */
    autoSyncHours: "jufe-algo.auto-sync-hours",
    /** 自动同步节流状态（上次触发时间 + 当日次数，JSON）。 */
    autoSyncThrottle: "jufe-algo.auto-sync-throttle",
    /** 上次成功同步时间（毫秒）。 */
    lastSuccessAt: "jufe-algo.last-success-at",
    /** 同步断点 request_id（同 id 重放会恢复服务端会话）。 */
    requestId: "jufe-algo.sync-request-id",
    /** 面板位置（胶囊吸附左侧/右侧 + offsetY，JSON）。 */
    panelPosition: "jufe-algo.panel-position"
  };
  var PLATFORM_ORIGIN = {
    LUOGU: PLUGIN_SITE_ORIGINS.LUOGU[0],
    QOJ: PLUGIN_SITE_ORIGINS.QOJ[0],
    ATCODER: PLUGIN_SITE_ORIGINS.ATCODER[0]
  };
  function detectPlatform(location) {
    const host = (location?.hostname ?? "").toLowerCase();
    for (const platform of PLUGIN_PLATFORMS) {
      const matched = PLUGIN_SITE_ORIGINS[platform].some(
        (origin) => new URL(origin).hostname.toLowerCase() === host
      );
      if (matched) return platform;
    }
    return null;
  }
  function resolveApiOrigin(store, fallback = DEFAULT_API_ORIGIN) {
    const raw = store.get(STORAGE_KEYS.apiOrigin);
    if (typeof raw !== "string" || raw.trim() === "") return fallback;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return fallback;
      return parsed.origin;
    } catch {
      return fallback;
    }
  }
  function createBrowserOjFetcher(gm, fetchImpl = globalThis.fetch) {
    const viaFetch = async (url) => {
      if (typeof fetchImpl !== "function") throw new Error("fetch 不可用");
      const response = await fetchImpl(url, {
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "text/html,application/xhtml+xml" }
      });
      return {
        url: response.url || url,
        status: response.status,
        text: await response.text()
      };
    };
    const viaGm = (url) => {
      const request = gm.xmlHttpRequest;
      if (!request) return Promise.reject(new Error("GM_xmlhttpRequest 不可用"));
      return new Promise((resolve, reject) => {
        try {
          request({
            method: "GET",
            url,
            headers: { Accept: "text/html,application/xhtml+xml" },
            timeout: 2e4,
            // OJ 页面需要登录态 Cookie；/api/plugin/* 才要求 anonymous:true。
            anonymous: false,
            onload: (response) => resolve({
              url,
              status: response.status,
              text: typeof response.responseText === "string" ? response.responseText : ""
            }),
            onerror: () => reject(new Error("OJ 页面网络错误")),
            ontimeout: () => reject(new Error("OJ 页面请求超时"))
          });
        } catch (error) {
          reject(error instanceof Error ? error : new Error("OJ 页面请求失败"));
        }
      });
    };
    return async (url) => {
      try {
        return await viaFetch(url);
      } catch (error) {
        try {
          return await viaGm(url);
        } catch {
          throw error instanceof Error ? error : new Error("OJ 页面请求失败");
        }
      }
    };
  }
  async function startUserscript(input = {}) {
    const document = input.document ?? globalThis.document;
    const location = input.location ?? globalThis.location;
    if (!document || !location) return null;
    const detected = detectPlatform(location);
    if (!detected) return null;
    const platform = detected;
    const gm = input.gm ?? resolveGmGlobals(globalThis);
    const store = createKeyValueStore(gm);
    const apiOrigin = resolveApiOrigin(store);
    const fetchImpl = resolveFetchImpl(gm);
    const tokens = createTokenStore(store, apiOrigin);
    const client = createPluginClient({
      baseUrl: apiOrigin,
      clientVersion: USERSCRIPT_VERSION,
      fetchImpl
    });
    let progress = createInitialProgress(platform);
    let continuation = null;
    let running = false;
    let pauseRequested = false;
    let cancelled = false;
    let panel = null;
    let disposed = false;
    const lastSuccessKey = STORAGE_KEYS.lastSuccessAt + "." + apiOrigin + "." + platform;
    const requestIdKey = STORAGE_KEYS.requestId + "." + apiOrigin + "." + platform;
    const throttleKey = STORAGE_KEYS.autoSyncThrottle + "." + apiOrigin + "." + platform;
    let autoSyncMinutes = resolveAutoSyncMinutes(
      store.get(STORAGE_KEYS.autoSyncMinutes),
      store.get(STORAGE_KEYS.autoSyncHours)
    );
    if (typeof store.get(STORAGE_KEYS.autoSyncMinutes) !== "number" && typeof store.get(STORAGE_KEYS.autoSyncHours) === "number") {
      store.set(STORAGE_KEYS.autoSyncMinutes, autoSyncMinutes);
    }
    const currentToken = () => {
      return tokens.load(platform)?.token ?? null;
    };
    const render = () => {
      const stored = tokens.load(platform);
      panel?.update({
        progress,
        authorized: stored !== null,
        platformLabel: PLATFORM_LABELS[platform],
        lastSuccessAt: readLastSuccess(),
        autoSyncNotice
      });
    };
    const ensureRequestId = () => {
      const existing = store.get(requestIdKey);
      if (typeof existing === "string" && existing.length >= 8 && existing.length <= 64)
        return existing;
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      let id = "";
      for (const byte of bytes) id += byte.toString(16).padStart(2, "0");
      store.set(requestIdKey, id);
      return id;
    };
    const clearRequestId = () => {
      store.remove(requestIdKey);
      continuation = null;
    };
    const readLastSuccess = () => {
      const raw = store.get(lastSuccessKey);
      return typeof raw === "number" && Number.isFinite(raw) ? raw : void 0;
    };
    const readThrottle = () => parseThrottleState(store.get(throttleKey));
    let autoSyncNotice = "";
    const autoSyncNow = (reason) => {
      if (disposed || !currentToken()) return;
      const now = Date.now();
      const decision = decideAutoSync({
        minutes: autoSyncMinutes,
        now,
        lastSuccessfulSyncAt: readLastSuccess(),
        running,
        throttle: readThrottle()
      });
      const notice = autoSyncPausedNotice(decision);
      if (notice !== autoSyncNotice) {
        autoSyncNotice = notice;
        render();
      }
      if (decision !== "ok") return;
      store.set(throttleKey, recordAutoSyncAttempt(readThrottle(), now));
      void startSync(reason);
    };
    const isSessionEndedError = (error) => error instanceof SyncRunError && error.code === "SYNC_SESSION_ENDED" || isSessionInvalidError(error);
    async function startSync(reason) {
      if (running || disposed) return;
      const token = currentToken();
      if (!token) {
        progress = {
          ...progress,
          phase: "idle",
          message: copy.auth.idle,
          nextStep: void 0,
          errorCode: void 0,
          retryAt: void 0
        };
        render();
        return;
      }
      running = true;
      pauseRequested = false;
      cancelled = false;
      try {
        if (reason) progress = { ...progress, message: reason, nextStep: void 0 };
        const origin = PLATFORM_ORIGIN[platform];
        const fetchPage = createBrowserOjFetcher(gm);
        let retriedSession = false;
        for (; ; ) {
          try {
            const account = await discoverOjAccount({
              platform,
              origin,
              fetchPage,
              currentPageHtml: document.documentElement.outerHTML,
              cookie: document.cookie
            });
            const source = createOjPageSource({ platform, account, origin, fetchPage });
            const result = await runSync({
              client,
              token,
              source,
              account,
              requestId: ensureRequestId(),
              session: continuation,
              onProgress: (next) => {
                progress = next;
                render();
              },
              shouldPause: () => pauseRequested,
              isCancelled: () => cancelled
            });
            if (result.status === "completed") {
              store.set(lastSuccessKey, Date.now());
              clearRequestId();
            } else {
              continuation = result.continuation;
              progress = result.progress;
            }
            break;
          } catch (error) {
            if (isSessionEndedError(error)) {
              clearRequestId();
              continuation = null;
              if (!retriedSession) {
                retriedSession = true;
                progress = {
                  ...progress,
                  phase: "starting",
                  message: copy.sync.restartingSession,
                  nextStep: void 0,
                  errorCode: void 0,
                  retryAt: void 0
                };
                render();
                continue;
              }
              progress = {
                ...progress,
                phase: "interrupted",
                message: copy.sync.interrupted,
                nextStep: void 0,
                errorCode: error instanceof PluginApiError ? error.code ?? PLUGIN_SYNC_SESSION_INVALID_CODE : "SYNC_SESSION_ENDED",
                retryAt: void 0
              };
              break;
            }
            throw error;
          }
        }
      } catch (error) {
        if (isAuthorizationInvalidError(error)) {
          tokens.clear(platform);
          clearRequestId();
        } else if (error instanceof PluginApiError && error.kind === "unauthorized") {
          clearRequestId();
        }
        const info = describeSyncError(error);
        const errorCode = error instanceof SyncRunError || error instanceof PluginApiError ? error.code ?? info.errorCode : info.errorCode;
        progress = {
          ...progress,
          phase: info.cooldown ? "cooldown" : "error",
          message: info.reason,
          nextStep: info.nextStep,
          errorCode,
          retryAt: info.retryAt,
          sessionId: void 0
        };
        continuation = null;
      } finally {
        running = false;
        render();
      }
    }
    const flow = createAuthorizationFlow({
      apiOrigin,
      client,
      tokens,
      clientVersion: USERSCRIPT_VERSION,
      locationOrigin: () => location.origin,
      openPopup: (url, target, features) => {
        globalThis.open?.(url, target, features);
      },
      onChange: (snapshot) => {
        progress = {
          ...progress,
          phase: snapshot.phase === "error" ? "error" : "idle",
          message: snapshot.message,
          errorCode: snapshot.phase === "error" ? snapshot.errorCode : void 0,
          nextStep: void 0,
          retryAt: void 0
        };
        render();
        if (snapshot.phase === "connected") {
          void startSync(copy.triggers.afterAuth);
        }
      }
    });
    const onMessage = (event) => {
      flow.acceptMessage(event);
    };
    globalThis.addEventListener?.("message", onMessage);
    const onAction = (action) => {
      switch (action) {
        case "connect":
          void flow.begin(platform);
          break;
        case "sync":
        case "resume":
        case "retry":
          void startSync();
          break;
        case "pause":
          pauseRequested = true;
          break;
        case "cancel":
          cancelled = true;
          break;
        case "forget":
          flow.forget(platform);
          clearRequestId();
          progress = { ...createInitialProgress(platform), message: copy.auth.forgot };
          render();
          break;
        case "close":
          panel?.toggle(false);
          break;
        default:
          break;
      }
    };
    const checkUpdate = async () => {
      try {
        const result = await checkUserscriptUpdate({
          currentVersion: USERSCRIPT_VERSION,
          metaUrl: apiOrigin + "/userscript/jufe-algo-sync.meta.js",
          downloadUrl: apiOrigin + "/userscript/jufe-algo-sync.user.js",
          fetchImpl,
          now: () => Date.now()
        });
        if (result.kind === "available") {
          const opened = globalThis.open?.(result.downloadUrl, "_blank", "noopener");
          return opened === null ? copy.update.availableBlocked(result.version) : copy.update.availableOpened(result.version);
        }
        return copy.update.latest(result.version);
      } catch {
        return copy.update.failure;
      }
    };
    const mount = input.mountPanel ?? mountSyncPanel;
    panel = mount({
      document,
      onAction: (action) => onAction(action),
      onAutoSyncChange: (minutes) => {
        autoSyncMinutes = minutes;
        store.set(STORAGE_KEYS.autoSyncMinutes, minutes);
      },
      autoSyncMinutes,
      version: USERSCRIPT_VERSION,
      onCheckUpdate: checkUpdate,
      position: {
        get: () => store.get(STORAGE_KEYS.panelPosition),
        set: (position) => store.set(STORAGE_KEYS.panelPosition, position)
      }
    });
    render();
    const scheduler = createAutoSyncScheduler({
      document,
      window: globalThis,
      setInterval: (handler, milliseconds) => globalThis.setInterval(handler, milliseconds),
      clearInterval: (handle) => globalThis.clearInterval(handle),
      trigger: (reason) => autoSyncNow(reason),
      tickMs: AUTO_SYNC_TICK_MS
    });
    scheduler.start();
    autoSyncNow(copy.triggers.pageOpen);
    return {
      platform,
      apiOrigin,
      flow,
      panel,
      startSync,
      pause() {
        pauseRequested = true;
      },
      cancel() {
        cancelled = true;
      },
      forget() {
        onAction("forget");
      },
      dispose() {
        disposed = true;
        scheduler.dispose();
        globalThis.removeEventListener?.("message", onMessage);
        panel?.destroy();
        panel = null;
      },
      progress: () => progress
    };
  }
  function createUserscriptClient(overrides = { baseUrl: DEFAULT_API_ORIGIN }) {
    const gm = resolveGmGlobals(globalThis);
    return createPluginClient({ ...overrides, fetchImpl: resolveFetchImpl(gm) });
  }
  void startUserscript();
})();
