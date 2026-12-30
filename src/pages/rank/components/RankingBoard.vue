<template>
  <div v-if="cursorError" class="card" data-testid="cursor-error">
    <div class="card-foot">
      <p class="note-bad">{{ errorText }}</p>
      <AppButton size="sm" variant="primary" data-testid="cursor-retry" @click="emit('recover')">
        回到第一页重试
      </AppButton>
    </div>
  </div>

  <div class="card" data-testid="layout-card">
    <RankingTable
      :rows="rows"
      :my-rank="myRank"
      :loading="loading"
      :error-text="cursorError ? '' : errorText"
      @retry="emit('refresh')"
    >
      <template #empty>
        <AppButton size="sm" data-testid="empty-refresh-rank" @click="emit('refresh')">
          刷新
        </AppButton>
      </template>
    </RankingTable>
    <div class="card-foot">
      <p v-if="generatedText" class="note" data-testid="rank-generated-at">
        {{ generatedText }}
      </p>
      <CursorPager
        :has-prev="hasPrev"
        :has-next="hasNext"
        :depth="depth"
        :disabled="loading"
        @prev="emit('prev')"
        @next="emit('next')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RankingTable, type RankingRow } from "@/features/rank"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"

defineProps<{
  rows: Record<string, unknown>[]
  myRank?: RankingRow | null
  loading: boolean
  errorText: string
  cursorError: boolean
  generatedText: string
  hasPrev: boolean
  hasNext: boolean
  depth: number
}>()
const emit = defineEmits<{
  refresh: []
  recover: []
  prev: []
  next: []
}>()
</script>

<style scoped>
.note {
  margin: 12px 0 0;
  overflow-wrap: anywhere;
}
</style>
