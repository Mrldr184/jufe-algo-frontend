<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">发起插件授权</div>
      <div class="card-s">
        {{ PLUGIN_PLATFORM_LIST_TEXT }} 只能由浏览器插件同步；授权在插件内完成
      </div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" title="发起授权失败" :message="errorText" @retry="submit" />

      <p class="note" data-testid="auth-permanent-note">
        授权一直有效，直到你在网页撤销或解绑；授权页显示的领取码 2 分钟内有效，仅用于完成本次连接。
      </p>

      <label class="fld">
        <span class="fld-label">
          平台
          <em
            v-if="showPreselectedHint"
            class="preselected-tag"
            data-testid="auth-platform-preselected"
            >已按插件预选</em
          >
        </span>
        <select v-model="platform" :disabled="busy" data-testid="auth-platform">
          <option v-for="item in PLUGIN_PLATFORMS" :key="item" :value="item">
            {{ pluginPlatformLabel(item) }}
          </option>
        </select>
        <em v-if="showPreselectedHint" class="preselected-hint" data-testid="auth-platform-hint">
          插件带入的是「{{ preselectedLabel }}」，不对可以直接改。
        </em>
      </label>

      <div class="acts">
        <AppButton
          size="sm"
          variant="primary"
          :disabled="busy"
          data-testid="auth-create"
          @click="submit"
        >
          {{ busy ? "发起中…" : "发起授权" }}
        </AppButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 发起插件授权（《数据从哪里来》）。
 * 成功后把一次性 grant 交给父页面展示（claim_code 只在内存里活一次）。
 *
 * 平台默认选中插件带进来的那个（授权页 URL 的 platform 参数）：脚本按平台校验回传消息，
 * QOJ 用户不手动切平台会被当成 platform_mismatch 丢弃，所以预选要在界面上看得见。
 * 下拉不禁用——预选只是省一次点击，选错仍然可以改。
 */
import { computed, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import {
  PLUGIN_PLATFORMS,
  PLUGIN_PLATFORM_LIST_TEXT,
  platformLabelOf,
  pluginPlatformLabel,
} from "@/shared/oj/catalog"
import type { PluginAuthorizationGrant, PluginPlatform } from "../api"

const props = defineProps<{
  /** 发起回调：返回错误文案（空串=成功） */
  createHandler: (platform: PluginPlatform) => Promise<string>
  /** 插件打开授权页时带入的平台；缺失或非法为 null，沿用原来的默认值。 */
  initialPlatform?: PluginPlatform | null
}>()

const emit = defineEmits<{ created: [grant: PluginAuthorizationGrant | null] }>()

const platform = ref<PluginPlatform>(props.initialPlatform ?? "LUOGU")
/** 预选平台（只有插件带了合法平台时才存在） */
const preselected = computed<PluginPlatform | null>(() => props.initialPlatform ?? null)
const preselectedLabel = computed(() => {
  if (!preselected.value) return ""
  return platformLabelOf(preselected.value) || preselected.value
})
/** 只在下拉仍停在预选值时才提示；改过之后提示消失，避免误导 */
const showPreselectedHint = computed(
  () => preselected.value !== null && platform.value === preselected.value,
)
const busy = ref(false)
const errorText = ref("")

const submit = async (): Promise<void> => {
  if (busy.value) return
  busy.value = true
  errorText.value = ""
  const message = await props.createHandler(platform.value)
  busy.value = false
  if (message) {
    errorText.value = message
    emit("created", null)
    return
  }
  emit("created", null)
}
</script>

<style scoped>
.card-b {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.note {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  max-width: 240px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.fld-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.preselected-tag {
  padding: 0 6px;
  border-radius: var(--r-pill);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: var(--fs-2xs);
  font-style: normal;
  line-height: 18px;
}
.preselected-hint {
  font-style: normal;
  font-size: 12px;
  color: var(--accent);
}
.acts {
  display: flex;
  gap: 8px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
