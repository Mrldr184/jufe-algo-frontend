<template>
  <button
    type="button"
    class="ach-card"
    :class="[`rarity-${rarityKey}`, { unlocked: achievement.unlocked }]"
    :aria-label="ariaLabel"
    @click="$emit('open', achievement)"
  >
    <div class="ach-top">
      <span class="ach-badge" aria-hidden="true">{{ badgeText }}</span>
      <span v-if="rarityLabel" class="ach-rarity">{{ rarityLabel }}</span>
    </div>

    <div class="ach-title" :title="achievement.title">{{ achievement.title }}</div>
    <p class="ach-desc" :title="achievement.description">{{ achievement.description }}</p>

    <div class="ach-meta">
      <span v-if="achievement.unlocked" class="ach-state ok">已解锁</span>
      <span v-else class="ach-state">未解锁</span>
      <span v-if="achievement.unlocked && unlockDate" class="ach-date">{{ unlockDate }}</span>
      <span v-else-if="achievement.progress != null && achievement.target" class="ach-progress">
        {{ achievement.progress }}/{{ achievement.target }}
      </span>
    </div>

    <div
      v-if="achievement.progress != null && achievement.target"
      class="ach-bar"
      aria-hidden="true"
    >
      <span class="ach-bar-fill" :style="{ width: progressPercent + '%' }"></span>
    </div>
  </button>
</template>

<script setup lang="ts">
/**
 * 单张成就卡（纯展示）。
 *
 * 隐藏未解锁只显示锁形与「???」，不透出名称/条件/分类/稀有度/进度/时间。
 */
import { computed } from "vue"
import { RARITY_LABEL, type AchievementCategory } from "../achievementsMeta"
import type { WallAchievement } from "../achievements"

const props = defineProps<{ achievement: WallAchievement }>()
defineEmits<{ open: [achievement: WallAchievement] }>()

const CATEGORY_GLYPH: Record<AchievementCategory, string> = {
  TOTAL: "总",
  TIME: "时",
  SITE: "全",
  TEAM: "队",
  ACCOUNT: "账",
}

const isUnknown = computed(() => props.achievement.hidden && !props.achievement.unlocked)

const rarityKey = computed(() => props.achievement.rarity ?? "unknown")

const rarityLabel = computed(() =>
  props.achievement.rarity ? RARITY_LABEL[props.achievement.rarity] : "",
)

const badgeText = computed(() => {
  if (isUnknown.value) return "?"
  return props.achievement.category ? CATEGORY_GLYPH[props.achievement.category] : "成"
})

const unlockDate = computed(() => props.achievement.unlockedAt?.slice(0, 10) ?? "")

const progressPercent = computed(() => {
  const { progress, target } = props.achievement
  if (progress == null || !target || target <= 0) return 0
  return Math.min(100, Math.round((progress / target) * 100))
})

const ariaLabel = computed(() =>
  isUnknown.value
    ? "隐藏成就，解锁后揭晓"
    : `${props.achievement.title}，${props.achievement.unlocked ? "已解锁" : "未解锁"}`,
)
</script>

<style scoped>
.ach-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
  color: inherit;
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  box-shadow: var(--shadow);
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease;
}
.ach-card:hover {
  border-color: var(--accent);
}
.ach-card:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.ach-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ach-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: var(--fw-bold);
}
.ach-rarity {
  font-size: 12px;
  font-weight: var(--fw-medium);
}
.ach-title {
  font-size: 14px;
  font-weight: var(--fw-bold);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ach-card:not(.unlocked) .ach-title {
  color: var(--ink-2);
}
.ach-desc {
  margin: 0;
  color: var(--ink-3);
  font-size: 12px;
  line-height: 18px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ach-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-3);
}
.ach-state.ok {
  color: var(--ok);
  font-weight: var(--fw-medium);
}
.ach-date,
.ach-progress {
  font-family: var(--mono);
  font-variant-numeric: tabular-nums;
}
.ach-bar {
  height: 6px;
  border-radius: var(--r-pill);
  background: var(--card-3);
  overflow: hidden;
}
.ach-bar-fill {
  display: block;
  height: 100%;
  border-radius: var(--r-pill);
  background: var(--accent);
}
.rarity-common .ach-badge,
.rarity-unknown .ach-badge {
  background: var(--card-3);
  color: var(--ink-3);
}
.rarity-uncommon .ach-badge {
  background: var(--accent-soft);
  color: var(--accent);
}
.rarity-rare .ach-badge {
  background: var(--bad-soft);
  color: var(--bad);
}
.rarity-legendary .ach-badge {
  background: color-mix(in srgb, var(--warn) 14%, transparent);
  color: var(--warn);
}
.rarity-common .ach-rarity,
.rarity-unknown .ach-rarity {
  color: var(--ink-3);
}
.rarity-uncommon .ach-rarity {
  color: var(--accent);
}
.rarity-rare .ach-rarity {
  color: var(--bad);
}
.rarity-legendary .ach-rarity {
  color: var(--warn);
}
@media (max-width: 640px) {
  .ach-card {
    padding: 12px;
  }
}
</style>
