<template>
  <div class="ct-list" :aria-busy="loading ? 'true' : undefined" data-testid="contest-list">
    <ContestCard v-for="contest in rows" :key="contest.id" :contest="contest" />
  </div>
</template>

<script setup lang="ts">
import type { Contest } from "../api"
import ContestCard from "./ContestCard.vue"

withDefaults(defineProps<{ rows: Contest[]; loading?: boolean }>(), { loading: false })
</script>
