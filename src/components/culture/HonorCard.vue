<template>
  <article class="card honor-card">
    <div class="hc-top">
      <span class="hc-level" :title="honor.awardLevel">{{ honor.awardLevel || "荣誉" }}</span>
      <h3 class="hc-title" :title="honor.contestName">{{ honor.contestName }}</h3>
      <span class="hc-date num">{{ honor.awardDate || "时间未填" }}</span>
    </div>

    <div v-if="honor.members.length > 0" class="hc-members">
      <span
        v-for="member in honor.members.slice(0, maxMembers)"
        :key="member.userId"
        class="hc-member"
        :title="member.name || member.username"
      >
        <span class="avatar hc-avatar">
          <img v-if="member.avatar" :src="member.avatar" alt="" />
          <template v-else>{{ (member.name || member.username || "?").slice(0, 1) }}</template>
        </span>
        <span class="hc-member-name">{{
          member.name || member.username || "用户 #" + member.userId
        }}</span>
      </span>
      <span v-if="honor.members.length > maxMembers" class="muted num"
        >+{{ honor.members.length - maxMembers }}</span
      >
    </div>
    <p v-else class="muted hc-empty-members">未填写获奖成员</p>

    <div v-if="honor.link || honor.articleTitle" class="hc-links">
      <a
        v-if="honor.link"
        class="link hc-link"
        :href="honor.link"
        target="_blank"
        rel="noopener noreferrer"
        title="比赛链接"
        >比赛链接 ↗</a
      >
      <router-link
        v-if="honor.articleId > 0"
        class="link hc-link"
        :to="'/culture/' + honor.articleId"
        >荣誉长文 →</router-link
      >
    </div>

    <button
      v-if="honor.certificateUrl"
      type="button"
      class="hc-cert"
      :aria-label="'查看证书：' + honor.contestName"
      @click="$emit('preview-certificate', honor)"
    >
      <img :src="honor.certificateUrl" alt="证书照片" loading="lazy" />
      <span class="muted">证书照片</span>
    </button>

    <div v-if="$slots.actions" class="hc-actions">
      <slot name="actions" />
    </div>
  </article>
</template>

<script setup lang="ts">
/** 荣誉墙记录卡：比赛名 / 奖项等级 / 获奖成员 / 时间 / 证书图 / 比赛链接 / 关联长文。 */
import type { CultureHonorInfo } from "@/utils/api"

withDefaults(
  defineProps<{
    honor: CultureHonorInfo
    maxMembers?: number
  }>(),
  { maxMembers: 6 },
)

defineEmits<{ "preview-certificate": [honor: CultureHonorInfo] }>()
</script>

<style scoped>
/* 只写卡片布局；颜色/字号走公共类与主题变量。 */
.honor-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  min-width: 0;
}

.hc-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.hc-level {
  flex: none;
  height: 20px;
  line-height: 20px;
  padding: 0 8px;
  border-radius: var(--r-pill);
  background: var(--warn);
  color: #fff;
  font-size: 10px;
  font-weight: var(--fw-bold);
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hc-title {
  margin: 0;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.hc-date {
  flex: none;
  font-size: 11px;
  color: var(--ink-3);
}

.hc-members {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.hc-member {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 11px;
  color: var(--ink-2);
}

.hc-avatar {
  width: 20px;
  height: 20px;
  font-size: 10px;
}

.hc-member-name {
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hc-empty-members {
  margin: 0;
}

.hc-links {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.hc-link {
  font-size: 12px;
}

.hc-cert {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  align-self: flex-start;
  max-width: 100%;
}

.hc-cert img {
  width: 88px;
  height: 56px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--line);
  display: block;
}

.hc-cert:hover img {
  border-color: var(--accent);
}

.hc-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
}
</style>
