<template>
  <div class="authorize-page">
    <div class="authorize-card">
      <header class="card-head">
        <div class="brand">JUXFE Algo</div>
        <h1 class="card-title">浏览器同步授权</h1>
        <p class="card-sub" v-if="params">{{ platformLabel }} · 账号 {{ params.ojUid }}</p>
        <p class="card-sub" v-else>洛谷 / QOJ 提交记录同步</p>
      </header>

      <div class="card-body">
        <!-- 1) query 不合法：不静默，说明原因并回传 denied -->
        <div v-if="parseFailure" class="notice is-error">
          <p class="notice-title">无法开始授权</p>
          <p class="notice-text">{{ parseFailure.message }}</p>
          <p v-if="!hasOpener" class="notice-text">
            当前页面不是从插件面板打开的弹窗，授权结果无法回传给插件；请回到洛谷 / QOJ
            页面，点插件悬浮窗的「连接」重新打开。
          </p>
          <p v-if="closeHint" class="notice-text">{{ closeHint }}</p>
          <div class="card-actions">
            <AppButton @click="closeWindow">关闭窗口</AppButton>
          </div>
        </div>

        <!-- 2) 合法 query 但不是脚本弹窗：必须提示，不能静默 -->
        <div v-else-if="params && !hasOpener" class="notice is-warn">
          <p class="notice-title">请从插件面板打开本页</p>
          <p class="notice-text">
            本页必须由浏览器插件的「连接」按钮以弹窗方式打开。直接访问时授权结果无法回传，因此不能继续。
          </p>
          <p class="notice-text">请打开洛谷 / QOJ 页面，点插件悬浮窗的「连接」重试。</p>
          <p v-if="closeHint" class="notice-text">{{ closeHint }}</p>
          <div class="card-actions">
            <AppButton @click="closeWindow">关闭窗口</AppButton>
          </div>
        </div>

        <!-- 3) 正常授权流程 -->
        <template v-else-if="params">
          <section class="scope-box">
            <div class="scope-row">
              <span class="scope-label">平台</span>
              <span class="scope-value">{{ platformLabel }}</span>
            </div>
            <div class="scope-row">
              <span class="scope-label">OJ 账号</span>
              <span class="scope-value">{{ params.ojUid }}</span>
            </div>
            <div class="scope-row">
              <span class="scope-label">客户端</span>
              <span class="scope-value">浏览器插件 {{ params.clientVersion }}</span>
            </div>
            <div class="scope-row">
              <span class="scope-label">同步范围</span>
              <span class="scope-value">本人提交记录（{{ params.scope }}）</span>
            </div>
          </section>

          <section class="risk-box">
            <p class="risk-title">授权前请确认</p>
            <ul class="risk-list">
              <li v-for="item in PLUGIN_RISK_POINTS" :key="item">{{ item }}</li>
            </ul>
          </section>

          <p v-if="submitError" class="notice is-error notice-inline">{{ submitError }}</p>
          <p v-if="phase === 'success'" class="notice is-success notice-inline">
            授权成功，正在通知插件…
          </p>
          <p v-if="closeHint" class="notice-text">{{ closeHint }}</p>

          <div class="card-actions">
            <AppButton
              variant="primary"
              :disabled="phase === 'submitting' || phase === 'success'"
              @click="handleConfirm"
            >
              {{ phase === "submitting" ? "授权中…" : "确认连接" }}
            </AppButton>
            <AppButton
              :disabled="phase === 'submitting' || phase === 'success'"
              @click="handleCancel"
            >
              取消
            </AppButton>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 浏览器插件授权页（docs/implementation_plan.md v5 §6.4.1 契约，写死不要改）。
 *
 * 必须由用户脚本 window.open 打开：本页确认后把一次性授权码通过
 * window.opener.postMessage 回传给脚本（targetOrigin 精确到本站 origin），随后关闭窗口。
 * 被弹窗拦截 / 非脚本打开时不能静默——显式提示用户从插件面板重试。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import AppButton from "@/components/ui/AppButton.vue"
import API from "@/utils/api"
import {
  buildPluginAuthorizeCodeRequest,
  buildPluginAuthorizedMessage,
  buildPluginDeniedMessage,
  parsePluginAuthorizeQuery,
  PLUGIN_ERROR_CODES,
  PLUGIN_PLATFORM_LABELS,
  PLUGIN_RISK_POINTS,
  postPluginMessage,
  resolvePluginOpenerOrigins,
  type PluginAuthorizeParams,
  type PluginAuthorizeParseFailure,
  type PluginBridgeMessage,
} from "@/utils/pluginSync"

const route = useRoute()

const params = ref<PluginAuthorizeParams | null>(null)
const parseFailure = ref<PluginAuthorizeParseFailure | null>(null)
const phase = ref<"ready" | "submitting" | "success">("ready")
const submitError = ref("")
const hasOpener = ref(false)
const closeHint = ref("")

const platformLabel = computed(() =>
  params.value ? PLUGIN_PLATFORM_LABELS[params.value.platform] : "",
)

/**
 * 回传消息的 targetOrigin（F6 修 P0）：
 * postMessage 的 targetOrigin 必须是**接收方（opener = 洛谷/QOJ 页面里的脚本）**的 origin，
 * 不能是本站 origin —— 传错会被浏览器静默丢弃，授权码永远回不到脚本。
 * 优先级：query.origin（脚本传入的运行页 origin）→ document.referrer → 平台候选列表，全部过白名单。
 */
const openerResolution = computed(() =>
  resolvePluginOpenerOrigins({
    openerOrigin: params.value?.openerOrigin,
    referrer: typeof document === "undefined" ? "" : document.referrer,
    platform: params.value?.platform ?? null,
  }),
)

