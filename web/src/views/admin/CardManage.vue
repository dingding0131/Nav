<template>
  <div class="card-manage">
    <div class="card-header">
      <div class="header-content">
        <h2 class="page-title">管理网站导航卡片，支持主菜单和子菜单分类</h2>
      </div>
      <div class="card-add">
        <select v-model="selectedMenuId" class="input narrow" @change="onMenuChange">
          <option v-for="menu in menus" :value="menu.id" :key="menu.id">{{ menu.name }}</option>
        </select>
        <select v-model="selectedSubMenuId" class="input narrow" @change="onSubMenuChange">
          <option value="">主菜单</option>
          <option v-for="subMenu in currentSubMenus" :value="subMenu.id" :key="subMenu.id">{{ subMenu.name }}</option>
        </select>
        <input v-model="newCardTitle" placeholder="卡片标题" class="input narrow" />
        <input v-model="newCardUrl" placeholder="卡片链接" class="input wide" @blur="onUrlBlur" />
        <input v-model="newCardLogo" placeholder="logo自动获取，可改" class="input wide" />
        <img v-if="logoPreview" :src="logoPreview" class="logo-preview" alt="logo预览" @error="logoPreviewFailed = true" />
        <button class="btn" @click="addCard">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          添加卡片
        </button>
      </div>
      <p v-if="statusMsg" :class="['status-message', statusType]" style="text-align:center;margin:8px 0;">{{ statusMsg }}</p>
      <div class="toolbar-row">
        <button class="btn btn-outline" type="button" :disabled="refreshing" @click="refreshAllFavicons">
          {{ refreshing ? '正在缓存图标…' : '一键缓存全部图标到本地' }}
        </button>
        <span class="toolbar-hint">添加时会自动缓存；旧数据可点此补全（国内可显示）</span>
      </div>
    </div>
    <div class="card-card">
      <table class="card-table">
        <thead>
          <tr>
            <th class="col-title">标题</th>
            <th class="col-url">网址</th>
            <th class="col-logo">图标 / Logo</th>
            <th class="col-desc">描述</th>
            <th class="col-order">排序</th>
            <th class="col-action">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="card in cards" :key="card.id">
            <td class="col-title"><input v-model="card.title" @blur="updateCard(card)" class="table-input" /></td>
            <td class="col-url"><input v-model="card.url" @blur="updateCard(card)" class="table-input" /></td>
            <td class="col-logo">
              <div class="logo-cell">
                <div class="logo-thumb-wrap">
                  <img :src="cardLogoSrc(card)" class="logo-thumb" alt="" @error="onThumbError($event, card)" />
                </div>
                <div class="logo-fields">
                  <input v-model="card.logo_url" @blur="updateCard(card)" class="table-input" placeholder="外链 Logo（可选，可改）" />
                  <span class="logo-local" v-if="card.custom_logo_path">已缓存本地</span>
                  <span class="logo-local muted" v-else>未缓存</span>
                </div>
              </div>
            </td>
            <td class="col-desc"><input v-model="card.desc" @blur="updateCard(card)" class="table-input" placeholder="描述（可选）" /></td>
            <td class="col-order"><input v-model.number="card.order" type="number" @blur="updateCard(card)" class="table-input order-input" /></td>
            <td class="col-action">
              <button class="btn btn-danger btn-icon" @click="deleteCard(card.id)" title="删除">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                  <path d="M10 11v6M14 11v6"/>
                </svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch, computed } from 'vue';
import { 
  getMenus, 
  getCards, 
  addCard as apiAddCard, 
  updateCard as apiUpdateCard, 
  deleteCard as apiDeleteCard,
  getErrorMessage,
  refreshFavicons
} from '../../api';

const menus = ref([]);
const cards = ref([]);
const selectedMenuId = ref();
const selectedSubMenuId = ref('');
const newCardTitle = ref('');
const newCardUrl = ref('');
const newCardLogo = ref('');
const logoPreview = ref('');
const logoPreviewFailed = ref(false);
const statusMsg = ref('');
const statusType = ref('success');
const refreshing = ref(false);

