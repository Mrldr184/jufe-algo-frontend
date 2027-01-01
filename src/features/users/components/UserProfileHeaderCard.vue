<template>
  <section class="card user-profile-head" data-testid="user-profile-card">
    <div class="profile-head-body">
      <UserAvatar :name="user.name" :username="user.username" :src="user.avatar_url" size="lg" />
      <div class="profile-head-main">
        <div class="profile-head-title">
          <span class="profile-head-name">
            <LongText :text="displayName" />
          </span>
          <span class="profile-head-username">@{{ user.username }}</span>
          <span class="badge other" data-testid="profile-role" :data-role="user.role">{{
            roleText
          }}</span>
          <span
            class="st"
            :class="statusClass"
            data-testid="profile-status"
            :data-status="user.status"
            >{{ statusText }}</span
          >
        </div>
        <dl class="profile-fields">
          <div class="profile-field">
            <dt>行政班</dt>
            <dd>
              <RouterLink v-if="user.admin_class" :to="'/classes/' + user.admin_class.id">
                {{ user.admin_class.name }}
              </RouterLink>
              <span v-else class="muted">暂无信息</span>
            </dd>
          </div>
          <div class="profile-field">
            <dt>选课班</dt>
            <dd>
              <RouterLink v-if="user.elective_class" :to="'/classes/' + user.elective_class.id">
                {{ user.elective_class.name }}
              </RouterLink>
              <span v-else class="muted">暂无信息</span>
            </dd>
          </div>
          <div v-if="showStudentId" class="profile-field">
            <dt>学号</dt>
            <dd class="num">{{ user.student_id || "—" }}</dd>
          </div>
          <div class="profile-field">
            <dt>加入时间</dt>
            <dd class="num">{{ createdText }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { RouterLink } from "vue-router"
import LongText from "@/shared/ui/states/LongText.vue"
import UserAvatar from "@/shared/ui/UserAvatar.vue"
import { statusTone } from "@/shared/utils/adminLabels"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { userRoleLabel, userStatusLabel } from "@/shared/utils/role"
import type { UserDetail } from "../api"

const props = withDefaults(
  defineProps<{
    user: UserDetail
    showStudentId?: boolean
  }>(),
  { showStudentId: false },
)

const displayName = computed(() => props.user.name?.trim() || props.user.username?.trim() || "—")
const roleText = computed(() => userRoleLabel(props.user.role))
const statusText = computed(() => userStatusLabel(props.user.status))
const statusClass = computed(() => statusTone(props.user.status))
const createdText = computed(() => formatMonthDayTime(props.user.created_at))
</script>

<style scoped>
.profile-head-body {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  min-width: 0;
  padding: 20px 16px;
}
.profile-head-main {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.profile-head-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
}
.profile-head-name {
  display: block;
  min-width: 0;
  max-width: 100%;
  color: var(--ink);
  font-size: var(--fs-xl);
  line-height: var(--lh-xl);
  font-weight: var(--fw-bold);
}
.profile-head-username {
  color: var(--ink-2);
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  overflow-wrap: anywhere;
}
.profile-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 8px 20px;
  margin: 0;
  min-width: 0;
}
.profile-field {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
}
.profile-field dt {
  flex: none;
  color: var(--ink-3);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.profile-field dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  overflow-wrap: anywhere;
}
@media (max-width: 640px) {
  .profile-head-body {
    gap: 12px;
    padding: 16px 12px;
  }
  .profile-head-name {
    font-size: var(--fs-lg);
    line-height: var(--lh-lg);
  }
}
</style>
