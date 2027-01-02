<template>
  <section class="page">
    <NoPermission
      v-if="forbidden && !loading"
      :description="errorText || '当前账号角色不能绑定 OJ（教师无 OJ 段）。'"
    />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton
          size="sm"
          :disabled="loading || refreshing"
          data-testid="oj-refresh"
          @click="refresh()"
        >
          刷新
        </AppButton>
      </PageHeader>

      <ErrorState
        v-if="errorText"
        title="绑定列表加载失败"
        :message="errorText"
        @retry="refresh()"
      />

      <section v-if="overview || !errorText" class="card">
        <div class="card-h">
          <div class="card-t">我的绑定</div>
          <div
            class="card-s"
            data-testid="oj-binding-summary"
            :data-bound="boundCount"
            :data-total="totalCount"
          >
            已绑定 {{ boundCount }} / {{ totalCount }} 个平台
          </div>
        </div>
        <div class="card-b">
          <p class="plugin-tip" data-testid="oj-plugin-tip">
            {{ PLUGIN_PLATFORM_LIST_TEXT }} 由浏览器插件同步：装好插件后，在对应 OJ
            页面登录并点右侧「JUFE 同步」。不打开页面时不会同步。
            <RouterLink class="link" to="/userscript" data-testid="oj-plugin-tip-install">
              查看安装说明
            </RouterLink>
          </p>
          <LoadingState v-if="!overview" title="正在读取绑定" subtitle="" :height="120" />
          <EmptyState
            v-else-if="rows.length === 0"
            title="暂无可显示的 OJ 平台"
            description="请稍后刷新重试。"
          />
          <div v-else class="oj-list" :aria-busy="refreshing ? 'true' : 'false'">
            <p v-if="noticeText" class="notice meta-text" data-testid="oj-poll-notice">
              {{ noticeText }}
            </p>
            <OjSyncPlatformRow
              v-for="row in rows"
              :key="row.platform"
              :row="row"
              @action="onAction(row, $event)"
            />
          </div>
        </div>
      </section>
    </template>

    <OjBindDialog
      :open="bindTarget !== null"
      :platform="bindTarget?.platform ?? null"
      :account="bindTarget?.account ?? null"
      :submit-handler="submitBind"
      @close="bindTarget = null"
      @done="onBindDone"
    />

    <ConfirmDialog
      :open="unbindRow !== null"
      title="解除 OJ 绑定"
      :message="unbindRow?.unbindMessage ?? ''"
      confirm-text="确认解绑"
      danger
      :busy="unbinding"
      @confirm="confirmUnbind"
      @cancel="cancelUnbind"
    />

    <OjSyncDetailDialog
      :open="detailRow !== null"
      :row="detailRow"
      :refreshing="refreshing"
      @close="detailPlatform = null"
      @refresh="refresh(true)"
    />

    <OjAuthorizationDialog
      :open="authRow !== null"
      :row="authRow"
      @close="authPlatform = null"
      @revoke="askRevoke"
    />

    <PluginGuideDialog :open="guideRow !== null" :row="guideRow" @close="guidePlatform = null" />

    <ConfirmDialog
      :open="pendingRevoke !== null"
      :title="REVOKE_AUTH_CONFIRM.title"
      :message="REVOKE_AUTH_CONFIRM.message"
      :confirm-text="REVOKE_AUTH_CONFIRM.confirmText"
      danger
      :busy="revoking"
      @confirm="confirmRevoke"
      @cancel="cancelRevoke"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * OJ 绑定与同步总览（/me/oj）：只消费统一总览 composable。
 *
 * - 行顺序、渠道、有效绑定、同步摘要与可用动作全部由后端 overview 给出，页面不按平台分支；
 * - 绑定/换绑只服务服务端渠道；解绑统一按平台命令（含纯插件授权）；撤销授权走共享详情弹层；
 * - 二次确认与 Toast 由页面负责，授权状态与撤销口径与 /plugin/authorize 共用同一组件/常量。
 */
