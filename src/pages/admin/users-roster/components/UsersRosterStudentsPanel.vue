<template>
  <RosterStudentTable
    :rows="ctx.rows"
    :query="ctx.query"
    :classes="ctx.classes"
    :loading="ctx.loading"
    :error="ctx.errorText"
    :classes-error="ctx.classesError"
    :has-prev="ctx.hasPrev"
    :has-next="ctx.hasNext"
    :depth="ctx.depth"
    @update:query="ctx.applyQuery"
    @refresh="ctx.refresh"
    @prev="ctx.goPrev"
    @next="ctx.goNext"
    @edit="ctx.openStudentEdit"
    @remove="ctx.openStudentDelete"
    @clear="ctx.openClear()"
    @create="ctx.openCreate"
  />

  <RosterStudentCreateDialog
    :open="ctx.createOpen"
    :classes="ctx.classes"
    :submit-handler="ctx.submitCreate"
    @close="ctx.closeCreate()"
    @created="ctx.onCreated"
  />
  <RosterStudentEditDialog
    :open="ctx.studentEditOpen"
    :student="ctx.studentEditTarget"
    :classes="ctx.classes"
    :submit-handler="ctx.submitStudentEdit"
    @close="ctx.closeStudentEdit()"
    @saved="ctx.onStudentSaved"
  />
  <RosterStudentDeleteDialog
    :open="ctx.studentDeleteOpen"
    :student="ctx.studentDeleteTarget"
    :submit-handler="ctx.submitStudentDelete"
    @close="ctx.closeStudentDelete()"
    @deleted="ctx.onStudentDeleted"
  />
  <RosterClearDialog
    :open="ctx.clearOpen"
    :classes="ctx.classes"
    :scope="ctx.clearScope"
    :clear-handler="clearRoster"
    @close="ctx.closeClear()"
    @cleared="ctx.onCleared"
  />
</template>

<script setup lang="ts">
import {
  RosterClearDialog,
  RosterStudentCreateDialog,
  RosterStudentDeleteDialog,
  RosterStudentEditDialog,
  RosterStudentTable,
  clearRoster,
} from "@/features/admin-roster"
import type { UsersRosterStudentsContext } from "../useUsersRosterStudents"

defineProps<{ ctx: UsersRosterStudentsContext }>()
</script>
