<template>
  <AppModal
    :open="open"
    :title="title"
    :subtitle="row?.channelLabel ?? ''"
    :width="520"
    @close="$emit('close')"
  >
    <div v-if="row" class="guide" data-testid="plugin-guide-dialog" :data-platform="row.platform">
      <ol class="steps" data-testid="plugin-guide-steps">
        <li>
          安装并启用浏览器插件：按
          <RouterLink class="link" to="/userscript" data-testid="plugin-guide-install-link">
            安装说明
          </RouterLink>
          装好篡改猴和 JUFE 同步脚本。
        </li>
        <li>打开并登录 {{ row.label }} 官网（在本人已登录的浏览器里）。</li>
        <li>点页面右侧的「JUFE 同步」胶囊，展开同步面板。</li>
        <li>点「连接 JUFE Algo」，在打开的授权页确认平台是 {{ row.label }}，再点「发起授权」。</li>
        <li>
          回到
          {{ row.label }}
          页面：如已开启自动同步且到达设定间隔，插件会自动同步；也可在插件面板点「同步」立即继续。同步时请保持页面打开。
        </li>
      </ol>

      <div class="notes" data-testid="plugin-guide-notes">
        <p>
          不打开 OJ
          页面时不会同步；打开对应平台页面后，如已开启自动同步且到达设定间隔，插件会自动同步，也可在插件面板点「同步」立即同步。
        </p>
        <p>
          同步会话 30
          分钟未完成会自动结束，不影响授权；下次打开页面时，如已开启自动同步且到达设定间隔，插件会自动同步，也可在插件面板点「同步」立即继续。
        </p>
        <p>只读取提交记录（题号、结果、语言、时间），不上传代码，也不读取密码。</p>
        <p>
          授权一直有效，直到你在「OJ 绑定与同步」页撤销或解绑；授权页的领取码 2
          分钟内有效，仅用于完成本次连接。
        </p>
        <p>撤销只让授权失效，已同步的数据保留；要清除该平台的数据请用「解绑」。</p>
      </div>
    </div>

    <template #footer>
      <RouterLink class="link foot-link" to="/userscript" data-testid="plugin-guide-full-link">
        查看完整安装说明
      </RouterLink>
      <AppButton
        size="sm"
        variant="primary"
        data-testid="plugin-guide-close"
        @click="$emit('close')"
      >
        关闭
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * /me/oj 页内插件引导弹层：把「打开平台页面 → 右侧 JUFE 同步 → 连接 JUFE Algo → 发起授权 → 自动同步」
 * 写成照做步骤，并说明不打开页面不同步、会话中断不影响授权、授权永久有效与撤销/解绑区别。
 */
import { computed } from "vue"
import { RouterLink } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import type { OjSyncRowView } from "../syncOverviewView"

const props = defineProps<{
  open: boolean
  row: OjSyncRowView | null
}>()

defineEmits<{ close: [] }>()

const title = computed(() => {
  const row = props.row
  if (!row) return "插件同步引导"
  return (row.bound ? "如何同步" : "如何绑定") + row.label
})
</script>

<style scoped>
.guide {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.steps {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.notes {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--r-ctl);
  background: var(--card-2);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.notes p {
  margin: 0;
}
.foot-link {
  margin-right: auto;
  align-self: center;
  font-size: var(--fs-xs);
  overflow-wrap: anywhere;
}
</style>
