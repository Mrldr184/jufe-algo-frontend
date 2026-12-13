<template>
  <section class="page">
    <NoPermission
      v-if="forbidden && !authLoading"
      :description="authError || '当前账号角色不能发起插件授权（教师无 OJ 段）。'"
    />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <PluginAuthorizePanel
        :create-handler="createAuthorization"
        :initial-platform="initialPlatform"
        @created="onCreated"
      />

      <section v-if="pluginContext" class="card" data-testid="plugin-status">
        <div class="card-b">
          <p v-if="claimed" class="status-ok" data-testid="plugin-active">
            已生效：插件已完成领取，可以关闭本页。
          </p>
          <template v-else-if="grant">
            <p class="blocked-t" data-testid="plugin-waiting">已发起授权，等待插件确认…</p>
            <p class="blocked-p">请回到浏览器插件面板完成确认；成功后本页会显示「已生效」。</p>
            <p v-if="grantWarning" class="warn" data-testid="grant-warning">{{ grantWarning }}</p>
            <AppButton
              v-if="!manualFallback"
              size="sm"
              data-testid="fallback-toggle"
              @click="manualFallback = true"
            >
              插件没反应？手动兜底
            </AppButton>
            <p v-else class="blocked-p" data-testid="fallback-open">
              已展开手动兜底：把下面的领取码粘贴到插件面板（仅兜底用）。
            </p>
          </template>
          <p v-else class="blocked-p" data-testid="plugin-idle">
            在插件面板点「连接 JUFE Algo」会打开本页；点上方「发起授权」后回到插件确认。
          </p>
        </div>
      </section>

      <p v-if="!pluginContext && !grant" class="fallback-hint" data-testid="manual-context">
        当前不是从插件弹窗打开：发起后需要手动复制领取码到插件面板。
      </p>

      <PluginGrantPanel
        v-if="showGrantFallback"
        :grant="grant"
        :warning="grantWarning"
        @dismiss="onDismissFallback"
      />

      <section v-if="showGrantFallback" class="card" data-testid="fallback-tips">
        <div class="card-b tips-block">
          <p class="tips">
            插件没反应时，才需要手动把上面的领取码粘贴到插件面板。还没装脚本？请先在
            <RouterLink to="/userscript" data-testid="authorize-install-link">安装页</RouterLink>
            装好脚本再授权。授权撤销后插件会立即停止同步。
          </p>
        </div>
      </section>

      <PluginAuthorizationList
        :rows="authorizationRows"
        :loading="authLoading"
        :error-text="authError"
        @reload="loadAuthorizations()"
        @revoke="revokeAuthorization"
      />
    </template>

    <ConfirmDialog
      :open="pendingRevoke !== null"
      :title="REVOKE_AUTH_CONFIRM.title"
      :message="REVOKE_AUTH_CONFIRM.message"
      :confirm-text="REVOKE_AUTH_CONFIRM.confirmText"
      danger
      :busy="revoking"
      @confirm="confirmRevoke"
      @cancel="pendingRevoke = null"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 插件授权页（W3e-02，P03 /plugin/authorize）。
 *
 * 由插件弹窗打开时（opener 存在）：发起授权后只显示「等待插件确认」，
 * 成功后显示「已生效」；领取码/授权链接收进「插件没反应？手动兜底」。
 * 只有非弹窗、拿不到 opener 或超时未领取，才默认展开手动兜底卡。
 *
 * 平台预选：脚本 window.open 本页时会带 ?platform=LUOGU|QOJ（packages/userscript/src/auth.ts
 * buildAuthorizeUrl）。本页把它交给授权面板预选，避免 QOJ 用户忘了切平台、插件按
 * platform_mismatch 丢弃回传消息。参数缺失/非法按 null 处理，界面回到原来的默认值。
 */
import { computed, onMounted, onUnmounted, ref } from "vue"
import { RouterLink, useRoute } from "vue-router"
import {
  PluginAuthorizationList,
  PluginAuthorizePanel,
  PluginGrantPanel,
  REVOKE_AUTH_CONFIRM,
  usePluginAuthorizations,
  type PluginPlatform,
} from "@/features/oj"
import AppButton from "@/shared/ui/AppButton.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "插件授权" }]

