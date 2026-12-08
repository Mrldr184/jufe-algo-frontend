<template>
  <section class="page">
    <NoPermission
      v-if="forbidden && !authLoading"
      :description="authError || '当前账号角色不能发起插件授权（教师无 OJ 段）。'"
    />

    <template v-else>
      <header class="page-h">
        <div>
          <h2>插件授权</h2>
          <p class="sub">
            洛谷 / QOJ 的同步由浏览器插件完成；本页只负责发授权码，不会自动安装或检测插件。
          </p>
        </div>
      </header>

      <!-- 非弹窗上下文阻断（IA P03：脚本 window.open 打开此页） -->
      <section v-if="blocked" class="card" data-testid="context-blocked">
        <div class="card-b">
          <h3 class="blocked-t">请从浏览器插件打开本页</h3>
          <p class="blocked-p">
            授权流程需要由插件发起（脚本会 window.open 本页并在你确认后回传一次性
            code）。直接访问本页拿到的授权码无法被插件领取。
          </p>
          <p class="blocked-p">
            如果你确认是在插件弹窗里打开的，可以继续（部分浏览器会屏蔽 window.opener）。
          </p>
          <AppButton size="sm" data-testid="context-continue" @click="forceContinue = true">
            仍要继续
          </AppButton>
        </div>
      </section>

      <template v-else>
        <PluginAuthorizePanel :create-handler="createAuthorization" @created="onCreated" />
        <PluginGrantPanel :grant="grant" @dismiss="dismissGrant" />

        <PluginAuthorizationList
          :rows="authorizationRows"
          :loading="authLoading"
          :error-text="authError"
          @reload="loadAuthorizations"
          @revoke="revokeAuthorization"
        />

        <section class="card">
          <div class="card-b tips-block">
            <p class="tips">
              还没有安装插件？脚本地址
              <a href="/userscript/jufe-algo-sync.user.js">/userscript/jufe-algo-sync.user.js</a>
              （用 Tampermonkey 打开安装）。授权撤销后插件同步接口会立即拒绝（fail-closed）。
            </p>
          </div>
        </section>
      </template>
    </template>

    <ConfirmDialog
      :open="pendingRevoke !== null"
      title="撤销插件授权"
      :message="revokeMessage"
      confirm-text="确认撤销"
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
 * IA 要求「非弹窗上下文则阻断」：该页正常由插件脚本 window.open 打开，
 * 直接在地址栏访问拿到的 claim_code 插件领不到。这里给阻断说明 +
 * 显式「仍要继续」出口（部分浏览器/嵌入式环境拿不到 window.opener）。
 */
import { computed, ref, watch } from "vue"
import {
  PluginAuthorizationList,
  PluginAuthorizePanel,
  PluginGrantPanel,
  usePluginAuthorizations,
} from "@/features/oj"
import AppButton from "@/shared/ui/AppButton.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import { toast } from "@/shared/utils/toast"

const {
  items,
  loading: authLoading,
  errorText: authError,
  forbidden,
  grant,
  load: loadAuthorizations,
  create: createAuthorization,
  dismissGrant,
  revoke,
} = usePluginAuthorizations()

/** 是否由插件弹窗打开（拿不到 opener 时按「非弹窗」处理，再给显式出口） */
const isPopupContext = (): boolean => {
  if (typeof window === "undefined") return false
  return Boolean(window.opener)
}

const forceContinue = ref(false)
const blocked = computed(() => !forceContinue.value && !isPopupContext())

const authorizationRows = computed(() => items.value as unknown as Record<string, unknown>[])

const pendingRevoke = ref<string | null>(null)
const revoking = ref(false)

const revokeMessage = "撤销后该插件会立即无法同步（fail-closed），需要重新授权才能继续。"

const onCreated = (): void => {
  void loadAuthorizations()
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

// 被阻断时不请求私有接口（避免无意义的 401/403 噪音），确认继续后再加载。
// immediate 已在 setup 阶段按当前 blocked 值加载一次；不要在 onMounted 里再调一次
// （那会变成同一页面两次 GET /api/plugin-authorizations）。
watch(
  () => blocked.value,
  (isBlocked) => {
    if (!isBlocked) void loadAuthorizations()
  },
  { immediate: true },
)
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 820px;
  margin: 0 auto;
}
.page-h h2 {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.sub {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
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
.tips-block {
  padding: 12px 16px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
