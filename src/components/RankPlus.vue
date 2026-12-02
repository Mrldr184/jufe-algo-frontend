<template>
  <div class="rankContainer">
    <div class="title" v-if="props.title">{{ props.title }}</div>
    <div class="rankList">
      <div v-for="(item, index) in rankData.data" :key="index" class="rankItem itemHover">
        <div class="rank">#{{ index + 1 }}</div>
        <div class="name">{{ item.name }}</div>
        <div class="score">{{ item.score }} AC</div>
        <div class="change up" v-if="item.change > 0">⬆</div>
        <div class="change down" v-else-if="item.change < 0">⬇</div>
        <div class="change" v-else>-</div>
      </div>
      <div v-if="rankData.data.length === 0" class="emptyTip">暂无榜单数据</div>
    </div>
    <div class="pageNavigation" v-if="rankData.data.length > 0">
      <div class="group">
        <div class="pageButtons">
          <button>上一页</button>
        </div>
        <div class="pageButtons">
          <button
            v-for="value in pages"
            :key="value"
            :class="{ active: value === rankData.currentPage }"
          >
            {{ value }}
          </button>
        </div>
        <div class="pageButtons">
          <button>下一页</button>
        </div>
      </div>
      <div class="group">
        <div class="pageInput">
          <button>跳转</button>
          <input type="number" min="1" :max="rankData.totalPage" v-model="jumppage" />
        </div>
        <div class="pageSum">共 {{ rankData.totalPage }} 页</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue"
import { buildPageWindow } from "@/components/rankPages"

const props = defineProps({
  api: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    default: "",
  },
})

const jumppage = ref(1)

// BIZ-16：该组件没有接入任何真实数据源（props.api 目前恒为空串），
// 不再内置 10 条假榜单数据，改为空态提示；后续接入接口时只需在加载成功后填充 rankData。
const rankData = ref({
  data: [] as Array<{ name: string; score: number; change: number }>,
  scoreUnit: "AC",
  currentPage: 1,
  totalPage: 0,
})

const pages = computed(() => buildPageWindow(rankData.value.currentPage, rankData.value.totalPage))
</script>

<style scoped>
@import "@/assets/css/navagation.css";

.rankContainer > .title {
  width: 100%;
  padding: 8px 0px;
  font-size: var(--text-lg);
  color: var(--text-default-color);
}

.rankList {
  width: 100%;
}

.rankItem {
  display: flex;
  align-items: center;
  padding: 4px 0px;
  font-size: var(--text-base);
  color: var(--text-default-color);
  border-bottom: 1px solid var(--border-color);

  transition: transform 0.3s ease;
}

.rankItem.itemHover:hover {
  transform: translateX(10px);
}

.rank {
  width: 80px;
}

.change {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 20px;
}

.change.up {
  color: #f00;
}

.change.down {
  color: #0f0;
}

.name {
  flex-grow: 1;
}

.emptyTip {
  padding: 24px 0;
  text-align: center;
  font-size: var(--text-base);
  color: var(--text-light-color);
}
</style>