/**
 * 把消息发给打开本页的脚本。
 * source=query/referrer 时只发 1 个精确 origin；回退到候选列表时逐个发（不匹配的会被浏览器丢弃）。
 */
const postToOpener = (message: PluginBridgeMessage): boolean => {
  if (typeof window === "undefined" || !window.opener) return false
  const origins = openerResolution.value.candidates
  if (origins.length === 0) return false
  let sent = false
  for (const origin of origins) {
    if (postPluginMessage(window.opener as unknown as Window, message, origin)) sent = true
  }
  return sent
}

/** 关闭弹窗；浏览器忽略 window.close() 时给出兜底提示，避免用户以为卡住 */
const closeWindow = () => {
  try {
    window.close()
  } catch {
    // 浏览器可能拒绝关闭非脚本打开的窗口，下面统一给提示
  }
  window.setTimeout(() => {
    if (!window.closed) {
      closeHint.value = "如果窗口没有自动关闭，请手动关闭本页。"
    }
  }, 300)
}

const handleConfirm = async () => {
  const current = params.value
  if (!current || phase.value !== "ready" || !hasOpener.value) return
  phase.value = "submitting"
  submitError.value = ""

  const response = await API.user.plugin.authorizeCode(buildPluginAuthorizeCodeRequest(current))
  if (!response.success) {
    phase.value = "ready"
    submitError.value = response.message || "授权失败，请稍后重试。"
    return
  }

  const result = response.data
  if (!result.code) {
    phase.value = "ready"
    submitError.value = "服务端没有返回授权码，请回到插件面板重试。"
    return
  }
  // 契约要求 state 回传校验：服务端返回的 state 必须与本次请求一致。
  if (result.state && result.state !== current.state) {
    phase.value = "ready"
    submitError.value = "授权状态校验失败（state 不一致），请回到插件面板重新发起。"
    postToOpener(buildPluginDeniedMessage(current.state, PLUGIN_ERROR_CODES.stateMismatch))
    return
  }

  if (!postToOpener(buildPluginAuthorizedMessage(current.state, result.code))) {
    phase.value = "ready"
    submitError.value =
      "授权码已生成，但无法回传给插件（弹窗不是插件打开或已被关闭），请重新从插件面板发起。"
    return
  }

  phase.value = "success"
  window.setTimeout(closeWindow, 600)
}

const handleCancel = () => {
  if (phase.value === "submitting" || phase.value === "success") return
  const current = params.value
  if (current && hasOpener.value) {
    postToOpener(buildPluginDeniedMessage(current.state, PLUGIN_ERROR_CODES.cancelled))
  }
  closeWindow()
}

onMounted(() => {
  // 跨域 opener 只允许访问少数属性（closed 可读），这里只判断存在性。
  hasOpener.value = Boolean(window.opener) && !window.opener.closed

  const parsed = parsePluginAuthorizeQuery(route.query)
  if (!parsed.ok) {
    parseFailure.value = parsed
    // query 不合法也要回传 denied，让脚本立即结束等待而不是一直转圈。
    if (hasOpener.value) {
      postToOpener(buildPluginDeniedMessage(parsed.state, parsed.code))
    }
    return
  }
  params.value = parsed.params
})
</script>

<style scoped>
.authorize-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  box-sizing: border-box;
  background-color: var(--background-color-1);
  color: var(--text-default-color);
}

.authorize-card {
  width: min(100%, 520px);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  background-color: var(--background-color-1);
  overflow: hidden;
}

.card-head {
  padding: 20px 20px 16px;
  border-bottom: 1px solid var(--divider-color);

  .brand {
    font-size: var(--text-xs);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-light-color);
  }

  .card-title {
    margin: 6px 0 4px;
    font-size: var(--text-xl);
    font-weight: 700;
  }

  .card-sub {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-light-color);
    overflow-wrap: anywhere;
  }
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px 20px;
}

.scope-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--divider-color);
  border-radius: 6px;
  background-color: var(--background-color-2);
}

.scope-row {
  display: flex;
  gap: 12px;
  font-size: var(--text-sm);
  line-height: 1.5;

  .scope-label {
    flex: 0 0 64px;
    color: var(--text-light-color);
  }

  .scope-value {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}

.risk-box {
  .risk-title {
    margin: 0 0 6px;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .risk-list {
    margin: 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: var(--text-sm);
    line-height: 1.6;
    color: var(--text-light-color);
    overflow-wrap: anywhere;
  }
}

.notice {
  padding: 12px 14px;
  border: 1px solid var(--divider-color);
  border-radius: 6px;
  background-color: var(--background-color-2);

  &.is-error {
    border-color: var(--ds-control-danger);
  }

  &.is-warn {
    border-color: var(--input-active-color);
  }

  &.is-success {
    border-color: var(--ds-control-primary);
  }

  .notice-title {
    margin: 0 0 6px;
    font-size: var(--text-base);
    font-weight: 600;
  }

  .notice-text {
    margin: 0 0 6px;
    font-size: var(--text-sm);
    line-height: 1.6;
    color: var(--text-light-color);
    overflow-wrap: anywhere;
  }

  .notice-text:last-child {
    margin-bottom: 0;
  }
}

.notice-inline {
  margin: 0;
}

.card-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 480px) {
  .authorize-page {
    padding: 16px 10px;
    align-items: flex-start;
  }

  .card-head {
    padding: 16px 14px 12px;
  }

  .card-body {
    padding: 14px;
  }

  .scope-row {
    flex-direction: column;
    gap: 2px;

    .scope-label {
      flex: none;
    }
  }

  .card-actions {
    flex-direction: column-reverse;

    :deep(.app-button) {
      width: 100%;
    }
  }
}
</style>
