<template>
  <AppModal
    :open="open"
    title="清空 / 删除名单"
    subtitle="按班型、班级或关键字批量处理名单行（破坏性操作）"
    :width="560"
    :close-on-backdrop="!busy"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="执行失败" :message="errorText" @retry="submit" />

      <div class="form-row">
        <label class="fld">
          <span>名单类型</span>
          <select v-model="kind" data-testid="roster-clear-kind" :disabled="busy">
            <option value="ADMIN">行政班</option>
            <option value="ELECTIVE">选课班</option>
          </select>
        </label>
        <label class="fld">
          <span>限定班级（可全部）</span>
          <select v-model="classId" data-testid="roster-clear-class" :disabled="busy">
            <option value="">该班型全部名单</option>
            <option v-for="item in classOptions" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
        </label>
      </div>

      <label class="fld">
        <span>关键字（学号前缀 / 姓名，可留空）</span>
        <input
          v-model="keywordInput"
          maxlength="32"
          data-testid="roster-clear-keyword"
          placeholder="输入后回车生效"
          :disabled="busy"
          @keyup.enter="applyKeyword"
          @change="applyKeyword"
        />
      </label>

      <div class="seg-tabs" role="group" aria-label="处理方式">
        <button
          type="button"
          class="t"
          :class="{ on: mode === 'DETACH' }"
          data-testid="roster-clear-mode-detach"
          @click="setMode('DETACH')"
        >
          只清班级归属
        </button>
        <button
          type="button"
          class="t"
          :class="{ on: mode === 'DELETE_ROWS' }"
          data-testid="roster-clear-mode-delete"
          @click="setMode('DELETE_ROWS')"
        >
          整行删除名单
        </button>
      </div>

      <p v-if="previewLoading" class="note" data-testid="roster-clear-preview-loading">
        正在预演影响（不会写库）…
      </p>
      <p v-else-if="previewError" class="err" data-testid="roster-clear-preview-error">
        预演失败：{{ previewError }}
      </p>
      <div v-else-if="preview" class="preview" data-testid="roster-clear-preview">
        <p class="preview-title">预演结果（未写库）：将影响 {{ preview.matched_rows }} 行</p>
        <ul class="counts">
          <li>命中名单行：{{ preview.matched_rows }}</li>
          <li>其中已认领账号：{{ preview.claimed_rows }}</li>
          <template v-if="mode === 'DETACH'">
            <li>保留名单行、只清掉该班型归属：{{ preview.detached_rows }}</li>
            <li>两列都为空随之物理删除：{{ preview.deleted_rows }}</li>
          </template>
          <li v-else>物理删除名单行：{{ preview.deleted_rows }}</li>
          <li>清空账号的班级归属（账号保留）：{{ preview.memberships_cleared }}</li>
        </ul>
        <p v-if="preview.matched_rows === 0" class="note">当前条件下没有可处理的名单行。</p>
      </div>

      <div class="warn">
        <p>
          <b>不可恢复：</b>名单行删除后无法恢复；姓名 / 学院 /
          专业不保留旧值，曾被错导覆盖的姓名也不会回滚。
        </p>
        <p><b>没删什么：</b>账号保留（可登录，OJ 绑定与提交不动）；班级与导入日志不删。</p>
        <p><b>影响谁：</b>被清空归属的账号会从班级统计与榜单里消失（不是被封号）。</p>
        <p><b>下一步：</b>清空后到「班级管理」归档空的错误班级，再用正确班型重新导入。</p>
        <p v-if="mode === 'DELETE_ROWS'">
          <b>注意：</b>整行删除会把另一班的归属一起丢掉，且该学生无法再认领。
        </p>
      </div>

      <label class="fld">
        <span>
          请输入
          <b class="phrase" data-testid="roster-clear-phrase">{{ requiredPhrase }}</b>
          以确认
        </span>
        <input
          v-model="confirmText"
          maxlength="32"
          :disabled="busy"
          data-testid="roster-clear-confirm-text"
          :placeholder="requiredPhrase"
        />
      </label>
      <em v-if="confirmText && !matches" class="err">确认词不一致，请按上面的文字重新输入</em>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="danger"
        :disabled="!canConfirm"
        data-testid="roster-clear-confirm"
        @click="submit"
      >
        {{ busy ? "执行中…" : mode === "DELETE_ROWS" ? "确认整行删除" : "确认清空归属" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 批量清空 / 删除名单（危险等级=最高）。
 *
 * 流程与 spec 01a §4.3 一致：选作用域 → dry_run 预演（只统计不写库）→ 展示计数与不可恢复提示
 * → 输入确认词 → 真正执行 → 页面刷新并提示。
 *
 * 确认词按风险分档：限定班级时输入班级名；整档操作输入固定短语（清空/删除 + 班型 + 名单）。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { problemMessage } from "@/shared/api/problem"
import type {
  ApiResult,
  RosterClassOption,
  RosterClearMode,
  RosterClearRequest,
  RosterClearResult,
  RosterKind,
} from "../api"

export interface RosterClearScopeInput {
  kind: RosterKind
  classId?: string
  keyword?: string
}

const props = defineProps<{
  open: boolean
  classes: RosterClassOption[]
  /** 打开对话框时的默认作用域（通常取当前筛选） */
  scope: RosterClearScopeInput
  clearHandler: (request: RosterClearRequest) => Promise<ApiResult<RosterClearResult>>
}>()

const emit = defineEmits<{ close: []; cleared: [result: RosterClearResult] }>()

const kind = ref<RosterKind>("ADMIN")
const classId = ref("")
const mode = ref<RosterClearMode>("DETACH")
const keywordInput = ref("")
const appliedKeyword = ref("")
const preview = ref<RosterClearResult | null>(null)
const previewLoading = ref(false)
const previewError = ref("")
const confirmText = ref("")
const busy = ref(false)
const errorText = ref("")

const classOptions = computed(() => props.classes.filter((item) => item.type === kind.value))
const kindLabel = computed(() => (kind.value === "ADMIN" ? "行政班" : "选课班"))
const className = computed(
  () => props.classes.find((item) => item.id === classId.value)?.name ?? "",
)

/** 确认词：限定班级 → 班级名；整档 → 固定短语（删除比清空更重，措辞区分开） */
const requiredPhrase = computed(() => {
  if (classId.value) return className.value
  return (mode.value === "DELETE_ROWS" ? "删除" : "清空") + kindLabel.value + "名单"
})

const matches = computed(
  () => requiredPhrase.value.length > 0 && confirmText.value.trim() === requiredPhrase.value,
)

const canConfirm = computed(
  () => !busy.value && matches.value && preview.value !== null && preview.value.matched_rows > 0,
)

const buildRequest = (dryRun: boolean): RosterClearRequest => ({
  kind: kind.value,
  class_id: classId.value || null,
  keyword: appliedKeyword.value || null,
  mode: mode.value,
  dry_run: dryRun,
})

const runPreview = async (): Promise<void> => {
  if (!props.open) return
  previewLoading.value = true
  previewError.value = ""
  preview.value = null
  const result = await props.clearHandler(buildRequest(true))
  previewLoading.value = false
  if (result.problem) {
    previewError.value = problemMessage(result.problem)
    return
  }
  preview.value = result.data
}

watch(
  () => [props.open, props.scope.kind, props.scope.classId, props.scope.keyword] as const,
  ([open]) => {
    if (!open) return
    kind.value = props.scope.kind
    classId.value = props.scope.classId ?? ""
    mode.value = "DETACH"
    keywordInput.value = props.scope.keyword ?? ""
    appliedKeyword.value = props.scope.keyword ?? ""
    confirmText.value = ""
    errorText.value = ""
    busy.value = false
    void runPreview()
  },
  { immediate: true },
)

// 班型切换：清掉不属于新班型的班级选择
watch(kind, () => {
  if (classId.value && !classOptions.value.some((item) => item.id === classId.value)) {
    classId.value = ""
  }
})

// 作用域或处理方式变化 → 清空确认词并重新预演
watch([kind, classId, mode], () => {
  confirmText.value = ""
  void runPreview()
})

const applyKeyword = (): void => {
  appliedKeyword.value = keywordInput.value.trim()
  confirmText.value = ""
  void runPreview()
}

const setMode = (next: RosterClearMode): void => {
  if (mode.value === next) return
  mode.value = next
}

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (!canConfirm.value) return
  busy.value = true
  errorText.value = ""
  const result = await props.clearHandler(buildRequest(false))
  busy.value = false
  if (result.problem) {
    errorText.value = problemMessage(result.problem)
    return
  }
  if (result.data) emit("cleared", result.data)
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
/* 表单行：不要用全局列表行 .row（44px 高 + 下边框会把控件压出线） */
.form-row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  flex: 1;
  min-width: 160px;
}
input,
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
.preview {
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
}
.preview-title {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--ink);
  font-weight: var(--fw-medium);
}
.counts {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
.warn {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
}
.warn p {
  margin: 0 0 4px;
}
.warn p:last-child {
  margin-bottom: 0;
}
.warn b {
  color: var(--bad);
}
.phrase {
  color: var(--ink);
  font-family: var(--mono);
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  font-style: normal;
}
</style>
