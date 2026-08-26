<template>
  <div class="import-page">
    <!-- 顶部说明 -->
    <div class="hero">
      <div class="hero-text">
        <h2>导入浏览器收藏夹</h2>
        <p>支持 Chrome、Edge、Firefox、IE、Safari 等导出的 HTML 书签文件，以及 Firefox 的 JSON 备份。</p>
      </div>
      <div class="hero-steps">
        <div class="step"><span>1</span>浏览器导出收藏夹为 HTML</div>
        <div class="step"><span>2</span>上传文件并预览</div>
        <div class="step"><span>3</span>选择导入方式并确认</div>
      </div>
    </div>

    <!-- 如何导出 -->
    <div class="tips-card">
      <h3>如何从浏览器导出？</h3>
      <div class="tips-grid">
        <div class="tip">
          <div class="tip-name">Chrome / Edge</div>
          <div class="tip-body">右上角 ⋮ → 书签 → 书签管理器 → 右上角 ⋮ → 导出书签</div>
        </div>
        <div class="tip">
          <div class="tip-name">Firefox</div>
          <div class="tip-body">书签 → 管理书签 → 导入和备份 → 导出书签到 HTML<br/>（也支持「备份」生成的 JSON）</div>
        </div>
        <div class="tip">
          <div class="tip-name">IE / 旧版 Edge</div>
          <div class="tip-body">收藏夹 → 添加到收藏夹栏旁箭头 → 导入和导出 → 导出到文件</div>
        </div>
        <div class="tip">
          <div class="tip-name">Safari</div>
          <div class="tip-body">文件 → 导出书签… → 保存为 HTML</div>
        </div>
      </div>
    </div>

    <!-- 上传区 -->
    <div
      class="upload-zone"
      :class="{ dragover: dragging, 'has-file': !!fileName }"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
      @click="triggerFile"
    >
      <input ref="fileInput" type="file" accept=".html,.htm,.json" hidden @change="onFileChange" />
      <div class="upload-icon">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M12 16V4M12 4l-4 4M12 4l4 4" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M4 17v1a2 2 0 002 2h12a2 2 0 002-2v-1" stroke-linecap="round"/>
        </svg>
      </div>
      <div class="upload-title" v-if="!fileName">拖拽书签文件到此处，或点击选择</div>
      <div class="upload-title" v-else>{{ fileName }}</div>
      <div class="upload-sub">支持 .html / .htm / .json</div>
    </div>

    <!-- 解析结果 -->
    <div v-if="parseError" class="alert error">{{ parseError }}</div>
    <div v-if="stats.links > 0" class="result-panel">
      <div class="stats-row">
        <div class="stat"><div class="stat-num">{{ stats.folders }}</div><div class="stat-label">文件夹</div></div>
        <div class="stat"><div class="stat-num">{{ stats.links }}</div><div class="stat-label">书签链接</div></div>
        <div class="stat"><div class="stat-num">{{ stats.depth }}</div><div class="stat-label">最大层级</div></div>
      </div>

      <div class="options">
        <div class="option-block">
          <label class="option-title">导入方式</label>
          <div class="radio-group">
            <label class="radio">
              <input type="radio" v-model="mode" value="structure" />
              <span class="radio-ui"></span>
              <div>
                <strong>按文件夹结构导入</strong>
                <small>每个顶层文件夹 → 一个主菜单；其下子文件夹 → 子菜单</small>
              </div>
            </label>
            <label class="radio">
              <input type="radio" v-model="mode" value="flat" />
              <span class="radio-ui"></span>
              <div>
                <strong>全部导入到同一主菜单</strong>
                <small>忽略文件夹层级，所有链接平铺到一个栏目下</small>
              </div>
            </label>
          </div>
        </div>

        <div class="option-block" v-if="mode === 'flat'">
          <label class="option-title">目标主菜单</label>
          <div class="flat-targets">
            <select v-model="targetMenuId" class="select">
              <option :value="0">新建主菜单</option>
              <option v-for="m in menus" :key="m.id" :value="m.id">{{ m.name }}</option>
            </select>
            <input
              v-if="!targetMenuId"
              v-model="newMenuName"
              class="input"
              placeholder="新主菜单名称，如：导入的收藏"
            />
          </div>
        </div>

        <div class="option-block">
          <label class="check">
            <input type="checkbox" v-model="fetchIcons" />
            <span>导入时自动缓存网站图标到本地（更慢，但国内访问更稳定）</span>
          </label>
        </div>
      </div>

      <!-- 预览树 -->
      <div class="preview">
        <div class="preview-header">
          <h3>预览</h3>
          <button class="btn-text" type="button" @click="showPreview = !showPreview">
            {{ showPreview ? '收起' : '展开' }}
          </button>
        </div>
        <div v-show="showPreview" class="tree">
          <TreeNode v-for="(n, i) in tree" :key="i" :node="n" :depth="0" />
        </div>
      </div>

      <div class="actions">
        <button class="btn btn-primary" :disabled="importing" @click="doImport">
          {{ importing ? '导入中…' : `确认导入 ${stats.links} 条书签` }}
        </button>
        <button class="btn btn-ghost" type="button" :disabled="importing" @click="reset">重新选择文件</button>
      </div>

      <div v-if="resultMsg" :class="['alert', resultOk ? 'success' : 'error']">{{ resultMsg }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, defineComponent, h } from 'vue';
