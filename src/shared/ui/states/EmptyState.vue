<template>
  <div class="empty" :class="{ compact }" data-testid="empty-state">
    <div class="ic">
      <component
        :is="iconComponent"
        :size="compact ? 16 : 20"
        :stroke-width="1.75"
        aria-hidden="true"
      />
    </div>
    <h3 data-testid="empty-state-title">{{ title }}</h3>
    <p v-if="description" :data-testid="descriptionTestId || undefined">{{ description }}</p>
    <div v-if="$slots.default" class="act">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { Inbox, Lock, Search, Trophy } from "@lucide/vue"

const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    icon?: "inbox" | "trophy" | "lock" | "search"
    /** 紧凑态：用于首页右列等高度受限的小卡（图标 24、内边距 12、隐藏说明） */
    compact?: boolean
    /** 说明文字的 data-testid（供调用方定位，不传则不输出属性） */
    descriptionTestId?: string
  }>(),
  {
    description: "",
    icon: "inbox",
    compact: false,
    descriptionTestId: "",
  },
)

const ICON_MAP = {
  inbox: Inbox,
  trophy: Trophy,
  lock: Lock,
  search: Search,
} as const

const iconComponent = computed(() => ICON_MAP[props.icon])
</script>

<style scoped>
/* 紧凑变体：仅首页「我的未完成任务」卡等高度受限场景使用；默认空态视觉不变。 */
.empty.compact {
  padding: 12px 0;
}

.empty.compact .ic {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  margin-bottom: 8px;
}

.empty.compact h3 {
  font-size: 13px;
  line-height: 18px;
}

.empty.compact p {
  display: none;
}

.empty.compact .act {
  margin-top: 8px;
}
</style>
