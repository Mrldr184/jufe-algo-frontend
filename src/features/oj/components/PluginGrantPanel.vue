<template>
  <section v-if="grant" class="card grant" data-testid="grant-panel">
    <div class="card-h">
      <div class="card-t">授权已发起：{{ pluginPlatformLabel(grant.platform) }}</div>
      <div class="card-s">领取码只显示这一次；关闭本面板后无法再查看</div>
    </div>
    <div class="card-b">
      <ol class="steps">
        <li>打开浏览器插件（Tampermonkey 里的 JUFE Algo 同步脚本）。</li>
        <li>
          插件会自动收到<strong>领取码</strong>，无需手工粘贴；
          若插件没有反应，再把下面的领取码粘贴到插件面板。
        </li>
        <li>回到本页等待状态变为「已生效」。</li>
      </ol>

      <p v-if="warning" class="warn" data-testid="grant-warning">{{ warning }}</p>

      <label class="fld">
        <span>授权链接</span>
        <input
          :value="grant.authorization_url"
          readonly
          data-testid="grant-url"
          @focus="selectAll"
        />
      </label>

      <label class="fld">
        <span>领取码（仅本次返回）</span>
        <input :value="grant.claim_code" readonly data-testid="grant-code" @focus="selectAll" />
      </label>

      <p class="tips">领取码 {{ expiresText }}。若已过期，请撤销后重新发起。</p>
      <div class="acts">
        <AppButton size="sm" @click="copy(grant.claim_code)">复制领取码</AppButton>
        <AppButton size="sm" @click="copy(grant.authorization_url)">复制授权链接</AppButton>
        <AppButton size="sm" variant="primary" data-testid="grant-close" @click="$emit('dismiss')">
          我已保存，关闭
        </AppButton>
      </div>
      <p v-if="copyHint" class="ok">{{ copyHint }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 授权发起结果面板（W3e-02）。
 *
 * claim_code 只本次返回：这里只展示+复制，不写 localStorage/URL/日志；
 * 关闭时由父页面 dismissGrant() 把它从内存清掉。
 */
import { computed, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { pluginPlatformLabel } from "../constants"
import type { PluginAuthorizationGrant } from "../api"

const props = defineProps<{
  grant: PluginAuthorizationGrant | null
  /** 非致命提示（例如 opener 被拦截，插件收不到校验参数） */
  warning?: string
}>()
defineEmits<{ dismiss: [] }>()

const copyHint = ref("")

const expiresText = computed(() =>
  props.grant?.claim_code_expires_at
    ? "有效期至 " + formatMonthDayTime(props.grant.claim_code_expires_at)
    : "请尽快完成领取",
)

const selectAll = (event: Event): void => {
  ;(event.target as HTMLInputElement).select()
}

const copy = async (text: string): Promise<void> => {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      copyHint.value = "已复制"
      return
    }
  } catch {
    // 降级提示
  }
  copyHint.value = "复制失败，请手动选中复制"
}
</script>

<style scoped>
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
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.steps {
  margin: 0;
  padding-left: 20px;
  font-size: 13px;
  color: var(--ink-2);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}
input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--ink);
  font-family: var(--mono);
  font-size: 12px;
}
.acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.ok {
  margin: 0;
  font-size: 12px;
  color: var(--ok);
}
.warn {
  margin: 0;
  font-size: 12px;
  color: var(--warn);
}
</style>
