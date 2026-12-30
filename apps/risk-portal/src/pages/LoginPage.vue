<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useTheme } from '@risk-platform/shared-ui';
import { fetchCaptcha, type CaptchaResult } from '../api/portalApi';
import { useAuthStore } from '../stores/authStore';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const { isDark, toggleTheme } = useTheme();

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
  <div class="portal-login" data-testid="login-page">
    <aside class="portal-login__hero">
      <div class="portal-login__brand">
        <div class="portal-login__mark">风</div>
        <div>
          <h1 class="portal-login__title">风控数据平台工作台</h1>
          <p class="portal-login__tagline">统一身份认证 · BCrypt + JWT · 中台运维与公共底座</p>
        </div>
      </div>
      <p class="portal-login__lead">
        面向机构投研与风险绩效管理的统一工作台，贯通主数据、风险监控、五级分类、三单管理、绩效归因与压力测试全链路。
      </p>
      <ul class="portal-login__features">
        <li>
          <span class="portal-login__feature-dot" aria-hidden="true" />
          <span>统一身份认证与细粒度权限菜单裁剪</span>
        </li>
        <li>
          <span class="portal-login__feature-dot" aria-hidden="true" />
          <span>双主题金融终端 · 高密度等宽数值表格</span>
        </li>
        <li>
          <span class="portal-login__feature-dot" aria-hidden="true" />
          <span>实时监控预警与整改闭环工作流</span>
        </li>
        <li>
          <span class="portal-login__feature-dot" aria-hidden="true" />
          <span>可解释语义计算与异步导出下载中心</span>
        </li>
      </ul>
      <dl class="portal-login__metrics">
        <div class="portal-login__metric">
          <dt>业务域</dt>
          <dd class="fin-tabular-nums">7</dd>
        </div>
        <div class="portal-login__metric">
          <dt>核心页面</dt>
          <dd class="fin-tabular-nums">17</dd>
        </div>
        <div class="portal-login__metric">
          <dt>主题模式</dt>
          <dd>Light / Dark</dd>
        </div>
      </dl>
    </aside>

    <section class="portal-login__panel">
      <div class="portal-login__panel-actions">
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="login-theme-toggle"
          @click="toggleTheme"
        >
          {{ isDark ? '浅色模式' : '深色模式' }}
        </button>
      </div>
      <form class="portal-login__card" data-testid="login-form" @submit.prevent="handleSubmit">
        <div class="portal-login__card-head">
          <h2 class="portal-login__card-title">登录工作台</h2>
          <p class="portal-login__subtitle">请使用平台账号与图形验证码登录</p>
        </div>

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
    </section>
  </div>
</template>

<style scoped>
.portal-login {
  min-height: 100%;
  display: grid;
  grid-template-columns: minmax(320px, 1.05fr) minmax(360px, 0.95fr);
  align-items: stretch;
  padding: 0;
  background: var(--fin-bg);
}

.portal-login__hero {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
  padding: 48px 56px;
  background:
    radial-gradient(circle at 14% 16%, color-mix(in srgb, var(--fin-primary) 20%, transparent), transparent 46%),
    radial-gradient(circle at 86% 84%, color-mix(in srgb, var(--fin-success) 14%, transparent), transparent 42%),
    var(--fin-surface-muted);
  border-right: 1px solid var(--fin-border);
}

.portal-login__brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.portal-login__mark {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--fin-primary);
  color: #fff;
  font-size: 18px;
  font-weight: 700;
}

.portal-login__title {
  margin: 0;
  font-size: 22px;
  letter-spacing: 0.2px;
}

.portal-login__tagline {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.portal-login__lead {
  max-width: 520px;
  margin: 0;
  color: var(--fin-text-secondary);
  font-size: 13px;
  line-height: 22px;
}

.portal-login__features {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.portal-login__features li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.portal-login__feature-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--fin-primary);
  flex-shrink: 0;
}

.portal-login__metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin: 8px 0 0;
  max-width: 480px;
}

.portal-login__metric {
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.portal-login__metric dt {
  color: var(--fin-text-secondary);
  font-size: 11px;
}

.portal-login__metric dd {
  margin: 2px 0 0;
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.portal-login__panel {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 24px;
}

.portal-login__panel-actions {
  position: absolute;
  top: 18px;
  right: 20px;
}

.portal-login__card {
  width: 400px;
  max-width: 100%;
  padding: 26px 26px 22px;
  background: var(--fin-surface);
  border: 1px solid var(--fin-border);
  border-radius: 10px;
  box-shadow: var(--fin-shadow-md);
}

.portal-login__card-head {
  margin-bottom: 18px;
}

.portal-login__card-title {
  margin: 0;
  font-size: 18px;
}

.portal-login__subtitle {
  margin: 6px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

@media (max-width: 900px) {
  .portal-login {
    grid-template-columns: 1fr;
  }

  .portal-login__hero {
    padding: 28px 24px;
    border-right: none;
    border-bottom: 1px solid var(--fin-border);
  }
}
</style>
