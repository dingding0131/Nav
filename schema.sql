-- ============================================================
-- Nav-Item for Cloudflare Pages + D1 + KV
-- 数据库初始化脚本
-- 使用方法：登录 Cloudflare Dashboard -> 存储和数据库 -> D1 SQL 数据库
-- -> 选择你创建的数据库 -> 控制台(Console) -> 粘贴本文件全部内容 -> 执行
-- ============================================================

-- 主菜单表
CREATE TABLE IF NOT EXISTS menus (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  "order" INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_menus_order ON menus("order");

-- 子菜单表
CREATE TABLE IF NOT EXISTS sub_menus (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  "order" INTEGER DEFAULT 0,
  FOREIGN KEY(parent_id) REFERENCES menus(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sub_menus_parent_id ON sub_menus(parent_id);
CREATE INDEX IF NOT EXISTS idx_sub_menus_order ON sub_menus("order");

-- 卡片表
CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  menu_id INTEGER,
  sub_menu_id INTEGER,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  logo_url TEXT,
  custom_logo_path TEXT,
  "desc" TEXT,
  "order" INTEGER DEFAULT 0,
  FOREIGN KEY(menu_id) REFERENCES menus(id) ON DELETE CASCADE,
  FOREIGN KEY(sub_menu_id) REFERENCES sub_menus(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cards_menu_id ON cards(menu_id);
CREATE INDEX IF NOT EXISTS idx_cards_sub_menu_id ON cards(sub_menu_id);
CREATE INDEX IF NOT EXISTS idx_cards_order ON cards("order");

-- 用户表（管理员账号，密码使用 PBKDF2-SHA256 存储，不再使用 bcrypt）
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  last_login_time TEXT,
  last_login_ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

-- 广告表
CREATE TABLE IF NOT EXISTS ads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  position TEXT NOT NULL, -- left/right
  img TEXT NOT NULL,
  url TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ads_position ON ads(position);

-- 友情链接表
CREATE TABLE IF NOT EXISTS friends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  logo TEXT
);
CREATE INDEX IF NOT EXISTS idx_friends_title ON friends(title);

-- 上传的 Logo 图片表（以 base64 存储在 D1 中，无需额外绑定 R2）
CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT UNIQUE NOT NULL,
  mimetype TEXT,
  data TEXT NOT NULL,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_uploads_filename ON uploads(filename);

-- ============================================================
-- 初始数据（首次执行时插入，与原 nav-item 项目默认数据保持一致）
-- ============================================================

-- 默认管理员账号：用户名 admin，密码 123456（登录后请务必在"用户管理"中修改密码）
INSERT INTO users (username, password_hash, password_salt)
SELECT 'admin', '49cfcb7a3b68ddc64f6fd205b93f3ca6447d02494d56722cd2b56db7d3b47590', 'a67727dd850ff979650d7bb39c55a8ea'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = 'admin');

-- 默认主菜单
INSERT INTO menus (name, "order") SELECT 'Home', 1 WHERE NOT EXISTS (SELECT 1 FROM menus);
INSERT INTO menus (name, "order") SELECT 'Ai Stuff', 2 WHERE NOT EXISTS (SELECT 1 FROM menus WHERE name = 'Ai Stuff');
INSERT INTO menus (name, "order") SELECT 'Cloud', 3 WHERE NOT EXISTS (SELECT 1 FROM menus WHERE name = 'Cloud');
INSERT INTO menus (name, "order") SELECT 'Software', 4 WHERE NOT EXISTS (SELECT 1 FROM menus WHERE name = 'Software');
INSERT INTO menus (name, "order") SELECT 'Tools', 5 WHERE NOT EXISTS (SELECT 1 FROM menus WHERE name = 'Tools');
INSERT INTO menus (name, "order") SELECT 'Other', 6 WHERE NOT EXISTS (SELECT 1 FROM menus WHERE name = 'Other');

-- 默认子菜单
INSERT INTO sub_menus (parent_id, name, "order")
SELECT id, 'AI chat', 1 FROM menus WHERE name = 'Ai Stuff'
  AND NOT EXISTS (SELECT 1 FROM sub_menus WHERE name = 'AI chat');
INSERT INTO sub_menus (parent_id, name, "order")
SELECT id, 'AI tools', 2 FROM menus WHERE name = 'Ai Stuff'
  AND NOT EXISTS (SELECT 1 FROM sub_menus WHERE name = 'AI tools');
INSERT INTO sub_menus (parent_id, name, "order")
SELECT id, 'Dev Tools', 1 FROM menus WHERE name = 'Tools'
  AND NOT EXISTS (SELECT 1 FROM sub_menus WHERE name = 'Dev Tools');
INSERT INTO sub_menus (parent_id, name, "order")
SELECT id, 'Mac', 1 FROM menus WHERE name = 'Software'
  AND NOT EXISTS (SELECT 1 FROM sub_menus WHERE name = 'Mac');
INSERT INTO sub_menus (parent_id, name, "order")
SELECT id, 'iOS', 2 FROM menus WHERE name = 'Software'
  AND NOT EXISTS (SELECT 1 FROM sub_menus WHERE name = 'iOS');
INSERT INTO sub_menus (parent_id, name, "order")
SELECT id, 'Android', 3 FROM menus WHERE name = 'Software'
  AND NOT EXISTS (SELECT 1 FROM sub_menus WHERE name = 'Android');
INSERT INTO sub_menus (parent_id, name, "order")
SELECT id, 'Windows', 4 FROM menus WHERE name = 'Software'
  AND NOT EXISTS (SELECT 1 FROM sub_menus WHERE name = 'Windows');

-- 默认卡片：仅在 cards 表为空时整体插入，避免重复执行脚本时重复插入
INSERT INTO cards (menu_id, sub_menu_id, title, url, logo_url, "desc", "order")
SELECT m.id, NULL, v.title, v.url, v.logo_url, v."desc", v.ord
FROM (
  SELECT 'Home' AS menu, '域名检查' AS title, 'https://who.cx' AS url, '' AS logo_url, '域名可用性查询' AS "desc", 1 AS ord
  UNION ALL SELECT 'Home','域名比价','https://www.whois.com','','域名价格比较',2
  UNION ALL SELECT 'Home','NodeSeek','https://www.nodeseek.com','https://www.nodeseek.com/static/image/favicon/favicon-32x32.png','主机论坛',3
  UNION ALL SELECT 'Home','Linux do','https://linux.do','https://linux.do/uploads/default/optimized/3X/9/d/9dd49731091ce8656e94433a26a3ef36062b3994_2_32x32.png','新的理想型社区',4
  UNION ALL SELECT 'Home','在线音乐','https://music.eooce.com','https://p3.music.126.net/tBTNafgjNnTL1KlZMt7lVA==/18885211718935735.jpg','在线音乐',5
  UNION ALL SELECT 'Home','在线电影','https://libretv.eooce.com','https://img.icons8.com/color/240/cinema---v1.png','在线电影',6
  UNION ALL SELECT 'Home','免费接码','https://www.smsonline.cloud/zh','','免费接收短信验证码',7
  UNION ALL SELECT 'Home','订阅转换','https://sublink.eooce.com','https://img.icons8.com/color/96/link--v1.png','最好用的订阅转换工具',8
  UNION ALL SELECT 'Home','webssh','https://ssh.eooce.com','https://img.icons8.com/fluency/240/ssh.png','最好用的webssh终端管理工具',9
  UNION ALL SELECT 'Home','文件快递柜','https://filebox.nnuu.nyc.mn','https://img.icons8.com/nolan/256/document.png','文件输出分享',10
  UNION ALL SELECT 'Home','真实地址生成','https://address.nnuu.nyc.mn','https://static11.meiguodizhi.com/favicon.ico','基于当前ip生成真实的地址',11
  UNION ALL SELECT 'Ai Stuff','ChatGPT','https://chat.openai.com','https://cdn.oaistatic.com/assets/favicon-eex17e9e.ico','OpenAI官方AI对话',1
  UNION ALL SELECT 'Ai Stuff','Deepseek','https://www.deepseek.com','https://cdn.deepseek.com/chat/icon.png','Deepseek AI搜索',2
  UNION ALL SELECT 'Ai Stuff','Claude','https://claude.ai','https://img.icons8.com/fluency/240/claude-ai.png','Anthropic Claude AI',3
  UNION ALL SELECT 'Ai Stuff','Google Gemini','https://gemini.google.com','https://www.gstatic.com/lamda/images/gemini_sparkle_aurora_33f86dc0c0257da337c63.svg','Google Gemini大模型',4
  UNION ALL SELECT 'Ai Stuff','阿里千问','https://chat.qwenlm.ai','https://g.alicdn.com/qwenweb/qwen-ai-fe/0.0.11/favicon.ico','阿里云千问大模型',5
  UNION ALL SELECT 'Ai Stuff','Kimi','https://www.kimi.com','','月之暗面Moonshot AI',6
  UNION ALL SELECT 'Cloud','阿里云','https://www.aliyun.com','https://img.alicdn.com/tfs/TB1_ZXuNcfpK1RjSZFOXXa6nFXa-32-32.ico','阿里云官网',1
  UNION ALL SELECT 'Cloud','腾讯云','https://cloud.tencent.com','','腾讯云官网',2
  UNION ALL SELECT 'Cloud','甲骨文云','https://cloud.oracle.com','','Oracle Cloud',3
  UNION ALL SELECT 'Cloud','亚马逊云','https://aws.amazon.com','https://img.icons8.com/color/144/amazon-web-services.png','Amazon AWS',4
  UNION ALL SELECT 'Cloud','DigitalOcean','https://www.digitalocean.com','https://www.digitalocean.com/_next/static/media/apple-touch-icon.d7edaa01.png','DigitalOcean VPS',5
  UNION ALL SELECT 'Cloud','Vultr','https://www.vultr.com','','Vultr VPS',6
  UNION ALL SELECT 'Software','Hellowindows','https://hellowindows.cn','https://hellowindows.cn/logo-s.png','windows系统及office下载',1
  UNION ALL SELECT 'Software','奇迹秀','https://www.qijishow.com/down','https://www.qijishow.com/img/ico.ico','设计师的百宝箱',2
  UNION ALL SELECT 'Software','易破解','https://www.ypojie.com','https://www.ypojie.com/favicon.ico','精品windows软件',3
  UNION ALL SELECT 'Software','软件先锋','https://topcracked.com','https://cdn.mac89.com/win_macxf_node/static/favicon.ico','精品windows软件',4
  UNION ALL SELECT 'Software','Macwk','https://www.macwk.com','https://www.macwk.com/favicon-32x32.ico','精品Mac软件',5
  UNION ALL SELECT 'Software','Macsc','https://mac.macsc.com','https://cdn.mac89.com/macsc_node/static/favicon.ico','',6
  UNION ALL SELECT 'Tools','JSON工具','https://www.json.cn','https://img.icons8.com/nolan/128/json.png','JSON格式化/校验',1
  UNION ALL SELECT 'Tools','base64工具','https://www.qqxiuzi.cn/bianma/base64.htm','https://cdn.base64decode.org/assets/images/b64-180.webp','在线base64编码解码',2
  UNION ALL SELECT 'Tools','二维码生成','https://cli.im','https://img.icons8.com/fluency/96/qr-code.png','二维码生成工具',3
  UNION ALL SELECT 'Tools','JS混淆','https://obfuscator.io','https://img.icons8.com/color/240/javascript--v1.png','在线Javascript代码混淆',4
  UNION ALL SELECT 'Tools','Python混淆','https://freecodingtools.org/tools/obfuscator/python','https://img.icons8.com/color/240/python--v1.png','在线python代码混淆',5
  UNION ALL SELECT 'Tools','Remove.photos','https://remove.photos/zh-cn','https://img.icons8.com/doodle/192/picture.png','一键抠图',6
  UNION ALL SELECT 'Other','Gmail','https://mail.google.com','https://ssl.gstatic.com/ui/v1/icons/mail/rfr/gmail.ico','Google邮箱',1
  UNION ALL SELECT 'Other','Outlook','https://outlook.live.com','https://img.icons8.com/color/256/ms-outlook.png','微软Outlook邮箱',2
  UNION ALL SELECT 'Other','Proton Mail','https://account.proton.me','https://account.proton.me/assets/apple-touch-icon-120x120.png','安全加密邮箱',3
  UNION ALL SELECT 'Other','QQ邮箱','https://mail.qq.com','https://mail.qq.com/zh_CN/htmledition/images/favicon/qqmail_favicon_96h.png','腾讯QQ邮箱',4
  UNION ALL SELECT 'Other','雅虎邮箱','https://mail.yahoo.com','https://img.icons8.com/color/240/yahoo--v2.png','雅虎邮箱',5
  UNION ALL SELECT 'Other','10分钟临时邮箱','https://linshiyouxiang.net','https://linshiyouxiang.net/static/index/zh/images/favicon.ico','10分钟临时邮箱',6
) v
JOIN menus m ON m.name = v.menu
WHERE NOT EXISTS (SELECT 1 FROM cards);

-- 默认子菜单卡片（AI chat / AI tools / Dev Tools 下的示例卡片）
INSERT INTO cards (menu_id, sub_menu_id, title, url, logo_url, "desc", "order")
SELECT NULL, sm.id, v.title, v.url, v.logo_url, v."desc", v.ord
FROM (
  SELECT 'AI chat' AS sub, 'ChatGPT' AS title, 'https://chat.openai.com' AS url, 'https://cdn.oaistatic.com/assets/favicon-eex17e9e.ico' AS logo_url, 'OpenAI官方AI对话' AS "desc", 1 AS ord
  UNION ALL SELECT 'AI chat','Deepseek','https://www.deepseek.com','https://cdn.deepseek.com/chat/icon.png','Deepseek AI搜索',2
  UNION ALL SELECT 'AI tools','ChatGPT','https://chat.openai.com','https://cdn.oaistatic.com/assets/favicon-eex17e9e.ico','OpenAI官方AI对话',1
  UNION ALL SELECT 'AI tools','Deepseek','https://www.deepseek.com','https://cdn.deepseek.com/chat/icon.png','Deepseek AI搜索',2
  UNION ALL SELECT 'Dev Tools','Uiverse','https://uiverse.io/elements','https://img.icons8.com/fluency/96/web-design.png','CSS动画和设计元素',1
  UNION ALL SELECT 'Dev Tools','Icons8','https://igoutu.cn/icons','https://maxst.icons8.com/vue-static/landings/primary-landings/favs/icons8_fav_32×32.png','免费图标和设计资源',2
) v
JOIN sub_menus sm ON sm.name = v.sub
WHERE NOT EXISTS (SELECT 1 FROM cards WHERE sub_menu_id IS NOT NULL);

-- 默认友情链接
INSERT INTO friends (title, url, logo)
SELECT 'Noodseek图床', 'https://www.nodeimage.com', 'https://www.nodeseek.com/static/image/favicon/favicon-32x32.png'
WHERE NOT EXISTS (SELECT 1 FROM friends);
INSERT INTO friends (title, url, logo)
SELECT 'Font Awesome', 'https://fontawesome.com', 'https://fontawesome.com/favicon.ico'
WHERE NOT EXISTS (SELECT 1 FROM friends WHERE title = 'Font Awesome');
