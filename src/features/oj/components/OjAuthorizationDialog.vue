<template>
  <AppModal
    :open="open"
    :title="'管理授权：' + (row?.label ?? '')"
    :subtitle="row?.channelLabel ?? ''"
    @close="$emit('close')"
  >
    <div v-if="row" class="body" data-testid="oj-auth-dialog">
      <PluginAuthorizationDetails
        v-if="row.raw.authorization"
        :authorization="row.raw.authorization"
        @revoke="$emit('revoke', $event)"
      />
      <p v-else class="note" data-testid="oj-auth-empty">该平台当前没有授权记录。</p>

      <div class="guide" data-testid="oj-auth-guide">
        <p class="guide-t">连接或重新授权方法</p>
        <ol class="steps">
          <li>打开并登录对应 OJ 页面，点页面右侧「JUFE 同步」。</li>
          <li>点「连接 JUFE Algo」，在授权页确认平台后点「发起授权」。</li>
          <li>
            授权页的领取码 2 分钟内有效，仅用于完成本次连接；授权生效后一直有效，直到你撤销或解绑。
          </li>
        </ol>
        <p class="note">
          不打开 OJ
          页面时不会同步。撤销只让这条授权失效，已同步的数据仍保留；要清除该平台的数据，请在平台行使用「解绑」。
        </p>
        <RouterLink class="link" to="/userscript" data-testid="oj-auth-install-link">
          查看插件安装说明
        </RouterLink>
      </div>
    </div>

    <template #footer>
      <AppButton size="sm" variant="primary" @click="$emit('close')">关闭</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * /me/oj 的授权管理弹层：复用授权页同一份 PluginAuthorizationDetails 与取消/撤销口径。
 * 只负责展示 row 里的代表授权与重新授权引导；撤销确认与命令由页面统一编排。
 */
import { RouterLink } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import PluginAuthorizationDetails from "./PluginAuthorizationDetails.vue"
import type { OjSyncRowView } from "../syncOverviewView"

defineProps<{
  open: boolean
  row: OjSyncRowView | null
}>()

defineEmits<{ close: []; revoke: [authorizationId: string] }>()
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.guide {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
  min-width: 0;
}
.guide-t {
  margin: 0;
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--ink);
}
.steps {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
}
.note {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
</style>
