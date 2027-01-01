<template>
  <AppModal
    :open="open"
    title="永久删除作业/任务"
    :width="560"
    :close-on-backdrop="!busy"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="删除失败" :message="errorText" @retry="submit" />

      <p class="danger-line" data-testid="task-delete-irreversible">
        永久删除，无法恢复，没有回收站，删除后不能撤销。
      </p>

      <div class="target">
        <p class="target-title">
          <LongText :text="task?.title ?? ''" block />
        </p>
        <p
          class="target-meta"
          data-testid="task-delete-counts"
          :data-item-count="task?.item_count ?? 0"
          :data-target-count="task?.targets.length ?? 0"
        >
          <span v-if="task" class="st" :class="taskStatusTone(task.status)">{{
            taskStatusText(task.status)
          }}</span>
          <span class="muted"
            >题项 {{ task?.item_count ?? 0 }} 个 · 对象 {{ task?.targets.length ?? 0 }} 个</span
          >
          <span v-if="progress" class="muted" data-testid="task-delete-progress">
            已完成 {{ progress.totals.done }} / {{ progress.totals.total }} 人
          </span>
        </p>
        <div v-if="task?.targets.length" class="chips">
          <span
            v-for="target in task.targets"
            :key="target.type + ':' + target.target_id"
            class="chip"
          >
            {{ TASK_TARGET_TYPE_TEXT[target.type] }}·{{ target.name || target.target_id }}
          </span>
        </div>
      </div>

      <ul class="impacts">
        <li>被布置的成员立刻看不到这个任务，侧栏红点数字随之变化。</li>
        <li>这个人任务的人工确认记录与完成统计（完成率 / 成员进度）一起删除。</li>
        <li>
          该任务会从对象任务汇总与导出目标里消失；已提交但没跑完的导出会失败，已下载的文件不受影响。
        </li>
        <li>
          与「归档」不同：归档只是把任务变只读、保留归档快照；删除是连题项、对象、确认记录和快照一起清掉。
        </li>
      </ul>

      <label class="fld">
        <span
          >请输入任务标题 <b class="title-phrase">{{ task?.title ?? "" }}</b> 以确认：</span
        >
        <input
          v-model="confirmTitle"
          maxlength="200"
          :disabled="busy"
          data-testid="task-delete-confirm-title"
          :placeholder="task?.title ?? ''"
        />
      </label>
      <em v-if="confirmTitle && !matches" class="err" data-testid="task-delete-mismatch"
        >标题不一致，请按原文重新输入</em
      >
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" data-testid="confirm-cancel" @click="requestClose"
        >取消</AppButton
      >
      <AppButton
        size="sm"
        variant="danger"
        :disabled="!matches || busy"
        data-testid="task-delete-confirm"
        @click="submit"
      >
        {{ busy ? "删除中…" : "永久删除" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 任务永久删除的二次确认（01b spec §8 四条必须写清）。
 *
 * - 删了什么：标题原文 + 状态 + 布置对象 + 题项/对象数字（有进度时补完成人数）；
 * - 不可恢复：原话「永久删除，无法恢复，没有回收站，删除后不能撤销」；
 * - 影响谁：成员看不到、红点变化、人工确认与统计一起删除、导出失败；
 * - 怎么确认：必须手工输入任务标题（与后端 confirm_title 422 同口径），不一致不发请求。
 * 与「归档」的区别在正文里单独一段说明，避免把两者混成一句话。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { TASK_TARGET_TYPE_TEXT, taskStatusText, taskStatusTone } from "../constants"
import type { Task, TaskProgress } from "../api"
import type { TaskRemoveResult } from "../useTaskDetail"

const props = defineProps<{
  open: boolean
  task: Task | null
  progress?: TaskProgress | null
  submitHandler: (confirmTitle: string) => Promise<TaskRemoveResult>
}>()

const emit = defineEmits<{ close: []; deleted: [alreadyDeleted: boolean] }>()

const confirmTitle = ref("")
const busy = ref(false)
const errorText = ref("")

watch(
  () => [props.open, props.task?.id] as const,
  ([open]) => {
    if (!open) return
    confirmTitle.value = ""
    busy.value = false
    errorText.value = ""
  },
  { immediate: true },
)

const matches = computed(
  () => Boolean(props.task) && confirmTitle.value.trim() === (props.task?.title ?? ""),
)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (!matches.value || busy.value) return
  busy.value = true
  errorText.value = ""
  const result = await props.submitHandler(confirmTitle.value.trim())
  busy.value = false
  if (!result.removed) {
    errorText.value = result.message
    return
  }
  emit("deleted", result.alreadyDeleted)
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.danger-line {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--bad);
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.target {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
}
.target-title {
  margin: 0;
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.target-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 0;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.chip {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
}
.impacts {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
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
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.title-phrase {
  color: var(--ink);
  font-family: var(--mono);
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  font-style: normal;
}
</style>
