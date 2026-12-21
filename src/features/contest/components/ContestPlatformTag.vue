<template>
  <span class="ct-platform">
    <i class="ct-dot" :style="{ background: platformColorVarOf(platform) }" aria-hidden="true"></i>
    {{ platformLabelOf(platform) }}
  </span>
</template>

<script setup lang="ts">
import { platformColorVarOf, platformLabelOf } from "@/shared/utils/platform"

defineProps<{ platform?: string | null }>()
</script>
