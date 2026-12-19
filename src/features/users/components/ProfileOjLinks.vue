<template>
  <div v-if="links.length" class="frow">
    <dt class="lb">OJ 主页</dt>
    <dd class="val">
      <a
        v-for="link in links"
        :key="link.platform"
        class="link oj-link"
        :href="link.href"
        target="_blank"
        rel="noopener noreferrer"
        :title="titleOf(link)"
        :aria-label="ariaLabelOf(link)"
        >{{ link.label }}<span aria-hidden="true"> ↗</span></a
      >
    </dd>
  </div>
</template>

<script setup lang="ts">
/**
 * 用户主页资料卡里的 OJ 平台用户页入口。
 * 只渲染能由 platform + username 确定性生成的链接；未绑定或无法构造时整行不渲染。
 */
import { computed } from "vue"
import type { UserOJAccount } from "../api"
import { buildOjProfileLinks, type OjProfileLink } from "../ojLinks"

const props = defineProps<{
  accounts: readonly UserOJAccount[]
  displayName: string
}>()

const links = computed(() => buildOjProfileLinks(props.accounts))
const ariaLabelOf = (link: OjProfileLink): string =>
  `在 ${link.label} 打开 ${props.displayName || "该用户"} 的主页（新窗口）`
const titleOf = (link: OjProfileLink): string => `${link.label} · @${link.username}（新窗口）`
</script>

<style scoped>
.oj-link {
  white-space: nowrap;
}
</style>
