<template>
  <div class="card">
    <div class="card-h">
      <div class="card-t">鸣谢墙</div>
      <div class="card-s">按档位展示，支持匿名</div>
    </div>
    <div class="card-b">
      <EmptyState
        v-if="!groups.length"
        title="还没有赞助记录"
        description="成为第一位支持枫零基金的人"
        icon="trophy"
      />
      <div v-else class="wall">
        <div v-for="group in groups" :key="group.tier.key" class="wall-group">
          <div class="wg-title">
            <span class="wg-name" :class="`tone-${group.tier.tone}`">{{ group.tier.name }}</span>
            <span class="wg-count">{{ group.sponsors.length }} 位</span>
          </div>
          <div class="wg-list">
            <span v-for="item in group.sponsors" :key="item.id" class="chip">
              {{ displayName(item) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import type { FundingTier, SponsorEntry } from "../types"
import { displayName } from "../tier"

defineProps<{
  groups: Array<{ tier: FundingTier; sponsors: SponsorEntry[] }>
}>()
</script>

<style scoped>
.wall {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.wg-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 8px;
}
.wg-name {
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.wg-count {
  color: var(--ink-3);
  font-size: 12px;
}
.wg-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  padding: 4px 12px;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
}
.tone-ok {
  color: var(--ok);
}
.tone-warn {
  color: var(--warn);
}
.tone-accent {
  color: var(--accent);
}
.tone-bad {
  color: var(--bad);
}
</style>