import { getMenus, importBookmarks, getErrorMessage } from '../../api';

/** 递归树节点展示 */
const TreeNode = defineComponent({
  name: 'TreeNode',
  props: { node: Object, depth: Number },
  setup(props) {
    return () => {
      const n = props.node;
      const depth = props.depth || 0;
      if (n.type === 'folder') {
        const kids = (n.children || []).map((c, i) =>
          h(TreeNode, { node: c, depth: depth + 1, key: i })
        );
        return h('div', { class: 'tree-folder', style: { paddingLeft: depth * 14 + 'px' } }, [
          h('div', { class: 'tree-row folder' }, [
            h('span', { class: 'ico' }, '📁'),
            h('span', { class: 'name' }, n.name || '未命名文件夹'),
            h('span', { class: 'count' }, `${countLinks(n)} 个链接`),
          ]),
          ...kids,
        ]);
      }
      return h('div', { class: 'tree-row link', style: { paddingLeft: depth * 14 + 8 + 'px' } }, [
        h('span', { class: 'ico' }, '🔗'),
        h('span', { class: 'name' }, n.title || n.url),
        h('span', { class: 'url' }, n.url),
      ]);
    };
  },
});

function countLinks(node) {
  if (!node) return 0;
  if (node.type === 'link') return 1;
  return (node.children || []).reduce((s, c) => s + countLinks(c), 0);
}

const fileInput = ref(null);
const fileName = ref('');
const dragging = ref(false);
const parseError = ref('');
const tree = ref([]);
const stats = ref({ folders: 0, links: 0, depth: 0 });
const mode = ref('structure');
const menus = ref([]);
const targetMenuId = ref(0);
const newMenuName = ref('导入的收藏');
const fetchIcons = ref(false);
const showPreview = ref(true);
const importing = ref(false);
const resultMsg = ref('');
const resultOk = ref(false);

onMounted(async () => {
  try {
    const res = await getMenus();
    menus.value = Array.isArray(res.data) ? res.data : res.data?.data || [];
  } catch {
    menus.value = [];
  }
});

function triggerFile() {
  fileInput.value?.click();
}

function onDrop(e) {
  dragging.value = false;
  const f = e.dataTransfer?.files?.[0];
  if (f) handleFile(f);
}

function onFileChange(e) {
  const f = e.target.files?.[0];
  if (f) handleFile(f);
  e.target.value = '';
}

async function handleFile(file) {
  parseError.value = '';
  resultMsg.value = '';
  fileName.value = file.name;
  const text = await file.text();
  try {
    let parsed;
    if (/\.json$/i.test(file.name) || text.trim().startsWith('{') || text.trim().startsWith('[')) {
      parsed = parseFirefoxJson(text);
    } else {
      parsed = parseNetscapeHtml(text);
    }
    tree.value = parsed;
    const s = { folders: 0, links: 0, depth: 0 };
    walkStats(parsed, 0, s);
    stats.value = s;
    if (s.links === 0) parseError.value = '文件中没有解析到有效书签链接，请确认导出格式正确。';
  } catch (err) {
    tree.value = [];
    stats.value = { folders: 0, links: 0, depth: 0 };
    parseError.value = '解析失败：' + (err.message || '文件格式无法识别');
  }
}

function walkStats(list, depth, s) {
  if (!Array.isArray(list)) return;
  s.depth = Math.max(s.depth, depth);
  for (const n of list) {
    if (n.type === 'folder') {
      s.folders++;
      walkStats(n.children || [], depth + 1, s);
    } else if (n.type === 'link') {
      s.links++;
    }
  }
}

