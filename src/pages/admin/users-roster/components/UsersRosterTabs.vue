<template>
  <div class="card">
    <div class="card-b tabs-bar">
      <div class="seg-tabs" role="tablist" aria-label="用户与名单视图">
        <button
          type="button"
          class="t"
          :class="{ on: tab === 'users' }"
          role="tab"
          :aria-selected="tab === 'users'"
          data-testid="users-roster-tab-users"
          @click="emit('switchTab', 'users')"
        >
          用户管理
        </button>
        <button
          type="button"
          class="t"
          :class="{ on: tab === 'import' }"
          role="tab"
          :aria-selected="tab === 'import'"
          data-testid="users-roster-tab-import"
          @click="emit('switchTab', 'import')"
        >
          导入名单
        </button>
        <button
          type="button"
          class="t"
          :class="{ on: tab === 'students' }"
          role="tab"
          :aria-selected="tab === 'students'"
          data-testid="users-roster-tab-students"
          @click="emit('switchTab', 'students')"
        >
          学生名单
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { UsersRosterTab } from "../usersRosterTypes"

defineProps<{ tab: UsersRosterTab }>()
const emit = defineEmits<{ switchTab: [tab: UsersRosterTab] }>()
</script>

<style scoped>
/* .card-b 不带内上边距（靠 40px 卡头撑开）；这页的 tab 卡没有 .card-h，需要自己补上 */
.tabs-bar {
  padding-top: 12px;
  min-width: 0;
}
</style>
