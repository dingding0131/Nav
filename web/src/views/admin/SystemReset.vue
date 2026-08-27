<template>
  <div class="reset-page">
    <div class="danger-banner">
      <div class="danger-icon">⚠</div>
      <div>
        <h2>危险操作 · 恢复出厂设置</h2>
        <p>此操作会清空本站业务数据，且<strong>不可撤销</strong>。请仔细阅读后再操作。</p>
      </div>
    </div>

    <div class="card">
      <h3>将会清除</h3>
      <ul class="will-list">
        <li>全部主菜单 / 子菜单（栏目）</li>
        <li>全部网站卡片</li>
        <li>广告与友情链接</li>
        <li>已上传的图片 / 缓存图标等文件</li>
      </ul>

      <h3 class="safe">不会改动</h3>
      <ul class="safe-list">
        <li>管理员账号与密码（含 Cloudflare KV 中的设置）</li>
        <li>登录状态与 JWT 密钥</li>
      </ul>
    </div>

    <div class="card confirm-card">
      <p class="hint">请在下方输入大写英文 <code>RESET</code> 以确认你了解风险：</p>
      <input
        v-model="confirmText"
        class="confirm-input"
        type="text"
        placeholder="请输入 RESET"
        autocomplete="off"
        spellcheck="false"
      />
      <button
        class="btn-danger"
        type="button"
        :disabled="confirmText !== 'RESET' || loading"
        @click="showModal = true"
      >
        {{ loading ? '正在还原…' : '确认恢复出厂设置' }}
      </button>
    </div>

    <!-- 二次确认弹窗 -->
    <div v-if="showModal" class="modal-mask" @click.self="showModal = false">
      <div class="modal">
        <h3>最后确认</h3>
        <p>
          确定要<strong>清空所有栏目与网站数据</strong>吗？<br />
          此操作<strong>无法恢复</strong>，管理员账号密码不会被修改。
        </p>
        <div class="modal-actions">
          <button type="button" class="btn-ghost" :disabled="loading" @click="showModal = false">取消</button>
          <button type="button" class="btn-danger" :disabled="loading" @click="doReset">
            {{ loading ? '处理中…' : '我已了解风险，立即还原' }}
          </button>
        </div>
      </div>
    </div>

    <p v-if="message" :class="['msg', ok ? 'ok' : 'err']">{{ message }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { factoryReset, getErrorMessage } from '../../api';

const confirmText = ref('');
const showModal = ref(false);
const loading = ref(false);
const message = ref('');
const ok = ref(false);

async function doReset() {
  if (confirmText.value !== 'RESET') return;
  loading.value = true;
  message.value = '';
  try {
    const res = await factoryReset({ confirm: 'RESET' });
    ok.value = true;
    message.value = res.data?.message || '已恢复出厂设置';
    showModal.value = false;
    confirmText.value = '';
  } catch (e) {
    ok.value = false;
    message.value = getErrorMessage(e, '还原失败');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.reset-page {
  max-width: 720px;
  margin: 0 auto;
  padding: 8px 4px 40px;
}

.danger-banner {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  padding: 18px 20px;
  border-radius: 14px;
  background: linear-gradient(135deg, #7f1d1d, #b91c1c);
  color: #fff;
  margin-bottom: 18px;
  box-shadow: 0 8px 24px rgba(185, 28, 28, 0.35);
}
.danger-icon {
  font-size: 1.8rem;
  line-height: 1;
  flex-shrink: 0;
}
.danger-banner h2 {
  margin: 0 0 6px;
  font-size: 1.15rem;
  font-weight: 700;
}
.danger-banner p {
  margin: 0;
  opacity: 0.95;
  font-size: 0.92rem;
  line-height: 1.5;
}

.card {
  background: #fff;
  border-radius: 12px;
  padding: 18px 20px;
  margin-bottom: 16px;
  border: 1px solid #e2e8f0;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);
}
.card h3 {
  margin: 0 0 10px;
  font-size: 1rem;
  color: #b91c1c;
}
.card h3.safe {
  color: #047857;
  margin-top: 16px;
}
.will-list,
.safe-list {
  margin: 0;
  padding-left: 1.2rem;
  color: #334155;
  line-height: 1.7;
  font-size: 0.95rem;
}
.safe-list {
  color: #065f46;
}

.confirm-card .hint {
  margin: 0 0 12px;
  color: #475569;
  font-size: 0.95rem;
}
.confirm-card code {
  background: #fef2f2;
  color: #b91c1c;
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 700;
  letter-spacing: 0.05em;
}
.confirm-input {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px;
  border: 2px solid #fecaca;
  border-radius: 10px;
  font-size: 1rem;
  margin-bottom: 14px;
  letter-spacing: 0.08em;
}
.confirm-input:focus {
  outline: none;
  border-color: #ef4444;
  box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.15);
}

.btn-danger {
  width: 100%;
  border: none;
  border-radius: 10px;
  padding: 14px 18px;
  font-size: 1rem;
  font-weight: 700;
  color: #fff;
  background: #dc2626;
  cursor: pointer;
  transition: background 0.15s, opacity 0.15s;
}
.btn-danger:hover:not(:disabled) {
  background: #b91c1c;
}
.btn-danger:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}
.modal {
  background: #fff;
  border-radius: 14px;
  padding: 24px;
  max-width: 420px;
  width: 100%;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
}
.modal h3 {
  margin: 0 0 12px;
  color: #b91c1c;
  font-size: 1.15rem;
}
.modal p {
  margin: 0 0 20px;
  color: #334155;
  line-height: 1.6;
  font-size: 0.95rem;
}
.modal-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  flex-wrap: wrap;
}
.btn-ghost {
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  color: #475569;
  border-radius: 8px;
  padding: 10px 16px;
  cursor: pointer;
  font-weight: 600;
}
.modal .btn-danger {
  width: auto;
  padding: 10px 16px;
  font-size: 0.92rem;
}

.msg {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  font-size: 0.95rem;
}
.msg.ok {
  background: #ecfdf5;
  color: #047857;
  border: 1px solid #a7f3d0;
}
.msg.err {
  background: #fef2f2;
  color: #b91c1c;
  border: 1px solid #fecaca;
}
</style>
