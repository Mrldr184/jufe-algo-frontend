// =============================================================================
// packages/userscript/src/copy.ts — 主流程用户可见文案集中来源
//
// 职责：集中面板、授权、同步状态、错误原因与下一步、自动同步说明的中文文案；
//       只提供纯字符串与纯函数模板，供 ui/auth/sync/index/autosync/update/protocol 使用。
// 不负责：状态机判定、DOM 结构、网络请求、存储（调用方只选择文案，不改这里的语义）；
//         也不替代抓取/协议层返回的底层细节错误消息（页面解析与 HTTP 校验细节仍由
//         protocol.ts / ojpages 提供，界面归类后的原因与下一步以本表为准）。
// 依赖：无运行时依赖（保持零依赖，避免与 protocol/auth/sync 形成循环引用）。
// 约束：只写「发生了什么 + 下一步」且按钮名与当前状态的主按钮一致；不写实现细节；
//       不出现凭据/验证码/内部码；不写「90 天」「凭据有效至」等已取消的设备凭据有效期。
// =============================================================================

export const PLATFORM_LABELS = {
  LUOGU: "洛谷",
  QOJ: "QOJ",
  ATCODER: "AtCoder",
} as const

/** 一条错误说明：原因 + 下一步；message 是两者拼接后的可直接展示文本。 */
export interface ErrorCopy {
  reason: string
  nextStep: string
}

export function joinErrorCopy(info: ErrorCopy): string {
  return info.reason + " " + info.nextStep
}