/** Google 免费 favicon API */
function autoLogoFromUrl(siteUrl) {
  try {
    let u = siteUrl.trim();
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    const host = new URL(u).hostname;
    if (!host) return '';
    // 国内可访问的 DuckDuckGo 图标服务优先
    return `https://icons.duckduckgo.com/ip3/${host}.ico`;
  } catch {
    return '';
  }
}

function onUrlBlur() {
  if (!newCardUrl.value.trim()) return;
  // 没填 logo 时自动填充
  if (!newCardLogo.value.trim()) {
    const logo = autoLogoFromUrl(newCardUrl.value);
    if (logo) {
      newCardLogo.value = logo;
      logoPreview.value = logo;
      logoPreviewFailed.value = false;
    }
  } else {
    logoPreview.value = newCardLogo.value;
  }
  // 网址补全协议
  let u = newCardUrl.value.trim();
  if (u && !/^https?:\/\//i.test(u)) {
    newCardUrl.value = 'https://' + u;
  }
}

function cardLogoSrc(card) {
  if (card.custom_logo_path) return '/uploads/' + card.custom_logo_path;
  if (card.logo_url) return card.logo_url;
  return autoLogoFromUrl(card.url) || '/default-favicon.png';
}

function onThumbError(e, card) {
  const img = e.target;
  const step = Number(img.dataset.fb || '0');
  if (step === 0 && card.custom_logo_path) {
    // 本地失败再试外链
    if (card.logo_url) {
      img.dataset.fb = '1';
      img.src = card.logo_url;
      return;
    }
  }
  if (step <= 1) {
    const g = autoLogoFromUrl(card.url);
    if (g && img.src !== g) {
      img.dataset.fb = '2';
      img.src = g;
      return;
    }
  }
  img.src = '/default-favicon.png';
}

async function refreshAllFavicons() {
  if (refreshing.value) return;
  if (!confirm('将为尚未缓存图标的卡片拉取图标并保存到本地（可能需要几十秒），确定？')) return;
  refreshing.value = true;
  try {
    const res = await refreshFavicons('all');
    const d = res.data || {};
    showMsg(`缓存完成：成功 ${d.updated || 0}，失败 ${d.failed || 0}`);
    await loadCards();
  } catch (e) {
    showMsg(getErrorMessage(e, '缓存图标失败'), 'error');
  } finally {
    refreshing.value = false;
  }
}

const currentSubMenus = computed(() => {
  if (!selectedMenuId.value) return [];
  const menu = menus.value.find(m => m.id === selectedMenuId.value);
  return menu?.subMenus || [];
});

function showMsg(text, type = 'success') {
  statusMsg.value = text;
  statusType.value = type;
  setTimeout(() => { statusMsg.value = ''; }, 3000);
}

onMounted(async () => {
  try {
    const res = await getMenus();
    const list = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    menus.value = list;
    if (menus.value.length) {
      selectedMenuId.value = menus.value[0].id;
      selectedSubMenuId.value = '';
    }
  } catch (e) {
    showMsg(getErrorMessage(e, '加载菜单失败'), 'error');
  }
});

watch(selectedMenuId, () => {
  selectedSubMenuId.value = '';
  loadCards();
});

watch(selectedSubMenuId, loadCards);

function onMenuChange() {
  selectedSubMenuId.value = '';
}

function onSubMenuChange() {
  loadCards();
}

async function loadCards() {
  if (!selectedMenuId.value) return;
  try {
    const res = await getCards(selectedMenuId.value, selectedSubMenuId.value || null);
    cards.value = Array.isArray(res.data) ? res.data : [];
  } catch (e) {
    showMsg(getErrorMessage(e, '加载卡片失败'), 'error');
  }
}

