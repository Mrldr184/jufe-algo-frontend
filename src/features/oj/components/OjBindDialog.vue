<template>
  <AppModal :open="open" :title="title" :subtitle="meta?.label ?? ''" @close="close">
    <div class="body">
      <ErrorState v-if="errorText" :title="title + '失败'" :message="errorText" @retry="submit" />

      <p v-if="meta" class="note">{{ meta.description }}</p>

      <label class="fld">
        <span>OJ 用户名</span>
        <input
          v-model.trim="username"
          name="oj_username"
          :placeholder="meta?.placeholder ?? ''"
          :disabled="submitting"
          data-testid="oj-username"
          @keyup.enter="submit"
        />
        <em v-if="fieldError" class="err" data-testid="oj-field-error">{{ fieldError }}</em>
      </label>

      <p v-if="isRebind" class="warn">{{ rebindHint }}</p>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="submitting" @click="close">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="submitting"
        data-testid="oj-submit"
        @click="submit"
      >
        {{ submitting ? "提交中…" : confirmText }}
      </AppButton>
    </template>
  </AppModal>

  <ConfirmDialog
    :open="confirmOpen"
    title="换绑到另一个账号"
    :message="confirmMessage"
    confirm-text="确认换号"
    danger
    :busy="submitting"
    @confirm="confirmRebind"
    @cancel="cancelRebind"
  />
</template>

<script setup lang="ts">
/**
 * 绑定 / 换绑弹窗。
 *
 * 真正的请求由父页面通过 submitHandler 注入（保证页面列表与弹窗共用同一份状态），
 * 弹窗只负责校验、busy 与错误展示；返回空串表示成功。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { checkOjUsername, isSameOjHandle } from "../bindingInput"
import { rebindConfirmMessage } from "../confirmText"
import { getOjPlatform } from "@/shared/oj/catalog"
import type { OjSyncAccount, Platform } from "../api"

const props = defineProps<{
  open: boolean
  /** 目标平台（BIND_ACCOUNT / REBIND_ACCOUNT 动作都只来自服务端渠道）。 */
  platform: Platform | null
  /** 换绑时传入目标绑定；绑定为 null */
  account: OjSyncAccount | null
  /** 提交回调：返回错误文案（空串=成功） */
  submitHandler: (username: string) => Promise<string>
}>()

const emit = defineEmits<{ close: []; done: [] }>()

const meta = computed(() => getOjPlatform(props.platform))

const username = ref("")
const submitting = ref(false)
const errorText = ref("")
const fieldError = ref("")
/** 换到另一个账号的二次确认（同号保存不弹） */
const confirmOpen = ref(false)
const pendingUsername = ref("")

const isRebind = computed(() => props.account !== null)

const willPurge = computed(
  () =>
    props.account !== null &&
    props.platform !== null &&
    !isSameOjHandle(props.platform, props.account.username, username.value),
)

const rebindHint = computed(() =>
  willPurge.value
    ? "换到另一个账号会删除旧账号在本站的提交与比赛记录，保存前需要二次确认。"
    : "同号保存只重新校验并重跑该平台的全量同步。",
)

const confirmMessage = computed(() =>
  props.account && props.platform && pendingUsername.value
    ? rebindConfirmMessage({
        platform: props.platform,
        currentHandle: props.account.username,
        nextHandle: pendingUsername.value,
      })
    : "",
)
const title = computed(() => (isRebind.value ? "换绑 OJ 账号" : "绑定 OJ 账号"))
const confirmText = computed(() => (isRebind.value ? "确认换绑" : "确认绑定"))

watch(
  () => [props.open, props.account?.id, props.platform] as const,
  ([open]) => {
    if (!open) return
    username.value = props.account?.username ?? ""
    errorText.value = ""
    fieldError.value = ""
    submitting.value = false
    confirmOpen.value = false
    pendingUsername.value = ""
  },
)

const close = (): void => {
  if (submitting.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (submitting.value) return
  const check = checkOjUsername(username.value, props.platform)
  fieldError.value = check.error
  if (!check.ok) return
  const account = props.account
  if (
    account &&
    props.platform &&
    !isSameOjHandle(props.platform, account.username, username.value)
  ) {
    pendingUsername.value = username.value
    confirmOpen.value = true
    return
  }
  await send()
}

/** send performs the real request; the confirm step only gates it. */
const send = async (): Promise<void> => {
  if (submitting.value) return
  submitting.value = true
  errorText.value = ""
  const message = await props.submitHandler(username.value)
  submitting.value = false
  confirmOpen.value = false
  pendingUsername.value = ""
  if (message) {
    errorText.value = message
    return
  }
  emit("done")
}

const confirmRebind = (): void => {
  void send()
}

const cancelRebind = (): void => {
  confirmOpen.value = false
  pendingUsername.value = ""
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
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
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
.warn {
  margin: 0;
  font-size: 12px;
  color: var(--warn);
}
</style>
