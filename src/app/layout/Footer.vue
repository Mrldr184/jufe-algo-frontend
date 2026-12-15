<template>
  <footer class="footer">
    <div class="container">
      <div class="footer-main">
        <div class="footer-brand">
          <h4>JUFE - Algo</h4>
          <p class="description">JUFE - Algo，算法训练数据监测平台。</p>
        </div>
        <div class="social-icons">
          <a
            href="https://github.com/Mrldr184/jufe-algo-frontend"
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              xmlns:xlink="http://www.w3.org/1999/xlink"
              viewBox="0 0 1024 1024"
            >
              <path
                d="M511.6 76.3C264.3 76.2 64 276.4 64 523.5C64 718.9 189.3 885 363.8 946c23.5 5.9 19.9-10.8 19.9-22.2v-77.5c-135.7 15.9-141.2-73.9-150.3-88.9C215 726 171.5 718 184.5 703c30.9-15.9 62.4 4 98.9 57.9c26.4 39.1 77.9 32.5 104 26c5.7-23.5 17.9-44.5 34.7-60.8c-140.6-25.2-199.2-111-199.2-213c0-49.5 16.3-95 48.3-131.7c-20.4-60.5 1.9-112.3 4.9-120c58.1-5.2 118.5 41.6 123.2 45.3c33-8.9 70.7-13.6 112.9-13.6c42.4 0 80.2 4.9 113.5 13.9c11.3-8.6 67.3-48.8 121.3-43.9c2.9 7.7 24.7 58.3 5.5 118c32.4 36.8 48.9 82.7 48.9 132.3c0 102.2-59 188.1-200 212.9a127.5 127.5 0 0 1 38.1 91v112.5c.8 9 0 17.9 15 17.9c177.1-59.7 304.6-227 304.6-424.1c0-247.2-200.4-447.3-447.5-447.3z"
                fill="currentColor"
              ></path>
            </svg>
          </a>
        </div>
      </div>
      <p class="footer-copy">
        &copy; {{ currentYear }} JUFE. 本项目基于上游开源项目
        <a href="https://github.com/WUSTACM/WUST-Algo-Frontend" target="_blank"
          >WUST-Algo-Frontend</a
        >
        与
        <a href="https://github.com/WUSTACM/WUST-Algo-tracker" target="_blank">WUST-Algo-tracker</a>
        （MIT License）构建，感谢原作者贡献源码。
      </p>
    </div>
  </footer>
</template>

<script setup lang="ts">
const currentYear = new Date().getFullYear()
</script>

<style scoped>
.footer {
  width: 100%;
  margin-top: 32px;
  padding: 32px 0 24px;
  border-top: 1px solid var(--line-soft);
  text-align: left;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-3);
}

.container {
  width: 100%;
  max-width: var(--w-page-wide);
  margin: 0 auto;
  padding: 0 var(--pad-page);
}

.footer-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 16px;
}

.footer-brand {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  min-width: 0;
}

.footer-brand h4 {
  margin: 0;
  font-size: var(--fs-base);
  line-height: 22px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.footer-brand .description {
  margin: 0;
  color: var(--ink-3);
}

.social-icons {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

.social-icons a {
  color: var(--ink-2);
}

.social-icons a:hover {
  color: var(--accent);
}

.social-icons svg {
  display: block;
  width: 20px;
  height: 20px;
}

.footer-copy {
  margin: 8px 0 0;
  overflow-wrap: anywhere;
}

.footer-copy a {
  color: var(--ink-2);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.footer-copy a:hover {
  color: var(--accent);
}

@media (max-width: 640px) {
  .footer {
    margin-top: 16px;
    padding: 12px 0;
  }
  .social-icons {
    margin-left: 0;
  }
}

@media (max-width: 480px) {
  .footer-brand .description {
    display: none;
  }
}
</style>
