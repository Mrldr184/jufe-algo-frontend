<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />
    <div v-if="IS_DEMO" class="demo-note" data-testid="foundation-demo-note">
      当前展示为示例数据；接入后端契约后显示真实赞助与经费记录。
    </div>

    <FundingIntro :purposes="FUNDING_PURPOSES" />
    <TierCards :tiers="TIERS" />
    <SponsorWall :groups="groups" />
    <LedgerTable :entries="DEMO_EXPENSES" :summary="summary" />

    <div class="card">
      <div class="card-h">
        <div class="card-t">赞助流程</div>
        <div class="card-s">线下转账，管理员确认后公示</div>
      </div>
      <div class="card-b">
        <ol class="steps">
          <li>联系财务组登记赞助意向（支持匿名）</li>
          <li>通过学校指定账户或线下转账完成赞助</li>
          <li>管理员确认后，赞助记录进入公示与鸣谢墙</li>
        </ol>
        <p class="pledge">非付费墙：赞助不购买任何功能、排名或权限，所有核心功能对学生永久免费。</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 赞助与经费（枫零基金）：登录后可见（公开页仅登录与注册，见 AGENTS.md）。
 *
 * 本期数据来自 features/foundation 的示例种子；接入后端契约后
 * 由 feature 的 api.ts 替换，页面结构不变。
 */
import {
  DEMO_EXPENSES,
  DEMO_SPONSORS,
  FUNDING_PURPOSES,
  FundingIntro,
  IS_DEMO,
  LedgerTable,
  SponsorWall,
  TIERS,
  TierCards,
  groupSponsorsByTier,
  summarizeLedger,
} from "@/features/foundation"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "赞助与经费" }]
const groups = groupSponsorsByTier(DEMO_SPONSORS, TIERS)
const summary = summarizeLedger(DEMO_SPONSORS, DEMO_EXPENSES)
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
.demo-note {
  padding: 12px 16px;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
}
.steps {
  margin: 0 0 16px;
  padding-left: 20px;
  color: var(--ink-2);
  font-size: 13px;
  line-height: 24px;
}
.pledge {
  margin: 0;
  color: var(--ink-2);
  font-size: 13px;
  line-height: 20px;
}
</style>
