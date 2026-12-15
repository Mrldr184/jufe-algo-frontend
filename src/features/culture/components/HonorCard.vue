<template>
  <article class="honor-card" data-testid="honor-card">
    <div v-if="certificateUrl" class="cert-wrap">
      <img
        :src="certificateUrl"
        :alt="honor.contest_name + ' 证书'"
        loading="lazy"
        class="cert"
        data-testid="honor-certificate"
      />
    </div>

    <div class="body">
      <div class="tops">
        <span v-if="honor.award_level" class="st ok" data-testid="honor-award">
          {{ honor.award_level }}
        </span>
        <span v-if="honor.awarded_on" class="muted num" data-testid="honor-date">
          {{ awardedOnText }}
        </span>
      </div>

      <h3 class="name" data-testid="honor-name">{{ honor.contest_name }}</h3>

      <p class="members">
        <span class="label">获奖成员</span>
        <template v-if="honor.members.length > 0">
          <span
            v-for="member in honor.members"
            :key="member.user_id"
            class="member"
            :class="{ unknown: !member.name }"
            :title="member.name ?? '用户已删除'"
            data-testid="honor-member"
          >
            {{ member.name ?? "未知用户" }}
          </span>
        </template>
        <span v-else class="muted">未填写</span>
      </p>

      <div v-if="honor.article_id || honor.link" class="links">
        <RouterLink
          v-if="honor.article_id"
          class="link"
          :to="cultureArticlePath(honor.article_id)"
          data-testid="honor-article-link"
        >
          相关长文 →
        </RouterLink>
        <a
          v-if="honor.link"
          class="link"
          :href="honor.link"
          target="_blank"
          rel="noopener noreferrer"
        >
          外部链接 →
        </a>
      </div>

      <div v-if="canManage" class="acts">
        <AppButton size="sm" data-testid="honor-edit" @click="$emit('edit')">编辑</AppButton>
        <AppButton
          size="sm"
          variant="ghost"
          class="text-danger"
          data-testid="honor-delete"
          @click="$emit('remove')"
        >
          删除
        </AppButton>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * 荣誉墙卡片：赛事 / 奖项 / 获奖日期 / 成员姓名（删号后 name=null → 「未知用户」）/
 * 证书图 / 关联荣誉长文。
 */
import { computed } from "vue"
import { RouterLink } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import { cultureArticlePath, cultureAssetUrl, formatCultureDate } from "../format"
import type { CultureHonor } from "../api"

const props = withDefaults(
  defineProps<{
    honor: CultureHonor
    canManage?: boolean
  }>(),
  { canManage: false },
)

defineEmits<{ edit: []; remove: [] }>()

const certificateUrl = computed(() => cultureAssetUrl(props.honor.certificate_asset_id))
const awardedOnText = computed(() => formatCultureDate(props.honor.awarded_on))
</script>

<style scoped>
.honor-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  box-shadow: var(--shadow);
  overflow: hidden;
}

.cert-wrap {
  display: grid;
  place-items: center;
  border-bottom: 1px solid var(--line-soft);
  background: var(--bg-2);
}

/*
 * 证书是「证据图」：必须整张可读。width:auto + max-* 只封顶，object-fit:contain 保证
 * max-height 生效时仍展示完整证书（原 cover 会把竖版/方版证书四角裁掉）。
 */
.cert {
  display: block;
  margin: 0 auto;
  width: auto;
  max-width: 100%;
  max-height: 220px;
  height: auto;
  object-fit: contain;
}

.body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px 16px;
  min-width: 0;
}

.tops {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.name {
  margin: 0;
  font-size: 15px;
  line-height: 22px;
  font-weight: var(--fw-bold);
  color: var(--ink);
  overflow-wrap: anywhere;
}

.members {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--ink-2);
}

.label {
  color: var(--ink-3);
}

.member {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0 8px;
  line-height: 22px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
}

.member.unknown {
  color: var(--ink-3);
  border: 1px dashed var(--line);
  background: transparent;
}

.links {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
}

.acts {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 4px;
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
