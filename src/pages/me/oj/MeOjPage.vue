<template>
  <section class="page">
    <NoPermission
      v-if="forbidden && !loading"
      :description="errorText || '当前账号角色不能绑定 OJ（教师无 OJ 段）。'"
    />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" :disabled="loading" data-testid="oj-refresh" @click="load">
          刷新
        </AppButton>
      </PageHeader>

      <ErrorState
        v-if="errorText && !loading"
        title="绑定列表加载失败"
        :message="errorText"
        @retry="load"
      />

      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">我的绑定</div>
          <div class="card-s">已绑定 {{ boundCount }} / {{ PLATFORM_META.length }} 个平台</div>
        </div>
        <div class="card-b">
          <!-- 账号表与授权表都就绪后再渲染行内三态，避免纯插件用户在授权未返回前先看到「未绑定」 -->
          <LoadingState
            v-if="loading || authLoading"
            title="正在读取绑定"
            subtitle=""
            :height="120"
          />
          <OjAccountTable
            v-else
            :rows="rows"
            @bind="openBind"
            @rebind="openRebind"
            @unbind="askUnbind"
            @sync-state="showSyncState"
            @manage-auth="manageAuthorization"
          />
        </div>
      </div>

      <div id="plugin-authorizations" ref="authSection" data-testid="plugin-authorizations-section">
        <PluginAuthorizationList
          :rows="authorizationRows"
          :loading="authLoading"
          :error-text="authError"
          @reload="loadAuthorizations"
          @revoke="revokeAuthorization"
        />
      </div>

      <section class="card" data-testid="plugin-install-hint">
        <div class="card-b">
          <p>
            洛谷 / QOJ 的授权不用在这里发起：打开洛谷 / QOJ 页面，点右侧「JUFE
            同步」小胶囊，再点「连接 JUFE Algo」按引导授权一次即可；授权成功后平台会自动记为已绑定。
          </p>
          <p>
            <RouterLink class="link" to="/userscript" data-testid="plugin-install-link"
              >还没装插件？看安装说明</RouterLink
            >
          </p>
        </div>
      </section>
    </template>

    <OjBindDialog
      :open="bindOpen"
      :meta="bindMeta"
      :account="bindAccount"
      :submit-handler="submitBind"
      @close="bindOpen = false"
      @done="onBindDone"
    />

    <ConfirmDialog
      :open="unbindOpen"
      title="解绑 OJ 账号"
      :message="unbindMessage"
      confirm-text="确认解绑"
      danger
      :busy="unbinding"
      @confirm="confirmUnbind"
      @cancel="cancelUnbind"
    />

    <SyncStatePanel
      :open="syncOpen"
      :meta="syncMeta"
      :state="syncState.state.value"
      :loading="syncState.loading.value"
      :error-text="syncState.errorText.value"
      @close="closeSync"
      @refresh="syncState.refresh"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * OJ 绑定与同步进度（W3e-01/02，P08 /me/oj）。
 *
 * - 绑定/换绑/解绑都二次确认（解绑会清该平台历史数据，必须显式确认）。
 * - 同步进度来自 OJI sync-state 轮询；面板只展示状态、上次成功与失败原因。
 * - 插件授权：在插件内完成（洛谷 / QOJ 页面右侧面板），本页只展示授权列表与撤销，
 *   不再提供「发起授权」入口 —— 从这里发起会把人带到领取码兜底路径。
 */
import { computed, onMounted, ref } from "vue"
import { RouterLink } from "vue-router"
import {
  OjAccountTable,
  OjBindDialog,
  PLATFORM_META,
  PluginAuthorizationList,
  SyncStatePanel,
  useOjAccounts,
  usePluginAuthorizations,
  useSyncState,
  type OJAccount,
  type PlatformMeta,
} from "@/features/oj"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "OJ 绑定与同步" }]

const {
  items: authorizations,
  loading: authLoading,
  errorText: authError,
  load: loadAuthorizations,
  revoke,
} = usePluginAuthorizations()
// 「已绑定 N / 6」是联合结论：服务端绑定 ∪ 生效中的插件授权（08 §2.6-5）。
const { rows, boundCount, loading, errorText, forbidden, load, bind, rebind, unbind } =
  useOjAccounts(authorizations)
const syncState = useSyncState()

/** 「管理授权」从绑定行跳到这里：滚动到下方插件授权卡 */
const authSection = ref<HTMLElement | null>(null)
const manageAuthorization = (): void => {
  authSection.value?.scrollIntoView({ behavior: "smooth", block: "start" })
}

const bindOpen = ref(false)
const bindMeta = ref<PlatformMeta | null>(null)
const bindAccount = ref<OJAccount | null>(null)
const syncOpen = ref(false)
const syncMeta = ref<PlatformMeta | null>(null)
const unbindOpen = ref(false)
const pendingUnbind = ref<OJAccount | null>(null)
const unbinding = ref(false)

const unbindMessage = computed(() =>
  pendingUnbind.value
    ? "解绑会同时删除该平台在站内的历史数据（提交、AC、平台统计等），且无法恢复。确定解绑 " +
      pendingUnbind.value.username +
      " 吗？"
    : "",
)

const authorizationRows = computed(
  () => authorizations.value as unknown as Record<string, unknown>[],
)

const openBind = (meta: PlatformMeta): void => {
  bindMeta.value = meta
  bindAccount.value = null
  bindOpen.value = true
}

const openRebind = (meta: PlatformMeta, account: OJAccount): void => {
  bindMeta.value = meta
  bindAccount.value = account
  bindOpen.value = true
}

/** 弹窗与页面共用同一份状态：这里注入真正的请求 */
const submitBind = async (username: string): Promise<string> => {
  if (!bindMeta.value) return "平台选择异常"
  if (bindAccount.value) return rebind(bindAccount.value.id, username)
  return bind(bindMeta.value.platform, username)
}

const onBindDone = (): void => {
  bindOpen.value = false
  toast.success("已保存绑定")
}

const askUnbind = (account: OJAccount): void => {
  pendingUnbind.value = account
  unbindOpen.value = true
}

const cancelUnbind = (): void => {
  unbindOpen.value = false
  pendingUnbind.value = null
}

const confirmUnbind = async (): Promise<void> => {
  if (!pendingUnbind.value) return
  unbinding.value = true
  const message = await unbind(pendingUnbind.value.id)
  unbinding.value = false
  unbindOpen.value = false
  pendingUnbind.value = null
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已解绑")
}

const showSyncState = async (account: OJAccount): Promise<void> => {
  syncMeta.value = PLATFORM_META.find((item) => item.platform === account.platform) ?? null
  syncOpen.value = true
  await syncState.start(account.id)
}

const closeSync = (): void => {
  syncState.stop()
  syncOpen.value = false
}

const revokeAuthorization = async (auth: { id: string }): Promise<void> => {
  const message = await revoke(auth.id)
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已撤销该授权")
}

onMounted(async () => {
  await Promise.all([load(), loadAuthorizations()])
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 960px;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 4px 16px;
}
</style>