async function addCard() {
  if (!newCardTitle.value || !newCardUrl.value) {
    showMsg('请填写卡片标题和链接', 'error');
    return;
  }
  try {
    let url = newCardUrl.value.trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

    // 未填 logo 时自动用 Google favicon
    let logo = (newCardLogo.value || '').trim();
    if (!logo) logo = autoLogoFromUrl(url);

    const maxOrder = cards.value.length
      ? Math.max(...cards.value.map(c => Number(c.order) || 0))
      : 0;
    await apiAddCard({ 
      menu_id: selectedMenuId.value, 
      sub_menu_id: selectedSubMenuId.value || null,
      title: newCardTitle.value.trim(), 
      url, 
      logo_url: logo || null,
      order: maxOrder + 1
    });
    newCardTitle.value = '';
    newCardUrl.value = '';
    newCardLogo.value = '';
    logoPreview.value = '';
    showMsg('卡片添加成功（已自动获取图标）');
    await loadCards();
  } catch (e) {
    showMsg(getErrorMessage(e, '添加卡片失败'), 'error');
  }
}

async function updateCard(card) {
  try {
    await apiUpdateCard(card.id, {
      menu_id: selectedMenuId.value,
      sub_menu_id: selectedSubMenuId.value || null,
      title: card.title,
      url: card.url,
      logo_url: card.logo_url,
      desc: card.desc,
      order: Number(card.order) || 0
    });
  } catch (e) {
    showMsg(getErrorMessage(e, '更新卡片失败'), 'error');
    await loadCards();
  }
}

async function deleteCard(id) {
  if (!confirm('确定删除该卡片？')) return;
  try {
    await apiDeleteCard(id);
    showMsg('卡片已删除');
    await loadCards();
  } catch (e) {
    showMsg(getErrorMessage(e, '删除卡片失败'), 'error');
  }
}
</script>

