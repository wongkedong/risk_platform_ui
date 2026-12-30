<script setup lang="ts">
import { useRouter } from 'vue-router';
import { authStore } from '../stores/authStore';

const router = useRouter();

function goHome(): void {
  void router.push(authStore.defaultLandingPath());
}
</script>

<template>
  <section class="portal-page portal-forbidden" data-testid="forbidden-page">
    <h1>403</h1>
    <p class="portal-page__title">无权限访问该页面</p>
    <p class="portal-muted">当前账号缺少对应菜单权限，或相关能力模块尚未启用。</p>
    <div class="portal-row" style="justify-content: center">
      <button class="portal-button portal-button--primary" type="button" @click="goHome">
        返回工作台
      </button>
    </div>
  </section>
</template>