import { computed, onMounted, ref } from "vue"
import { RouterLink } from "vue-router"
import {
  OjAuthorizationDialog,
  OjBindDialog,
  OjSyncDetailDialog,
  OjSyncPlatformRow,
  PLUGIN_PLATFORM_LIST_TEXT,
  PluginGuideDialog,
  REVOKE_AUTH_CONFIRM,
  useOjSyncOverview,
  type OjSyncAccount,
  type OjSyncAction,
  type OjSyncRowView,
  type Platform,
} from "@/features/oj"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { toast } from "@/shared/utils/toast"

const crumbs = [{ label: "OJ 绑定与同步" }]

const {
  overview,
  rows,
  boundCount,
  totalCount,
  loading,
  refreshing,
  errorText,
  forbidden,
  noticeText,
  refresh,
  bindAccount,
  rebindAccount,
  unbindPlatform,
  revokeAuthorization,
} = useOjSyncOverview()

const bindTarget = ref<{ platform: Platform; account: OjSyncAccount | null } | null>(null)
const detailPlatform = ref<Platform | null>(null)
const authPlatform = ref<Platform | null>(null)
const guidePlatform = ref<Platform | null>(null)
const pendingUnbindPlatform = ref<Platform | null>(null)
const pendingRevoke = ref<{ id: string; platform: Platform } | null>(null)
const unbinding = ref(false)
const revoking = ref(false)

const rowOf = (platform: Platform | null): OjSyncRowView | null =>
  platform ? (rows.value.find((row) => row.platform === platform) ?? null) : null

const detailRow = computed(() => rowOf(detailPlatform.value))
const authRow = computed(() => rowOf(authPlatform.value))
const guideRow = computed(() => rowOf(guidePlatform.value))
const unbindRow = computed(() => rowOf(pendingUnbindPlatform.value))

const submitBind = async (username: string): Promise<string> => {
  const target = bindTarget.value
  if (!target) return "平台选择异常"
  if (target.account) return rebindAccount(target.account.id, username)
  return bindAccount(target.platform, username)
}

const onBindDone = (): void => {
  bindTarget.value = null
  toast.success("已保存绑定")
}

const onAction = (row: OjSyncRowView, action: OjSyncAction): void => {
  switch (action) {
    case "VIEW_SYNC":
      detailPlatform.value = row.platform
      return
    case "MANAGE_AUTHORIZATION":
      authPlatform.value = row.platform
      return
    case "BIND_ACCOUNT":
      bindTarget.value = { platform: row.platform, account: null }
      return
    case "REBIND_ACCOUNT":
      if (row.raw.account) {
        bindTarget.value = { platform: row.platform, account: row.raw.account }
      }
      return
    case "UNBIND":
      pendingUnbindPlatform.value = row.platform
      return
    case "PLUGIN_GUIDE":
      guidePlatform.value = row.platform
      return
  }
}

const cancelUnbind = (): void => {
  if (!unbinding.value) pendingUnbindPlatform.value = null
}

const confirmUnbind = async (): Promise<void> => {
  const row = unbindRow.value
  if (!row || unbinding.value) return
  const platform = row.platform
  unbinding.value = true
  const message = await unbindPlatform(platform)
  unbinding.value = false
  pendingUnbindPlatform.value = null
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已解绑")
}

const askRevoke = (authorizationId: string): void => {
  const row = authRow.value
  if (!row) return
  pendingRevoke.value = { id: authorizationId, platform: row.platform }
}

const cancelRevoke = (): void => {
  if (!revoking.value) pendingRevoke.value = null
}

const confirmRevoke = async (): Promise<void> => {
  const target = pendingRevoke.value
  if (!target || revoking.value) return
  revoking.value = true
  const message = await revokeAuthorization(target.id)
  revoking.value = false
  pendingRevoke.value = null
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已撤销该授权")
  if (authPlatform.value === target.platform) authPlatform.value = null
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.oj-list {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.plugin-tip {
  margin: 0 0 8px;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.notice {
  margin: 12px 0 0;
}
</style>
