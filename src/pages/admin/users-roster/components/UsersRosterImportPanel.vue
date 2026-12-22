<template>
  <RosterUploadCard
    @imported="ctx.onImported"
    @failed="ctx.onFailed"
    @cancelled="ctx.onImportCancelled"
    @create="emit('create')"
    @forbidden="ctx.markForbidden()"
    @template-downloaded="ctx.onTemplateDownloaded"
  />

  <RosterImportResult v-if="ctx.lastImport" :item="ctx.lastImport" @dismiss="ctx.dismissImport()" />

  <RosterLogList
    :rows="ctx.rows as unknown as Record<string, unknown>[]"
    :query="ctx.query"
    :loading="ctx.loading"
    :error="ctx.errorText"
    :has-prev="ctx.hasPrev"
    :has-next="ctx.hasNext"
    :depth="ctx.depth"
    @update:query="ctx.applyQuery"
    @refresh="ctx.refresh"
    @prev="ctx.goPrev"
    @next="ctx.goNext"
  />
</template>

<script setup lang="ts">
import { RosterImportResult, RosterLogList, RosterUploadCard } from "@/features/admin-roster"
import type { UsersRosterImportsContext } from "../useUsersRosterImports"

defineProps<{ ctx: UsersRosterImportsContext }>()
const emit = defineEmits<{ create: [] }>()
</script>
