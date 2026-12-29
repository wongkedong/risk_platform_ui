<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fetchCaptcha, type CaptchaResult } from '../api/portalApi';
import { useAuthStore } from '../stores/authStore';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

const form = reactive({
  username: '',
  password: '',
  captchaCode: '',
});

const captcha = ref<CaptchaResult | null>(null);
const captchaLoading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);

function resolveError(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  if (code === '70004') {
    return '账号已锁定，请稍后再试';
  }
  if (code === '10001') {
    return '验证码错误或已过期，请重新输入';
  }
  if (code === '70001' || code === '70002') {
    return '用户名或密码错误';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return '登录失败，请稍后重试';
}

async function loadCaptcha(): Promise<void> {
  captchaLoading.value = true;
  try {
    captcha.value = await fetchCaptcha();
  } catch (error) {
    captcha.value = null;
    errorMessage.value = resolveError(error);
  } finally {
    captchaLoading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }
  errorMessage.value = null;
  const username = form.username.trim();
  if (!username || !form.password) {
    errorMessage.value = '请输入账号和密码';
    return;
  }
  if (!captcha.value?.captchaId) {
    errorMessage.value = '验证码未加载，请点击刷新验证码';
    return;
  }
  if (!form.captchaCode.trim()) {
    errorMessage.value = '请输入验证码';
    return;
  }
  submitting.value = true;
  try {
    await authStore.login({
      username,
      password: form.password,
      captchaId: captcha.value.captchaId,
      captchaCode: form.captchaCode.trim(),
    });
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '';
    const target = redirect && redirect.startsWith('/') && !redirect.startsWith('/login')
      ? redirect
      : '/home';
    await router.replace(target);
  } catch (error) {
    errorMessage.value = resolveError(error);
    form.captchaCode = '';
    await loadCaptcha();
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadCaptcha();
});
</script>

<template>
  <div class="portal-login">
    <form class="portal-login__card" data-testid="login-form" @submit.prevent="handleSubmit">
      <div class="portal-login__brand">
        <div class="portal-login__mark">风</div>
        <h1 class="portal-login__title">风控数据平台工作台</h1>
      </div>
      <p class="portal-login__subtitle">统一身份认证 · BCrypt + JWT · 中台运维与公共底座</p>

      <div class="portal-field">
        <label for="login-username">账号</label>
        <input
          id="login-username"
          v-model="form.username"
          class="portal-input"
          type="text"
          name="username"
          autocomplete="username"
          placeholder="请输入账号"
          data-testid="login-username"
          @keyup.enter="handleSubmit"
        />
      </div>

      <div class="portal-field">
        <label for="login-password">密码</label>
        <input
          id="login-password"
          v-model="form.password"
          class="portal-input"
          type="password"
          name="password"
          autocomplete="current-password"
          placeholder="请输入密码"
          data-testid="login-password"
          @keyup.enter="handleSubmit"
        />
      </div>

      <div class="portal-field">
        <label for="login-captcha">验证码</label>
        <div class="portal-captcha">
          <input
            id="login-captcha"
            v-model="form.captchaCode"
            class="portal-input"
            type="text"
            name="captchaCode"
            maxlength="8"
            autocomplete="off"
            placeholder="请输入验证码"
            data-testid="login-captcha"
            @keyup.enter="handleSubmit"
          />
          <img
            v-if="captcha?.imageBase64"
            class="portal-captcha__image"
            :src="captcha.imageBase64"
            alt="图形验证码，点击刷新"
            title="点击刷新验证码"
            data-testid="login-captcha-image"
            @click="loadCaptcha"
          />
          <div
            v-else
            class="portal-captcha__placeholder"
            data-testid="login-captcha-image"
            @click="loadCaptcha"
          >
            {{ captchaLoading ? '加载中…' : '点击加载验证码' }}
          </div>
        </div>
      </div>

      <div v-if="errorMessage" class="portal-alert portal-alert--error" data-testid="login-error">
        {{ errorMessage }}
      </div>

      <div class="portal-row" style="margin-top: 18px">
        <button
          class="portal-button portal-button--primary"
          type="submit"
          style="flex: 1"
          :disabled="submitting"
          data-testid="login-submit"
        >
          {{ submitting ? '登录中…' : '登录' }}
        </button>
        <button
          class="portal-button"
          type="button"
          :disabled="captchaLoading"
          data-testid="login-captcha-refresh"
          @click="loadCaptcha"
        >
          刷新验证码
        </button>
      </div>
    </form>
  </div>
</template>