/**
 * 授权页 URL 里的平台参数（插件 window.open 时带入）。
 * 只认洛谷 / QOJ（大小写不敏感，query 数组取第一个）；其余一律 null —— 页面不因坏参数报错。
 */
const authorizePlatformFromQuery = (value: unknown): PluginPlatform | null => {
  const raw = Array.isArray(value) ? value[0] : value
  const text = typeof raw === "string" ? raw.trim().toUpperCase() : ""
  return text === "LUOGU" || text === "QOJ" ? text : null
}

const route = useRoute()
/** 预选平台：null 表示没有可用参数，交给授权面板用它自己的默认值 */
const initialPlatform = authorizePlatformFromQuery(route?.query?.platform)

const {
  items,
  loading: authLoading,
  errorText: authError,
  forbidden,
  grant,
  grantWarning,
  load: loadAuthorizations,
  create: createAuthorization,
  dismissGrant,
  revoke,
  isClaimed,
} = usePluginAuthorizations()

/** 是否由插件弹窗打开：opener 存在且可 postMessage（拿不到时按「非弹窗」走手动兜底）。 */
const opener = typeof window !== "undefined" ? window.opener : null
const pluginContext = Boolean(
  opener && typeof (opener as { postMessage?: unknown }).postMessage === "function",
)

/** 手动兜底卡是否展开：非弹窗默认展开，插件上下文默认收起、超时后自动展开。 */
const manualFallback = ref(!pluginContext)
const claimed = ref(false)

const showGrantFallback = computed(
  () =>
    Boolean(grant.value) && !claimed.value && (manualFallback.value || Boolean(grantWarning.value)),
)

const authorizationRows = computed(() => items.value as unknown as Record<string, unknown>[])

const pendingRevoke = ref<string | null>(null)
const revoking = ref(false)

let pollTimer: ReturnType<typeof setInterval> | null = null
let fallbackTimer: ReturnType<typeof setTimeout> | null = null

const stopTimers = (): void => {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (fallbackTimer !== null) {
    clearTimeout(fallbackTimer)
    fallbackTimer = null
  }
}

const markClaimed = (): void => {
  claimed.value = true
  manualFallback.value = false
  stopTimers()
}

/** 轮询列表，确认插件是否已经领取；领取后隐藏领取码。 */
const refreshClaim = async (): Promise<void> => {
  const id = grant.value?.id
  if (!id || claimed.value) return
  await loadAuthorizations(true)
  if (isClaimed(id)) markClaimed()
}

const onCreated = (): void => {
  stopTimers()
  const id = grant.value?.id
  if (!id) return
  if (isClaimed(id)) {
    markClaimed()
    return
  }
  pollTimer = setInterval(() => {
    void refreshClaim()
  }, 2000)
  // 插件迟迟没领取：自动展开手动兜底（仍可随时点按钮展开）。
  fallbackTimer = setTimeout(() => {
    if (!claimed.value) manualFallback.value = true
  }, 12_000)
}

const onDismissFallback = (): void => {
  stopTimers()
  claimed.value = false
  dismissGrant()
}

const revokeAuthorization = (auth: { id: string }): void => {
  pendingRevoke.value = auth.id
}

const confirmRevoke = async (): Promise<void> => {
  if (!pendingRevoke.value) return
  revoking.value = true
  const message = await revoke(pendingRevoke.value)
  revoking.value = false
  pendingRevoke.value = null
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已撤销该授权")
}

onMounted(() => {
  void loadAuthorizations()
})

onUnmounted(stopTimers)
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 820px;
  margin: 0 auto;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-b {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.blocked-t {
  margin: 0;
  font-size: 15px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.blocked-p {
  margin: 0;
  font-size: 13px;
  color: var(--ink-2);
  line-height: 1.6;
}
.status-ok {
  margin: 0;
  font-size: 14px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}
.warn {
  margin: 0;
  font-size: 12px;
  color: var(--warn);
}
.fallback-hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.tips-block {
  padding: 12px 16px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