export const copy = {
  panel: {
    title: "JUFE Algo 同步插件",
    capsuleLabel: "JUFE 同步",
    version: (version: string) => "脚本版本 v" + version,
    progressAria: "同步进度",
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
    close: "收起",
  },
  guide: {
    ariaLabel: "连接步骤",
    stepLogin: (platformLabel?: string) =>
      "在当前页面登录" + (platformLabel ? platformLabel : "平台"),
    stepConnect: "点下方「连接 JUFE Algo」，在弹出页点「发起授权」",
    stepBack: "回到本页会立即开始同步",
    trust: "只读取提交记录（题号/结果/语言/时间），不上传代码、不读取密码。",
  },
  status: {
    connectedIdle:
      "已连接。点「立即同步」开始同步；开启自动同步后，打开页面会按所选间隔检查（最短 30 分钟一次，每天最多 24 次）。",
    keepOpen: "同步时请保持本页打开。",
  },
  meta: {
    platform: (label: string) => "平台：" + label,
    page: (nextPage: number, totalPages: number) =>
      totalPages > 0 ? "第 " + nextPage + "/" + totalPages + " 页" : "第 " + nextPage + " 页",
    uploaded: (pages: number, records: number) => "已上传 " + pages + " 页 / " + records + " 条",
    restarts: (count: number) => "重扫 " + count + " 次",
    lastSync: (relative: string) => "上次同步 " + relative,
    cooldownSeconds: (seconds: number) => "约 " + seconds + " 秒后可重试",
    cooldownMinutes: (minutes: number) => "约 " + minutes + " 分钟后可重试",
    justNow: "刚刚",
    minutesAgo: (minutes: number) => minutes + " 分钟前",
    hoursAgo: (hours: number) => hours + " 小时前",
    daysAgo: (days: number) => days + " 天前",
  },
  settings: {
    label: "自动同步",
    ariaLabel: "自动同步间隔",
    noteOff: "已关闭自动同步：只在你手动点面板里的同步按钮时上传。",
    noteOn: (intervalLabel: string, dailyLimit: number) =>
      "页面开着时按所选间隔（当前 " +
      intervalLabel +
      "，最短 30 分钟一次）检查，关闭页面前会补一次，每天最多自动同步 " +
      dailyLimit +
      " 次；页面没开时不会同步。",
    dailyLimit: (limit: number) =>
      "今天已自动同步 " +
      limit +
      " 次，达到每日上限：自动同步暂停到明天；现在想同步请手动点面板里的同步按钮。",
    forgetNote: "只清除本机保存的连接；要彻底撤销授权，请到网页「管理授权」页撤销该设备。",
  },
  update: {
    availableOpened: (version: string) => "发现新版本 v" + version + "，已打开安装页",
    availableBlocked: (version: string) => "发现新版本 v" + version + "，请允许弹窗后再检查",
    latest: (version: string) => "当前已是最新版本 v" + version,
    failure: "检查更新失败，请稍后重试",
    checking: "正在检查最新版本…",
  },
  triggers: {
    pageOpen: "页面打开，检查是否需要自动同步…",
    periodic: "定时检查是否需要自动同步…",
    hidden: "页面切到后台，补一次同步…",
    visible: "页面回到前台，检查是否需要同步…",
    pageHide: "页面即将关闭，补一次同步…",
    afterAuth: "授权成功，正在开始同步…",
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
      claimMissing:
        "没收到授权页的领取信息：请回到授权页重新点「发起授权」，或关闭弹窗后重新连接。",
      invalidClaimCode: "授权信息格式不对：请回到授权页重新点「发起授权」。",
      noPendingForClaim: "没有进行中的授权：请先点「连接 JUFE Algo」完成连接。",
      riskVersion: "授权规则已更新，请重新点「连接 JUFE Algo」并重新确认授权。",
      codeInvalid: "授权码无效或已使用，请重新点「连接 JUFE Algo」。",
      claimUsed: "领取码已被使用，请重新点「连接 JUFE Algo」。",
    },
  },
  sync: {
    initial: "尚未开始同步。",
    counting: "正在统计提交记录…",
    creating: "正在创建同步会话…",
    replayed: (page: number) => "已恢复上次同步，从第 " + page + " 页继续。",
    starting: "开始同步…",
    resuming: (page: number) => "继续上次同步，从第 " + page + " 页接着上传。",
    waiting: (seconds: number, page: number) =>
      "限速等待 " + seconds + " 秒后继续（第 " + page + " 页）…",
    reading: (page: number) => "正在读取第 " + page + " 页…",
    uploaded: (pages: number, nextPage: number) =>
      "已上传 " + pages + " 页，继续第 " + nextPage + " 页…",
    restarting: (restarts: number, max: number) =>
      "远端记录发生变化，从第 1 页重扫（第 " + restarts + "/" + max + " 次）。",
    completed: (pages: number, records: number) =>
      "同步完成：已上传 " + records + " 条记录（" + pages + " 页）。",
    paused: (page: number) => "已暂停：点「继续同步」从第 " + page + " 页接着上传。",
    cancelled: "已取消同步：下次点「继续同步」会从服务端断点继续。",
    interrupted:
      "上次同步未完成（离开页面或超过 30 分钟），不影响授权；开启自动同步时，下次打开页面会按间隔检查并继续，也可点「继续同步」。",
    restartingSession: "上次同步会话已结束，正在重新开始同步…",
  },
  errors: {
    loginRequired: {
      reason: "当前 OJ 页面未登录或登录已失效。",
      nextStep: "请在当前页面登录后点「重试」。",
    },
    challenge: {
      reason: "平台要求完成人机验证。",
      nextStep: "请先在平台页面手动完成验证，再点「重试」；插件不会自动重试。",
    },
    accountMismatch: {
      reason: "当前登录的 OJ 账号与授权账号不一致。",
      nextStep:
        "请换回已授权的账号后点「重试」；或先点「清除本机连接」，到网页撤销该平台授权后再点「连接 JUFE Algo」重新连接。",
    },
    accountConflict: {
      reason: "该授权已记录另一个 OJ 账号。",
      nextStep:
        "请先点「清除本机连接」，到网页撤销或解除该平台授权后再点「连接 JUFE Algo」，用当前账号重新连接。",
    },
    layoutChanged: {
      reason: "OJ 页面结构发生变化，插件无法解析。",
      nextStep: "请点「检查更新」升级脚本；仍失败请稍后再试。",
    },
    sourceInvalid: {
      reason: "OJ 页面解析结果异常。",
      nextStep: "请点「重试」；仍失败请点「检查更新」升级脚本。",
    },
    network: {
      reason: "无法连接 JUFE Algo 服务器（网络异常或被浏览器拦截）。",
      nextStep: "请检查网络后点「重试」。",
    },
    timeout: {
      reason: "请求超时，服务器没有及时响应。",
      nextStep: "请检查网络后点「重试」。",
    },
    upgradeRequired: {
      reason: "当前脚本版本过旧，服务端已不再支持。",
      nextStep: "请点「检查更新」升级脚本后再试。",
    },
    authorizationInvalid: {
      reason: "本机连接已失效（授权被撤销或设备已解绑）。",
      nextStep: "请点「连接 JUFE Algo」重新连接。",
    },
    sessionInvalid: {
      reason: "同步会话已结束。",
      nextStep: "请点「继续同步」重新开始；开启自动同步时，下次打开页面也会按间隔检查并继续。",
    },
    restartExceeded: {
      reason: "页面内容变化过于频繁，同步重启次数已达上限。",
      nextStep: "请稍后再点「重试」；已同步的数据不会丢失。",
    },
    limitExceeded: {
      reason: "同步数据量超过单次上限。",
      nextStep: "请稍后再试或联系管理员。",
    },
    pageOrder: {
      reason: "同步页顺序异常，已停止本次同步。",
      nextStep: "请点「重试」重新开始同步。",
    },
    digestMismatch: {
      reason: "同步数据校验不一致，已停止本次同步。",
      nextStep: "请点「重试」；仍失败请点「检查更新」升级脚本。",
    },
    riskVersion: {
      reason: "授权规则已更新。",
      nextStep: "请先点「清除本机连接」，到网页重新确认授权后再点「连接 JUFE Algo」重新连接。",
    },
    rateLimited: {
      reason: "操作过于频繁，服务器要求稍后再试。",
      nextStep: "请等待冷却倒计时结束，期间主按钮为「稍后重试」且不可点；结束后再点「重试」。",
    },
    busy: {
      reason: "已有同步正在进行。",
      nextStep: "请稍等片刻再点「重试」。",
    },
    server: {
      reason: "服务器暂时不可用。",
      nextStep: "请稍后点「重试」。",
    },
    requestRejected: {
      reason: "请求未通过服务端校验。",
      nextStep: "请点「重试」；仍失败请点「检查更新」升级脚本。",
    },
    protocol: {
      reason: "服务端响应格式不符合预期。",
      nextStep: "请点「检查更新」升级脚本；仍失败请稍后再试。",
    },
    invalidInput: {
      reason: "请求参数不符合插件要求。",
      nextStep: "请点「检查更新」升级脚本；仍失败请稍后再试。",
    },
    notFound: {
      reason: "同步会话不存在或已过期。",
      nextStep: "请点「重试」重新开始同步。",
    },
    noSession: {
      reason: "没有可继续的同步会话。",
      nextStep: "请点「重试」重新开始同步。",
    },
    pageUnavailable: {
      reason: "OJ 页面暂时不可用。",
      nextStep: "请稍后点「重试」。",
    },
    cancelled: {
      reason: "同步已取消。",
      nextStep: "点「继续同步」可从断点继续。",
    },
    unknown: {
      reason: "发生未知错误。",
      nextStep: "请稍后点「重试」；仍失败请点「检查更新」升级脚本。",
    },
  },
  protocol: {
    contexts: {
      init: "初始化插件客户端",
      digest: "计算分页摘要",
      claim: "领取授权码",
      token: "换取设备令牌",
      start: "创建同步会话",
      page: "上报同步分页",
      status: "查询同步会话",
    },
    detail: {
      baseUrlEmpty: "API 基址为空（应形如 https://example.org）。",
      baseUrlScheme: "API 基址必须以 http:// 或 https:// 开头。",
      protocolVersion: "协议版本必须是 ≥1 的整数。",
      timeout: "请求超时必须是正整数毫秒。",
      platform: "平台只能是 LUOGU、QOJ 或 ATCODER。",
      digest: "分页摘要必须是 64 位小写十六进制 SHA-256。",
      length: (label: string, min: number, max: number) =>
        label + "长度应为 " + min + "~" + max + " 个字符。",
      perPageInteger: "per_page 必须是 ≥1 的整数。",
      perPageMax: (platform: string, max: number, current: number) =>
        "平台 " + platform + " 每页最多 " + max + " 条（当前 " + current + "）。",
      remoteCount: (max: number) => "remote_count 必须是 0.." + max + " 的整数。",
      accountString: "account 必须是字符串。",
      accountTooLong: "account 不能超过 64 个字符。",
      pageInteger: "页码必须是 ≥1 的整数（1-based）。",
      recordsMax: (max: number) => "单页 records 不能超过 " + max + " 条。",
      hasNext: "has_next 必须是布尔值。",
      checkpointTooLong: "checkpoint 不能超过 128 个字符。",
      submittedAt: (index: number) =>
        "第 " + index + " 条记录的 submitted_at 不是合法时间（应为 ISO-8601）。",
      noWebCrypto: "当前环境不支持 WebCrypto（crypto.subtle），无法计算 SHA-256；请升级浏览器。",
      noFetch: "当前环境没有可用的 fetch（GM 适配层负责注入 fetchImpl）。",
    },
    invalid: (context: string, detail: string) => context + "失败：" + detail,
    response: {
      missingField: (context: string, field: string) =>
        context + "失败：服务端响应缺少字段 " + field + "。",
      notNumber: (context: string, field: string) =>
        context + "失败：服务端响应字段 " + field + " 不是数字。",
      notBoolean: (context: string, field: string) =>
        context + "失败：服务端响应字段 " + field + " 不是布尔值。",
      notObject: (context: string) => context + "失败：服务端响应不是 JSON 对象。",
      notJson: (context: string) => context + "失败：服务端响应不是合法 JSON。",
    },
    transport: {
      timeout: (context: string, seconds: number) =>
        context + "失败：请求超时（" + seconds + " 秒），请检查网络后重试。",
      network: (context: string) =>
        context + "失败：无法连接 JUFE Algo 服务器（网络异常或被浏览器拦截）。",
    },
    fallbackStatus(status: number): string {
      switch (status) {
        case 400:
          return "请求参数不符合服务端要求。"
        case 401:
          return "插件连接已失效或授权已撤销，请重新连接。"
        case 403:
          return "没有权限执行该操作。"
        case 404:
          return "同步会话不存在或已过期，请重新发起同步。"
        case 409:
          return "当前状态不允许该操作，请稍后再试或重新发起同步。"
        case 413:
          return "上报内容过大。"
        case 415:
          return "请求格式不被支持。"
        case 422:
          return "请求内容未通过服务端校验，请重试或检查授权。"
        case 426:
          return "插件协议版本过旧，请升级插件到最新版本后重试。"
        case 429:
          return "请求过于频繁，请稍后再试。"
        case 500:
          return "服务器内部错误，请稍后再试。"
        case 502:
        case 503:
        case 504:
          return "服务器暂时不可用，请稍后再试。"
        default:
          return "服务端返回了未预期的状态码（HTTP " + status + "）。"
      }
    },
    restartExceeded: (prefix: string, maxRestarts: number) =>
      prefix + "：同步重启次数已达上限（最多 " + maxRestarts + " 次），请稍后再试。",
    rateLimited: (prefix: string, base: string, retryAfterSeconds?: number) =>
      retryAfterSeconds === undefined
        ? prefix + "：" + base
        : prefix + "：" + base + "（请在 " + retryAfterSeconds + " 秒后重试）",
    failed: (prefix: string, message: string) => prefix + "：" + message,
  },
} as const