<style scoped>

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.toolbar-hint {
  font-size: 0.85rem;
  opacity: 0.9;
}
.btn-outline {
  background: rgba(255,255,255,0.15);
  color: #fff;
  border: 1px solid rgba(255,255,255,0.5);
  border-radius: 8px;
  padding: 8px 14px;
  cursor: pointer;
  font-size: 0.9rem;
}
.btn-outline:hover:not(:disabled) {
  background: rgba(255,255,255,0.28);
}
.btn-outline:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.card-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}
.card-table th {
  text-align: left;
  padding: 12px 10px;
  font-size: 0.85rem;
  color: #64748b;
  border-bottom: 1px solid #e2e8f0;
  background: #f8fafc;
}
.card-table td {
  padding: 10px;
  vertical-align: middle;
  border-bottom: 1px solid #f1f5f9;
}
.col-title { width: 14%; }
.col-url { width: 22%; }
.col-logo { width: 32%; }
.col-desc { width: 16%; }
.col-order { width: 8%; }
.col-action { width: 8%; text-align: center; }
.logo-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}
.logo-thumb-wrap {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 8px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.logo-thumb {
  width: 28px;
  height: 28px;
  object-fit: contain;
  margin: 0;
}
.logo-fields {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.logo-fields .table-input {
  width: 100%;
  box-sizing: border-box;
}
.logo-local {
  font-size: 0.75rem;
  color: #059669;
  font-weight: 500;
}
.logo-local.muted {
  color: #94a3b8;
  font-weight: 400;
}
.table-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 0.9rem;
}
.order-input {
  width: 100%;
  text-align: center;
}

.logo-preview {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  object-fit: contain;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  flex-shrink: 0;
}

.card-manage {
  max-width: 1200px;
  width: 95%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.card-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 16px;
  padding: 24px;
  margin-bottom: 20px;
  color: white;
  box-shadow: 0 8px 32px rgba(102, 126, 234, 0.3);
  width: 95%;
  text-align: center;
}

.header-content {
  margin-bottom: 15px;
  text-align: center;
}

.page-title {
  font-size: 1.5rem;
  font-weight: 700;
  margin: 0 0 8px 0;
  letter-spacing: -0.5px;
}



.card-add {
  margin: 0 auto;
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
}

.card-card {
  background: white;
  border-radius: 16px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
  overflow: hidden;
  width: 100%;
}

.card-table {
  width: 100%;
  border-collapse: collapse;
  padding: 24px;
}

.card-table th,
.card-table td {
  padding: 8px 12px;
  text-align: left;
  border-bottom: 1px solid #e5e7eb;
}

.card-table th {
  background: #f9fafb;
  font-weight: 600;
  color: #374151;
}

/* 表格列宽度设置 */
.card-table th:nth-child(1), /* 标题列 */
.card-table td:nth-child(1) {
  width: 12%;
}

.card-table th:nth-child(2), /* 网址列 */
.card-table td:nth-child(2) {
  width: 25%;
}

.card-table th:nth-child(3), /* Logo链接列 */
.card-table td:nth-child(3) {
  width: 25%;
}

.card-table th:nth-child(4), /* 描述列 */
.card-table td:nth-child(4) {
  width: 15%;
}

.card-table th:nth-child(5), /* 排序列 */
.card-table td:nth-child(5) {
  width: 8%;
}

.card-table th:nth-child(6), /* 操作列 */
.card-table td:nth-child(6) {
  width: 15%;
  text-align: center;
}

.input {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #d0d7e2;
  background: #fff;
  color: #222;
  font-size: 0.9rem;
  transition: all 0.2s ease;
}

/* 窄输入框 - 主菜单、子菜单、卡片标题 */
.input.narrow {
  width: 140px;
}

/* 中等输入框 - 添加卡片按钮 */
.input.medium {
  width: 140px;
}

/* 宽输入框 - 卡片链接、logo链接 */
.input.wide {
  width: 200px;
}

/* 表格内输入框 */
.table-input {
  width: 100%;
  padding: 8px 4px;
  border-radius: 6px;
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #222;
  font-size: 0.85rem;
  transition: all 0.2s ease;
}

.table-input:focus {
  outline: none;
  border-color: #399dff;
  box-shadow: 0 0 0 2px rgba(57, 157, 255, 0.1);
}

.input:focus {
  outline: none;
  border-color: #399dff;
  box-shadow: 0 0 0 3px rgba(57, 157, 255, 0.1);
}

.order-input {
  width: 60px;
}

.btn {
  padding: 10px 8px;
  border: none;
  border-radius: 8px;
  background: #399dff;
  color: white;
  cursor: pointer;
  font-weight: 500;
  font-size: 0.9rem;
  transition: all 0.2s;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn-icon {
  width: 32px;
  height: 32px;
  padding: 0;
  justify-content: center;
  border-radius: 6px;
}

.btn:hover {
  background: #2d7dd2;
  transform: translateY(-1px);
}

.btn-danger {
  background: #ef4444;
}

.btn-danger:hover {
  background: #dc2626;
}

@media (max-width: 768px) {
  .card-manage {
    width: 94%;
    padding: 16px;
  }
  
  .card-card {
    padding: 16px 12px;
  }
  
  .card-add {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
  
  .input.narrow,
  .input.medium,
  .input.wide {
    width: 100%;
  }
  
  .order-input {
    width: 60px;
  }
  
  /* 移动端表格列宽度调整 */
  .card-table th:nth-child(1),
  .card-table td:nth-child(1),
  .card-table th:nth-child(2),
  .card-table td:nth-child(2),
  .card-table th:nth-child(3),
  .card-table td:nth-child(3),
  .card-table th:nth-child(4),
  .card-table td:nth-child(4),
  .card-table th:nth-child(5),
  .card-table td:nth-child(5),
  .card-table th:nth-child(6),
  .card-table td:nth-child(6) {
    width: auto;
  }
}
</style> 