/** Netscape Bookmark HTML（Chrome/Edge/Firefox/IE/Safari 通用） */
function parseNetscapeHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // 找顶层 DL
  const rootDl = doc.querySelector('dl') || doc.body;
  return parseDl(rootDl);
}

function parseDl(dl) {
  const items = [];
  if (!dl) return items;
  // 遍历直接子节点中的 DT
  const children = Array.from(dl.children || []);
  for (let i = 0; i < children.length; i++) {
    const el = children[i];
    if (el.tagName !== 'DT') continue;
    const h3 = el.querySelector(':scope > h3');
    const a = el.querySelector(':scope > a');
    if (h3) {
      // 文件夹：下一个兄弟可能是 DL，或 H3 后的 DL 在 DT 内
      let subDl = el.querySelector(':scope > dl');
      if (!subDl) {
        const next = children[i + 1];
        if (next && next.tagName === 'DL') subDl = next;
      }
      items.push({
        type: 'folder',
        name: (h3.textContent || '').trim() || '未命名文件夹',
        children: subDl ? parseDl(subDl) : [],
      });
    } else if (a) {
      const href = a.getAttribute('href') || '';
      if (/^javascript:/i.test(href) || !href) continue;
      items.push({
        type: 'link',
        title: (a.textContent || '').trim() || href,
        url: href,
      });
    }
  }
  return items;
}

/** Firefox JSON 备份 */
function parseFirefoxJson(text) {
  const data = JSON.parse(text);
  function convert(node) {
    if (!node) return null;
    // Firefox: type "text/x-moz-place-container" = folder, "text/x-moz-place" = bookmark
    const t = node.type || '';
    if (t.includes('container') || node.children) {
      const children = (node.children || []).map(convert).filter(Boolean);
      // 跳过空的系统根下特殊项时仍保留有内容的
      return {
        type: 'folder',
        name: node.title || '未命名',
        children,
      };
    }
    if (node.uri || node.url) {
      const url = node.uri || node.url;
      if (/^place:/i.test(url) || /^javascript:/i.test(url)) return null;
      return { type: 'link', title: node.title || url, url };
    }
    return null;
  }
  // 根可能是对象或数组
  if (Array.isArray(data)) {
    return data.map(convert).filter(Boolean);
  }
  const root = convert(data);
  // 展开根下 children 作为顶层，避免多一层 “根”
  if (root && root.type === 'folder' && root.children?.length) {
    return root.children;
  }
  return root ? [root] : [];
}

async function doImport() {
  if (!tree.value.length || stats.value.links === 0) return;
  importing.value = true;
  resultMsg.value = '';
  try {
    const payload = {
      mode: mode.value,
      items: tree.value,
      fetch_icons: fetchIcons.value,
    };
    if (mode.value === 'flat') {
      if (targetMenuId.value) payload.menu_id = targetMenuId.value;
      else payload.menu_name = newMenuName.value.trim() || '导入的收藏';
    }
    const res = await importBookmarks(payload);
    const d = res.data || {};
    resultOk.value = true;
    resultMsg.value = `导入完成：主菜单 +${d.menusCreated || 0}，子菜单 +${d.subMenusCreated || 0}，卡片 +${d.cardsCreated || 0}` +
      (d.iconsCached ? `，缓存图标 ${d.iconsCached}` : '') +
      (d.errors?.length ? `；部分失败 ${d.errors.length} 条` : '');
  } catch (e) {
    resultOk.value = false;
    resultMsg.value = getErrorMessage(e, '导入失败');
  } finally {
    importing.value = false;
  }
}

function reset() {
  fileName.value = '';
  tree.value = [];
  stats.value = { folders: 0, links: 0, depth: 0 };
  parseError.value = '';
  resultMsg.value = '';
}
</script>

<style scoped>
.import-page {
  max-width: 960px;
  width: 94%;
  margin: 0 auto;
  padding-bottom: 48px;
}

.hero {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 16px;
  padding: 28px 32px;
  color: #fff;
  margin-bottom: 20px;
  box-shadow: 0 8px 28px rgba(102, 126, 234, 0.28);
}
.hero-text h2 {
  margin: 0 0 8px;
  font-size: 1.45rem;
  font-weight: 700;
}
.hero-text p {
  margin: 0;
  opacity: 0.92;
  font-size: 0.95rem;
  line-height: 1.5;
}
.hero-steps {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 18px;
}
.step {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(255, 255, 255, 0.15);
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 0.85rem;
}
.step span {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fff;
  color: #667eea;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.8rem;
}

