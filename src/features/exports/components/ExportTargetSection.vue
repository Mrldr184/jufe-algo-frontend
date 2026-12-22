<template>
  <section class="section">
    <p class="sec-title">导出目标</p>

    <label class="fld">
      <span>目标类型</span>
      <select
        v-model="ctx.targetType.value"
        class="inp"
        data-testid="export-target-type"
        @change="ctx.onTargetTypeChange()"
      >
        <option
          v-for="option in ctx.targetOptions.value"
          :key="option.value"
          :value="option.value"
          :disabled="!option.enabled"
        >
          {{ option.label }}{{ option.enabled ? "" : "（不可用）" }}
        </option>
      </select>
    </label>

    <p
      v-for="option in ctx.disabledTargets.value"
      :key="'hint-' + option.value"
      class="hint"
      data-testid="target-disabled-hint"
    >
      {{ option.label }}：{{ option.hint }}
    </p>

    <p v-if="ctx.targetError.value" class="field-err" data-testid="target-error">
      {{ ctx.targetError.value }}
    </p>

    <p v-if="ctx.targetType.value === 'USER'" class="hint">
      将导出当前登录账号（{{ ctx.selfName.value }}）的全部历史做题记录。
    </p>

    <template v-else-if="ctx.targetType.value === 'CLASS'">
      <label class="fld">
        <span>选择班级</span>
        <select
          v-model="ctx.targetId.value"
          class="inp"
          data-testid="export-class"
          :disabled="ctx.classesLoading.value"
        >
          <option value="">
            {{ ctx.classesLoading.value ? "班级加载中…" : "请选择班级" }}
          </option>
          <option v-for="option in ctx.classOptions.value" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>
      <p v-if="ctx.classesError.value" class="field-err" data-testid="class-error">
        {{ ctx.classesError.value }}
        <AppButton size="sm" data-testid="class-retry" @click="ctx.loadClasses()">重试</AppButton>
      </p>
    </template>

    <template v-else-if="ctx.targetType.value === 'TEAM'">
      <label class="fld">
        <span>选择团队</span>
        <select
          v-model="ctx.targetId.value"
          class="inp"
          data-testid="export-team"
          :disabled="ctx.teamsLoading.value"
        >
          <option value="">
            {{ ctx.teamsLoading.value ? "团队加载中…" : "请选择团队" }}
          </option>
          <option v-for="option in ctx.teamOptions.value" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>
      <p v-if="ctx.teamsError.value" class="field-err" data-testid="team-error">
        {{ ctx.teamsError.value }}
        <AppButton size="sm" data-testid="team-retry" @click="ctx.loadTeams()">重试</AppButton>
      </p>
    </template>

    <template v-else-if="ctx.targetType.value === 'TASK'">
      <label class="fld">
        <span>选择作业/任务</span>
        <select
          v-model="ctx.targetId.value"
          class="inp"
          data-testid="export-task"
          :disabled="ctx.tasksLoading.value"
        >
          <option value="">
            {{ ctx.tasksLoading.value ? "作业/任务加载中…" : "请选择作业/任务" }}
          </option>
          <option v-for="option in ctx.taskOptions.value" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>
      <p v-if="ctx.tasksError.value" class="field-err" data-testid="task-error">
        {{ ctx.tasksError.value }}
        <AppButton size="sm" data-testid="task-retry" @click="ctx.loadTasks()">重试</AppButton>
      </p>
    </template>

    <p v-else class="hint">该目标暂未开放，敬请期待。</p>
  </section>
</template>

<script setup lang="ts">
import AppButton from "@/shared/ui/AppButton.vue"
import { useExportDialogContext } from "../exportDialogContext"

const ctx = useExportDialogContext()
</script>
