<template>
  <div class="paste">
    <p class="tips">
      粘贴题目链接（每行一个，一次最多
      {{ TASK_LIMITS.pasteLines }} 行）。解析只做链接文法识别、不写库；
      失败行不会阻塞保存，可继续手动添加题项。
    </p>
    <textarea
      v-model="text"
      rows="5"
      class="paste-input"
      data-testid="paste-input"
      placeholder="https://codeforces.com/problemset/problem/1900/A&#10;https://www.luogu.com.cn/problem/P1001"
    ></textarea>
    <div class="paste-acts">
      <AppButton
        size="sm"
        variant="primary"
        :disabled="parsing"
        data-testid="paste-parse"
        @click="parse"
      >
        {{ parsing ? "解析中…" : "解析粘贴内容" }}
      </AppButton>
      <AppButton v-if="addableItems.length" size="sm" data-testid="paste-add-all" @click="addAll">
        全部加入（{{ addableItems.length }}）
      </AppButton>
      <span v-if="rows.length" class="summary" data-testid="paste-summary">
        成功 {{ okCount }} 行 · 失败 {{ rows.length - okCount }} 行
      </span>
    </div>
    <p v-if="errorText" class="err" data-testid="paste-error">{{ errorText }}</p>

    <ul v-if="rows.length" class="rows">
      <li v-for="(row, index) in rows" :key="index" class="row" data-testid="paste-row">
        <LongText :text="row.input" block class="input" />
        <span class="st" :class="row.ok ? (row.addable ? 'ok' : 'wait') : 'bad'">
          {{ row.ok ? (row.addable ? "已识别" : "已识别·不可用") : row.code || "失败" }}
        </span>
        <span class="msg">{{ row.message }}</span>
        <AppButton
          v-if="row.addable"
          size="sm"
          variant="ghost"
          data-testid="paste-add"
          @click="addRow(row)"
        >
          加入题项
        </AppButton>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
/**
 * 题目粘贴解析区（P19 / 《任务》、2.11-10）。
 * - 一次最多 20 行：超过就拦截，不静默截断、不发请求；
 * - 逐行显示 ok / 客户端归类错误码（契约只返回 recognized=false，无 error_code）；
 * - 成功且平台可指定题的行可一键加入 PROBLEM 题项；力扣行识别但不允许加入。
 */
import { computed, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { problemMessage } from "@/shared/api/problem"
import { resolveProblems } from "../api"
import type { TaskItemInput } from "../api"
import { TASK_LIMITS } from "../constants"
import { buildPasteRows, pasteRowToItemInput, splitPasteLines, type TaskPasteRow } from "../paste"

const emit = defineEmits<{ add: [items: TaskItemInput[]] }>()

const text = ref("")
const parsing = ref(false)
const errorText = ref("")
const rows = ref<TaskPasteRow[]>([])

const okCount = computed(() => rows.value.filter((row) => row.ok).length)
const addableItems = computed<TaskItemInput[]>(() =>
  rows.value
    .map((row) => pasteRowToItemInput(row))
    .filter((item): item is TaskItemInput => item !== null),
)

const parse = async (): Promise<void> => {
  if (parsing.value) return
  errorText.value = ""
  rows.value = []
  const split = splitPasteLines(text.value)
  if (!split.total) {
    errorText.value = "请先粘贴至少一行题目链接。"
    return
  }
  if (split.overflow > 0) {
    errorText.value =
      "一次最多解析 " +
      String(TASK_LIMITS.pasteLines) +
      " 行（当前 " +
      String(split.total) +
      " 行），请分批粘贴。"
    return
  }
  parsing.value = true
  const result = await resolveProblems(split.lines)
  parsing.value = false
  if (result.problem) {
    errorText.value = problemMessage(result.problem)
    return
  }
  rows.value = buildPasteRows(split.lines, result.data)
}

const addRow = (row: TaskPasteRow): void => {
  const item = pasteRowToItemInput(row)
  if (item) emit("add", [item])
}

const addAll = (): void => {
  if (addableItems.value.length) emit("add", addableItems.value)
}
</script>

<style scoped>
.paste {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
  line-height: 1.6;
}
.paste-input {
  width: 100%;
  min-height: 96px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--mono);
  font-size: 12px;
  resize: vertical;
}
.paste-acts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.summary {
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.err {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
.rows {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  overflow: hidden;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 12px;
  border-bottom: 1px solid var(--line-soft);
  font-size: 12px;
  color: var(--ink-2);
}
.row:last-child {
  border-bottom: 0;
}
.input {
  flex: 1 1 280px;
  min-width: 0;
  font-family: var(--mono);
}
.msg {
  flex: 1 1 220px;
  min-width: 0;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