.tips-card {
  background: #fff;
  border-radius: 14px;
  padding: 20px 24px;
  margin-bottom: 20px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);
}
.tips-card h3 {
  margin: 0 0 14px;
  font-size: 1.05rem;
  color: #1e293b;
}
.tips-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}
.tip {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 14px;
}
.tip-name {
  font-weight: 600;
  color: #4f46e5;
  margin-bottom: 6px;
  font-size: 0.95rem;
}
.tip-body {
  font-size: 0.82rem;
  color: #64748b;
  line-height: 1.45;
}

.upload-zone {
  border: 2px dashed #c7d2fe;
  border-radius: 16px;
  background: #f5f3ff;
  padding: 40px 20px;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s;
  margin-bottom: 20px;
}
.upload-zone:hover,
.upload-zone.dragover {
  border-color: #667eea;
  background: #eef2ff;
}
.upload-zone.has-file {
  border-style: solid;
  border-color: #a5b4fc;
}
.upload-icon {
  color: #667eea;
  margin-bottom: 10px;
}
.upload-title {
  font-size: 1.05rem;
  font-weight: 600;
  color: #312e81;
  margin-bottom: 4px;
  word-break: break-all;
}
.upload-sub {
  font-size: 0.85rem;
  color: #64748b;
}

.alert {
  padding: 12px 16px;
  border-radius: 10px;
  margin-bottom: 16px;
  font-size: 0.95rem;
}
.alert.error {
  background: #fef2f2;
  color: #b91c1c;
  border: 1px solid #fecaca;
}
.alert.success {
  background: #ecfdf5;
  color: #047857;
  border: 1px solid #a7f3d0;
}

.result-panel {
  background: #fff;
  border-radius: 14px;
  padding: 24px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);
}

.stats-row {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}
.stat {
  flex: 1;
  min-width: 100px;
  background: linear-gradient(135deg, #f8fafc, #eef2ff);
  border-radius: 12px;
  padding: 14px;
  text-align: center;
  border: 1px solid #e2e8f0;
}
.stat-num {
  font-size: 1.6rem;
  font-weight: 700;
  color: #4f46e5;
}
.stat-label {
  font-size: 0.85rem;
  color: #64748b;
  margin-top: 2px;
}

.options {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 20px;
}
.option-title {
  display: block;
  font-weight: 600;
  color: #334155;
  margin-bottom: 8px;
  font-size: 0.95rem;
}
.radio-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.radio {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 14px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.radio:has(input:checked) {
  border-color: #667eea;
  background: #f5f3ff;
}
.radio input {
  margin-top: 4px;
  accent-color: #667eea;
}
.radio strong {
  display: block;
  color: #1e293b;
  font-size: 0.95rem;
}
.radio small {
  color: #64748b;
  font-size: 0.8rem;
  line-height: 1.4;
}
.flat-targets {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.select,
.input {
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 0.95rem;
  min-width: 180px;
  background: #fff;
}
.input {
  flex: 1;
  min-width: 200px;
}
.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9rem;
  color: #475569;
  cursor: pointer;
}
.check input {
  accent-color: #667eea;
}

.preview {
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  margin-bottom: 20px;
  overflow: hidden;
}
.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}
.preview-header h3 {
  margin: 0;
  font-size: 0.95rem;
  color: #334155;
}
.btn-text {
  background: none;
  border: none;
  color: #667eea;
  cursor: pointer;
  font-size: 0.9rem;
}
.tree {
  max-height: 320px;
  overflow: auto;
  padding: 10px 12px 14px;
  font-size: 0.88rem;
}
.tree-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  color: #334155;
}
.tree-row .name {
  font-weight: 500;
  max-width: 40%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tree-row .url {
  color: #94a3b8;
  font-size: 0.8rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.tree-row .count {
  color: #94a3b8;
  font-size: 0.78rem;
  margin-left: auto;
}
.tree-row.folder .name {
  color: #4338ca;
}

.actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: center;
}
.btn {
  border: none;
  border-radius: 10px;
  padding: 12px 22px;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s;
}
.btn-primary {
  background: linear-gradient(135deg, #667eea, #764ba2);
  color: #fff;
  box-shadow: 0 4px 14px rgba(102, 126, 234, 0.35);
}
.btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
}
.btn-primary:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}
.btn-ghost {
  background: #f1f5f9;
  color: #475569;
}
.btn-ghost:hover:not(:disabled) {
  background: #e2e8f0;
}

@media (max-width: 640px) {
  .hero {
    padding: 20px;
  }
  .flat-targets {
    flex-direction: column;
  }
  .select,
  .input {
    width: 100%;
    min-width: 0;
  }
}
</style>
