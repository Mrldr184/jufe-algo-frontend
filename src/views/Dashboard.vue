<!--
TODO:
1.组管理
1.成员管理
2.数据统计
-->

<template>
  <!-- 非管理员（教练）访问后台管理：整页 403 卡 + 两个出口；管理员保持原后台页 -->
  <NoPermission
    v-if="!userStore.isAdmin"
    title="仅管理员可见"
    description="你当前是教练身份，没有后台管理权限。"
  >
    <AppButton @click="goCoachOverview">去全组状态</AppButton>
    <AppButton @click="goHome">返回主页</AppButton>
  </NoPermission>

  <BaseLayout v-else>
    <div class="dashboardContainer">
      <div class="tip">建议使用大屏设备访问该页面</div>
      <div class="sections">
        <router-link to="/dashboard/statistics" class="section" active-class="active">
          <font-awesome-icon icon="fa-solid fa-chart-line" class="section-icon" />
          <div class="title">
            <div class="zh">数据统计</div>
            <div class="en">Statistics</div>
          </div>
        </router-link>
        <router-link to="/dashboard/group" class="section" active-class="active">
          <font-awesome-icon icon="fa-solid fa-people-group" class="section-icon" />
          <div class="title">
            <div class="zh">组管理</div>
            <div class="en">Group</div>
          </div>
        </router-link>
        <router-link
          v-if="userStore.isAdmin"
          to="/dashboard/user"
          class="section"
          active-class="active"
        >
          <font-awesome-icon icon="fa-solid fa-user" class="section-icon" />
          <div class="title">
            <div class="zh">用户管理</div>
            <div class="en">User</div>
          </div>
        </router-link>
        <router-link
          v-if="userStore.isAdmin"
          to="/dashboard/system"
          class="section"
          active-class="active"
        >
          <font-awesome-icon icon="fa-solid fa-key" class="section-icon" />
          <div class="title">
            <div class="zh">系统设置</div>
            <div class="en">System</div>
          </div>
        </router-link>
        <router-link
          v-if="userStore.isCoach"
          to="/dashboard/user"
          class="section"
          active-class="active"
        >
          <font-awesome-icon icon="fa-solid fa-user" class="section-icon" />
          <div class="title">
            <div class="zh">队员管理</div>
            <div class="en">Member</div>
          </div>
        </router-link>
        <router-link
          v-if="userStore.isAdmin || userStore.isCoach"
          to="/dashboard/bulletin"
          class="section"
          active-class="active"
        >
          <font-awesome-icon icon="fa-solid fa-bullhorn" class="section-icon" />
          <div class="title">
            <div class="zh">公告管理</div>
            <div class="en">Bulletin</div>
          </div>
        </router-link>
      </div>
      <router-view v-slot="{ Component }">
        <transition name="fade">
          <component :is="Component" />
        </transition>
      </router-view>
    </div>
  </BaseLayout>
</template>

<script setup lang="ts">
import { useRouter } from "vue-router"
import BaseLayout from "@/components/BaseLayout.vue"
import AppButton from "@/components/ui/AppButton.vue"
import NoPermission from "@/components/states/NoPermission.vue"
import { useUserStore } from "@/stores/user"

const router = useRouter()
const userStore = useUserStore()

const goCoachOverview = () => router.push("/coach/overview")
const goHome = () => router.push("/")
</script>

<style scoped>
.dashboardContainer {
  width: 100%;
  overflow: auto;
}

.dashboardContainer::-webkit-scrollbar {
  width: 5px;
  height: 5px;
}

.dashboardContainer::-webkit-scrollbar-thumb {
  background-color: var(--divider-color);
  border-radius: 5px;
}

.sections {
  display: flex;
  flex-direction: row;
}

.section {
  display: flex;
  position: relative;
  align-items: center;
  height: 50px;
  border: 1px solid var(--divider-color);
  padding: 0 20px;
  border-bottom: none;
  border-right: none;

  transition: all 0.2s ease-in-out;
  cursor: pointer;
}

.section:last-child {
  border-right: 1px solid var(--divider-color);
}

a.section {
  color: inherit;
  text-decoration: none;
}

.section.active {
  background-color: var(--section-background-color);
}

.section:hover {
  background-color: var(--section-background-color);
}

.section::before {
  content: "";
  position: absolute;
  bottom: 0;
  left: 0;
  width: 0%;
  height: 5px;
  background-color: var(--section-active-color);
  margin-right: 10px;

  transition: width 0.2s ease-in-out;
}

.section.active::before {
  content: "";
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 5px;
  background-color: var(--section-active-color);
  margin-right: 10px;
}

.section.active .section-icon {
  color: var(--section-active-color);
}

.section.active .title {
  color: var(--text-default-color);
}

.section-icon {
  font-size: 1.5rem;
  width: 1.5rem;
  height: 1.5rem;
  color: var(--section-default-color);

  transition: color 0.2s ease-in-out;
}

.section .title {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  margin: 0 20px 0 10px;
  font-size: 1rem;
  color: var(--text-light-color);

  transition: all 0.2s ease-in-out;
}

.tip {
  display: none;
  font-size: var(--text-2xl);
  color: white;
  padding: 5px 10px;
  border-radius: 10px;
  margin-bottom: 10px;
  background-color: red;
}

@media (max-width: 860px) {
  .tip {
    display: block;
  }

  .en {
    display: none;
  }
}

@media (max-width: 500px) {
  .section .title {
    display: none;
  }
}
</style>
