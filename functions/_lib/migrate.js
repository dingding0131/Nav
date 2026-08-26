/**
 * 自动初始化 D1 表结构（首次访问时执行，无需在控制台粘贴 schema.sql）
 * 使用内存锁 + KV 标记，避免并发重复执行。
 */

import { hashPassword } from './crypto.js';

const SCHEMA_VERSION = '2';

const DDL = [
  `CREATE TABLE IF NOT EXISTS menus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    "order" INTEGER DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_menus_order ON menus("order")`,

  `CREATE TABLE IF NOT EXISTS sub_menus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    "order" INTEGER DEFAULT 0,
    FOREIGN KEY(parent_id) REFERENCES menus(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sub_menus_parent_id ON sub_menus(parent_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sub_menus_order ON sub_menus("order")`,

  `CREATE TABLE IF NOT EXISTS cards (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cards_menu_id ON cards(menu_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_sub_menu_id ON cards(sub_menu_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_order ON cards("order")`,

  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    last_login_time TEXT,
    last_login_ip TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)`,

  `CREATE TABLE IF NOT EXISTS ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    position TEXT NOT NULL,
    img TEXT NOT NULL,
    url TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ads_position ON ads(position)`,

  `CREATE TABLE IF NOT EXISTS friends (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    logo TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_friends_title ON friends(title)`,

  `CREATE TABLE IF NOT EXISTS uploads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT UNIQUE NOT NULL,
    mimetype TEXT,
    data TEXT NOT NULL,
    created_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_uploads_filename ON uploads(filename)`,
];

// 进程内缓存，同一 isolate 只跑一次
let migratedInIsolate = false;

/**
 * 确保表已创建；可选写入默认管理员。
 * 安全可重复调用。
 */
export async function ensureSchema(env) {
  if (!env?.NAV_DB) return { ok: false, reason: 'no_db' };
  if (migratedInIsolate) return { ok: true, cached: true };

  // 用 KV 记录 schema 版本，已初始化则跳过
  if (env.NAV_KV || env.KV) {
    try {
      const ver = await (env.NAV_KV || env.KV).get('schema_version');
      if (ver === SCHEMA_VERSION) {
        // 快速探测表是否真的存在
        try {
          await env.NAV_DB.prepare('SELECT 1 FROM users LIMIT 1').first();
          migratedInIsolate = true;
          return { ok: true, cached: true };
        } catch {
          // 表丢了，继续重建
        }
      }
    } catch {
      // KV 读失败则继续尝试建表
    }
  }

  try {
    for (const sql of DDL) {
      await env.NAV_DB.prepare(sql).run();
    }

    // 若 users 为空，写入默认管理员 admin / 123456
    const countRow = await env.NAV_DB.prepare('SELECT COUNT(*) AS c FROM users').first();
    if (!countRow || Number(countRow.c) === 0) {
      // 优先用环境变量或 KV 里的账号
      let username = (env.ADMIN_USERNAME || 'admin').toString().trim();
      let password = (env.ADMIN_PASSWORD || '123456').toString().trim();
      if (env.NAV_KV || env.KV) {
        const ku = await (env.NAV_KV || env.KV).get('admin_username');
        const kp = await (env.NAV_KV || env.KV).get('admin_password');
        if (ku) username = String(ku).trim();
        if (kp) password = String(kp).trim();
      }
      const { hash, salt } = await hashPassword(password);
      await env.NAV_DB.prepare(
        'INSERT INTO users (username, password_hash, password_salt) VALUES (?, ?, ?)'
      )
        .bind(username, hash, salt)
        .run();
    }

    if (env.NAV_KV || env.KV) {
      try {
        await (env.NAV_KV || env.KV).put('schema_version', SCHEMA_VERSION);
      } catch {
        /* ignore */
      }
    }

    migratedInIsolate = true;
    return { ok: true };
  } catch (e) {
    // schema init failed
    return { ok: false, reason: e.message || String(e) };
  }
}
