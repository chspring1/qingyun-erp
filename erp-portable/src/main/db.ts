import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_CONFIG, DOC_TYPES, type AppConfig, type NumberRule } from '../shared/config'

let db: DatabaseSync
let dataDir = ''
export let dbPath = ''
let txDepth = 0

function begin() { if (txDepth++ === 0) db.exec('BEGIN') }
function commit() { if (--txDepth === 0) db.exec('COMMIT') }
function rollback() { txDepth = 0; db.exec('ROLLBACK') }

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  display_name TEXT,
  role TEXT DEFAULT 'admin',
  active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'customer',
  contact TEXT, phone TEXT, address TEXT, tax_no TEXT,
  level TEXT DEFAULT '普通',
  enabled INTEGER DEFAULT 1,
  extra TEXT DEFAULT '{}',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  remark TEXT,
  enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS goods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  barcode TEXT,
  name TEXT NOT NULL,
  spec TEXT,
  unit TEXT DEFAULT '件',
  category TEXT,
  purchase_price REAL DEFAULT 0,
  sale_price REAL DEFAULT 0,
  safety_stock REAL DEFAULT 0,
  enabled INTEGER DEFAULT 1,
  extra TEXT DEFAULT '{}',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS stock (
  goods_id INTEGER NOT NULL,
  warehouse_id INTEGER NOT NULL,
  qty REAL DEFAULT 0,
  PRIMARY KEY (goods_id, warehouse_id)
);
CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT, doc_type TEXT, doc_no TEXT,
  goods_id INTEGER, warehouse_id INTEGER,
  qty_in REAL DEFAULT 0, qty_out REAL DEFAULT 0, balance REAL DEFAULT 0,
  partner_id INTEGER, remark TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  no TEXT UNIQUE NOT NULL,
  date TEXT NOT NULL,
  partner_id INTEGER,
  warehouse_id INTEGER,
  to_warehouse_id INTEGER,
  status TEXT DEFAULT 'draft',
  total_qty REAL DEFAULT 0,
  total_amount REAL DEFAULT 0,
  operator TEXT,
  remark TEXT,
  extra TEXT DEFAULT '{}',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS doc_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id INTEGER NOT NULL,
  goods_id INTEGER NOT NULL,
  qty REAL DEFAULT 0,
  price REAL DEFAULT 0,
  amount REAL DEFAULT 0,
  remark TEXT,
  extra TEXT DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS boms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  code TEXT,
  version TEXT DEFAULT 'V1',
  qty_base REAL DEFAULT 1,
  remark TEXT,
  extra TEXT DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS bom_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bom_id INTEGER NOT NULL,
  goods_id INTEGER NOT NULL,
  qty REAL DEFAULT 0,
  loss_rate REAL DEFAULT 0,
  remark TEXT
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  direction TEXT,
  category TEXT NOT NULL,
  partner_id INTEGER,
  doc_id INTEGER,
  link_id INTEGER,
  amount REAL DEFAULT 0,
  method TEXT,
  remark TEXT,
  extra TEXT DEFAULT '{}',
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_docs_type ON docs(type);
CREATE INDEX IF NOT EXISTS idx_docs_date ON docs(date);
CREATE INDEX IF NOT EXISTS idx_items_doc ON doc_items(doc_id);
CREATE INDEX IF NOT EXISTS idx_ledger_doc ON ledger(doc_id);
CREATE INDEX IF NOT EXISTS idx_ledger_link ON ledger(link_id);
CREATE INDEX IF NOT EXISTS idx_goods_barcode ON goods(barcode);
`

const TABLES = [
  'settings', 'users', 'partners', 'categories', 'warehouses', 'goods', 'stock',
  'stock_moves', 'docs', 'doc_items', 'boms', 'bom_items', 'ledger',
]

function assertTable(table: string) {
  if (!TABLES.includes(table)) throw new Error(`不允许访问的数据表: ${table}`)
}

function norm(v: unknown): any {
  if (v === undefined) return null
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v !== null && typeof v === 'object') return JSON.stringify(v)
  return v
}

function parse(v: unknown, fallback: unknown = null) {
  if (v === null || v === undefined) return fallback
  if (typeof v !== 'string') return v
  try { return JSON.parse(v) } catch { return fallback }
}

function now() {
  return new Date().toISOString()
}

export function initDatabase(dir: string) {
  dataDir = dir
  fs.mkdirSync(dir, { recursive: true })
  dbPath = path.join(dir, 'erp.db')
  db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = OFF')
  db.exec(SCHEMA)
  // 兼容旧版本数据库：缺少条码列时自动补齐
  const cols = db.prepare(`PRAGMA table_info(goods)`).all() as any[]
  if (!cols.some((c) => c.name === 'barcode')) db.exec('ALTER TABLE goods ADD COLUMN barcode TEXT')
  const fresh = !getSetting('company')
  if (fresh) {
    setSetting('company', DEFAULT_CONFIG.company)
    setSetting('modules', DEFAULT_CONFIG.modules)
    setSetting('numbering', DEFAULT_CONFIG.numbering)
    setSetting('fields', DEFAULT_CONFIG.fields)
    setSetting('workflow', DEFAULT_CONFIG.workflow)
    setSetting('profile', DEFAULT_CONFIG.profile)
    setSetting('print', DEFAULT_CONFIG.print)
  } else if (getSetting('print') === null) {
    setSetting('print', DEFAULT_CONFIG.print)
  }
  if (list('users').length === 0) {
    insert('users', { username: 'admin', password: '123456', display_name: '管理员', role: 'admin', active: 1 })
  }
  if (fresh) {
    try { initDemo() } catch (e) { console.error('演示数据初始化失败:', e) }
  }
  return dbPath
}

export function getDb() {
  return db
}

export function getSetting(key: string): any {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key) as any
  return row ? parse(row.value, null) : null
}

export function setSetting(key: string, value: unknown) {
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(key, JSON.stringify(value))
}

export function getConfig(): AppConfig {
  const c = { ...DEFAULT_CONFIG }
  ;(['company', 'modules', 'numbering', 'fields', 'workflow', 'profile', 'print'] as const).forEach((k) => {
    const v = getSetting(k)
    if (v !== null) (c as any)[k] = ['company', 'profile', 'print'].includes(k) ? { ...(c as any)[k], ...v } : v
  })
  return c
}

export function saveConfig(patch: Partial<AppConfig>) {
  Object.entries(patch).forEach(([k, v]) => setSetting(k, v))
  return getConfig()
}

export function list(table: string, opts: { where?: string; params?: unknown[]; order?: string; limit?: number } = {}) {
  assertTable(table)
  const { where = '', params = [], order = 'id DESC', limit = 2000 } = opts
  // stock 等表没有 id 列，按 rowid 排序，避免通用查询报错
  let orderSql = order
  if (order === 'id DESC' || order === 'id ASC') {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as any[]
    if (!cols.some((c) => c.name === 'id')) orderSql = order.replace('id', 'rowid')
  }
  const sql = `SELECT * FROM ${table}${where ? ' WHERE ' + where : ''} ORDER BY ${orderSql} LIMIT ${Number(limit)}`
  return db.prepare(sql).all(...params.map(norm)) as any[]
}

export function get(table: string, id: number | string | null) {
  assertTable(table)
  return db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id) as any
}

export function insert(table: string, data: Record<string, unknown>) {
  assertTable(table)
  const keys = Object.keys(data)
  if (!keys.length) throw new Error('没有可写入的字段')
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`
  const info = db.prepare(sql).run(...keys.map((k) => norm(data[k])))
  return Number(info.lastInsertRowid)
}

export function update(table: string, id: number, data: Record<string, unknown>) {
  assertTable(table)
  const keys = Object.keys(data)
  if (!keys.length) return
  const sql = `UPDATE ${table} SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`
  db.prepare(sql).run(...keys.map((k) => norm(data[k])), id)
}

export function remove(table: string, id: number) {
  assertTable(table)
  if (table === 'docs') db.prepare('DELETE FROM doc_items WHERE doc_id=?').run(id)
  db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id)
}

function formatNumber(rule: NumberRule, date: string) {
  const d = new Date(date)
  const yyyy = String(d.getFullYear())
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const seq = String(rule.seq || 0).padStart(4, '0')
  return (rule.format || '{prefix}{yyyy}{mm}{seq:4}')
    .replace('{prefix}', rule.prefix || '')
    .replace('{yyyy}', yyyy)
    .replace('{mm}', mm)
    .replace('{seq:4}', seq)
    .replace('{seq}', String(rule.seq || 0))
}

export function nextNumber(type: string, date = new Date().toISOString().slice(0, 10)) {
  const numbering = getSetting('numbering') || {}
  const rule: NumberRule = { prefix: 'DOC', format: '{prefix}{yyyy}{mm}{seq:4}', seq: 0, ...(numbering[type] || {}) }
  const d = new Date(date)
  const period = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`
  if (rule.period !== period) { rule.period = period; rule.seq = 0 }
  rule.seq += 1
  numbering[type] = rule
  setSetting('numbering', numbering)
  return formatNumber(rule, date)
}

export function createDoc(payload: any) {
  const type = String(payload.type || '')
  if (!DOC_TYPES[type]) throw new Error(`未知单据类型: ${type}`)
  const date = payload.date || new Date().toISOString().slice(0, 10)
  const no = payload.no || nextNumber(type, date)
  const items = Array.isArray(payload.items) ? payload.items : []
  const totalQty = items.reduce((s: number, i: any) => s + Number(i.qty || 0), 0)
  const totalAmount = items.reduce((s: number, i: any) => s + Number(i.amount ?? Number(i.qty || 0) * Number(i.price || 0)), 0)
  const extra = { ...(payload.extra || {}) }
  delete extra.docId
  const id = insert('docs', {
    type, no, date,
    partner_id: payload.partner_id || null,
    warehouse_id: payload.warehouse_id || null,
    to_warehouse_id: payload.to_warehouse_id || null,
    status: 'draft', total_qty: totalQty, total_amount: totalAmount,
    operator: payload.operator || getConfig().profile.userName,
    remark: payload.remark || '', extra, created_at: now(),
  })
  items.forEach((item: any) => {
    const qty = Number(item.qty || 0)
    const price = Number(item.price || 0)
    insert('doc_items', {
      doc_id: id, goods_id: item.goods_id, qty, price,
      amount: Number(item.amount ?? qty * price),
      remark: item.remark || '', extra: item.extra || {},
    })
  })
  return get('docs', id)
}

export function updateDoc(id: number, payload: any) {
  const doc = get('docs', id)
  if (!doc) throw new Error('单据不存在')
  if (doc.status !== 'draft') throw new Error('只有草稿单据可以修改')
  const items = Array.isArray(payload.items) ? payload.items : []
  const totalQty = items.reduce((s: number, i: any) => s + Number(i.qty || 0), 0)
  const totalAmount = items.reduce((s: number, i: any) => s + Number(i.amount ?? Number(i.qty || 0) * Number(i.price || 0)), 0)
  const extra = { ...(payload.extra || {}) }
  delete extra.docId
  db.prepare(`UPDATE docs SET date=?,partner_id=?,warehouse_id=?,to_warehouse_id=?,total_qty=?,total_amount=?,operator=?,remark=?,extra=? WHERE id=?`)
    .run(
      payload.date || doc.date,
      norm(payload.partner_id || null), norm(payload.warehouse_id || null), norm(payload.to_warehouse_id || null),
      totalQty, totalAmount, payload.operator || doc.operator, payload.remark || '',
      JSON.stringify(extra), id,
    )
  db.prepare('DELETE FROM doc_items WHERE doc_id=?').run(id)
  items.forEach((item: any) => {
    const qty = Number(item.qty || 0)
    const price = Number(item.price || 0)
    insert('doc_items', {
      doc_id: id, goods_id: item.goods_id, qty, price,
      amount: Number(item.amount ?? qty * price),
      remark: item.remark || '', extra: item.extra || {},
    })
  })
  return get('docs', id)
}

function adjustStock(goodsId: number, warehouseId: number, delta: number, date: string, doc: any, remark = '') {
  const row = db.prepare('SELECT qty FROM stock WHERE goods_id=? AND warehouse_id=?').get(goodsId, warehouseId) as any
  const before = Number(row?.qty || 0)
  const after = before + delta
  db.prepare(`INSERT INTO stock(goods_id,warehouse_id,qty) VALUES(?,?,?)
              ON CONFLICT(goods_id,warehouse_id) DO UPDATE SET qty=excluded.qty`)
    .run(goodsId, warehouseId, after)
  db.prepare(`INSERT INTO stock_moves(date,doc_type,doc_no,goods_id,warehouse_id,qty_in,qty_out,balance,partner_id,remark,created_at)
              VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
    .run(date, doc.type, doc.no, goodsId, warehouseId,
      delta > 0 ? delta : 0, delta < 0 ? -delta : 0, after,
      norm(doc.partner_id || null), remark, now())
}

export function confirmDoc(id: number) {
  const doc = get('docs', id)
  if (!doc) throw new Error('单据不存在')
  if (doc.status !== 'draft') throw new Error('该单据已处理，不能重复确认')
  const meta = DOC_TYPES[doc.type]
  const items = list('doc_items', { where: 'doc_id=?', params: [id], order: 'id ASC' })
  const extra = parse(doc.extra, {}) as any

  begin()
  try {
    if (doc.type === 'work_order') {
      // 工单确认只改变状态，领料与入库单独单据处理
    } else if (doc.type === 'stock_transfer') {
      items.forEach((it) => {
        adjustStock(it.goods_id, doc.warehouse_id, -Number(it.qty), doc.date, doc, it.remark)
        adjustStock(it.goods_id, doc.to_warehouse_id, Number(it.qty), doc.date, doc, `调入 ${it.remark || ''}`)
      })
    } else if (doc.type === 'stock_check') {
      items.forEach((it) => {
        const target = Number(it.extra ? parse(it.extra, {}).target_qty ?? it.qty : it.qty)
        adjustStock(it.goods_id, doc.warehouse_id, target - Number(it.qty), doc.date, doc, '盘点调整')
      })
    } else if (meta.stock !== 0) {
      items.forEach((it) => {
        adjustStock(it.goods_id, doc.warehouse_id, Number(it.qty) * meta.stock, doc.date, doc, it.remark)
      })
    }

    if (meta.finance === 'payable' || meta.finance === 'receivable') {
      db.prepare(`INSERT INTO ledger(date,direction,category,partner_id,doc_id,link_id,amount,method,remark,extra,created_at)
                  VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
        .run(doc.date, meta.finance === 'receivable' ? 'in' : 'out', meta.finance,
          norm(doc.partner_id || null), id, id, doc.total_amount, '', doc.remark, '{}', now())
    } else if (doc.type === 'purchase_return' || doc.type === 'sale_return') {
      db.prepare(`INSERT INTO ledger(date,direction,category,partner_id,doc_id,link_id,amount,method,remark,extra,created_at)
                  VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
        .run(doc.date, doc.type === 'sale_return' ? 'out' : 'in',
          doc.type === 'sale_return' ? 'receivable' : 'payable',
          norm(doc.partner_id || null), id, id, -doc.total_amount, '', '退货冲销', '{}', now())
    } else if (['receipt', 'payment', 'expense'].includes(doc.type)) {
      const category = doc.type === 'receipt' ? 'receipt' : doc.type === 'payment' ? 'payment' : 'expense'
      db.prepare(`INSERT INTO ledger(date,direction,category,partner_id,doc_id,link_id,amount,method,remark,extra,created_at)
                  VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
        .run(doc.date, category === 'receipt' ? 'in' : 'out', category,
          norm(doc.partner_id || null), id, extra.docId || null, doc.total_amount,
          extra.method || '现金', doc.remark, JSON.stringify(extra), now())
    }

    db.prepare(`UPDATE docs SET status='confirmed' WHERE id=?`).run(id)
    commit()
  } catch (e) {
    rollback()
    throw e
  }
  return get('docs', id)
}

export function voidDoc(id: number) {
  const doc = get('docs', id)
  if (!doc) throw new Error('单据不存在')
  if (doc.status !== 'confirmed') throw new Error('只有已确认单据可以作废')
  const meta = DOC_TYPES[doc.type]
  const items = list('doc_items', { where: 'doc_id=?', params: [id], order: 'id ASC' })
  begin()
  try {
    if (doc.type === 'stock_transfer') {
      items.forEach((it) => {
        adjustStock(it.goods_id, doc.warehouse_id, Number(it.qty), doc.date, doc, '作废回滚')
        adjustStock(it.goods_id, doc.to_warehouse_id, -Number(it.qty), doc.date, doc, '作废回滚')
      })
    } else if (doc.type === 'stock_check') {
      items.forEach((it) => {
        const target = Number(it.extra ? parse(it.extra, {}).target_qty ?? it.qty : it.qty)
        adjustStock(it.goods_id, doc.warehouse_id, Number(it.qty) - target, doc.date, doc, '作废回滚')
      })
    } else if (meta.stock !== 0) {
      items.forEach((it) => {
        adjustStock(it.goods_id, doc.warehouse_id, -Number(it.qty) * meta.stock, doc.date, doc, '作废回滚')
      })
    }
    db.prepare('DELETE FROM ledger WHERE doc_id=?').run(id)
    db.prepare(`UPDATE docs SET status='void' WHERE id=?`).run(id)
    commit()
  } catch (e) {
    rollback()
    throw e
  }
  return get('docs', id)
}

export function dashboard() {
  const today = new Date().toISOString().slice(0, 10)
  const month = today.slice(0, 7)
  const sum = (type: string, prefix: string) => {
    const r = db.prepare(`SELECT COALESCE(SUM(total_amount),0) v FROM docs WHERE type=? AND status='confirmed' AND date LIKE ?`)
      .get(type, `${prefix}%`) as any
    return Number(r?.v || 0)
  }
  const ar = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM ledger WHERE category='receivable'`).get() as any
  const arDone = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM ledger WHERE category='receipt' AND link_id IS NOT NULL`).get() as any
  const ap = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM ledger WHERE category='payable'`).get() as any
  const apDone = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM ledger WHERE category='payment' AND link_id IS NOT NULL`).get() as any
  const stockValue = db.prepare(`SELECT COALESCE(SUM(s.qty*g.purchase_price),0) v FROM stock s JOIN goods g ON g.id=s.goods_id`).get() as any
  const lowStock = db.prepare(`SELECT COUNT(*) v FROM goods g LEFT JOIN (SELECT goods_id,SUM(qty) q FROM stock GROUP BY goods_id) s ON s.goods_id=g.id WHERE g.enabled=1 AND COALESCE(s.q,0) < g.safety_stock AND g.safety_stock>0`).get() as any
  const recent = list('docs', { order: 'id DESC', limit: 8 }).map((d: any) => ({
    ...d, typeLabel: DOC_TYPES[d.type]?.label || d.type,
    partnerName: d.partner_id ? (get('partners', d.partner_id)?.name || '') : '',
  }))
  const salesTrend = db.prepare(`SELECT substr(date,1,7) m, SUM(total_amount) v FROM docs WHERE type='sale_out' AND status='confirmed' GROUP BY m ORDER BY m DESC LIMIT 6`).all() as any[]
  return {
    todaySale: sum('sale_out', today), todayPurchase: sum('purchase_in', today),
    monthSale: sum('sale_out', month), monthPurchase: sum('purchase_in', month),
    ar: Number(ar?.v || 0) - Number(arDone?.v || 0),
    ap: Number(ap?.v || 0) - Number(apDone?.v || 0),
    stockValue: Number(stockValue?.v || 0), lowStock: Number(lowStock?.v || 0),
    recent, salesTrend: salesTrend.reverse(),
  }
}

export function financeSummary() {
  const rows = list('ledger', { order: 'date DESC' })
  const partners = list('partners')
  const nameOf = (id: number) => partners.find((p) => p.id === id)?.name || '-'
  const balances = partners.map((p) => {
    const ar = rows.filter((r) => r.partner_id === p.id && r.category === 'receivable').reduce((s, r) => s + r.amount, 0)
    const arDone = rows.filter((r) => r.partner_id === p.id && r.category === 'receipt').reduce((s, r) => s + r.amount, 0)
    const ap = rows.filter((r) => r.partner_id === p.id && r.category === 'payable').reduce((s, r) => s + r.amount, 0)
    const apDone = rows.filter((r) => r.partner_id === p.id && r.category === 'payment').reduce((s, r) => s + r.amount, 0)
    return { id: p.id, name: p.name, kind: p.kind, ar: ar - arDone, ap: ap - apDone }
  })
  const income = rows.filter((r) => r.category === 'receivable').reduce((s, r) => s + r.amount, 0)
  const cost = rows.filter((r) => r.category === 'payable').reduce((s, r) => s + r.amount, 0)
  const expense = rows.filter((r) => r.category === 'expense').reduce((s, r) => s + r.amount, 0)
  return { balances, income, cost, expense, profit: income - cost - expense, ledger: rows.map((r) => ({ ...r, partnerName: nameOf(r.partner_id) })) }
}

export function lookupBarcode(value: string) {
  const key = String(value || '').trim()
  if (!key) return null
  return db.prepare(`SELECT * FROM goods WHERE barcode=? OR code=? LIMIT 1`).get(key, key) as any || null
}

export function snapshot() {
  const data: Record<string, any> = {}
  TABLES.filter((t) => t !== 'settings').forEach((t) => { data[t] = list(t, { order: 'id ASC' }) })
  const settings = db.prepare('SELECT key,value FROM settings').all() as any[]
  return {
    app: '轻云ERP', version: '1.1.0', exportedAt: new Date().toISOString(),
    settings: Object.fromEntries(settings.map((s: any) => [s.key, parse(s.value)])),
    tables: data,
  }
}

export function inventorySummary() {
  const rows = db.prepare(`SELECT s.goods_id, s.warehouse_id, s.qty, g.name, g.code, g.barcode, g.spec, g.unit, g.safety_stock, g.purchase_price, w.name warehouse
    FROM stock s JOIN goods g ON g.id=s.goods_id JOIN warehouses w ON w.id=s.warehouse_id ORDER BY g.code, w.id`).all() as any[]
  return rows
}

export function backup(dest: string) {
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  fs.copyFileSync(dbPath, dest)
  return dest
}

export function restore(src: string) {
  if (!fs.existsSync(src)) throw new Error('备份文件不存在')
  db.close()
  fs.copyFileSync(src, dbPath)
  db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(SCHEMA)
  return true
}

export function clearData() {
  const tables = ['doc_items', 'stock_moves', 'ledger', 'docs', 'bom_items', 'boms', 'stock', 'goods', 'warehouses', 'partners', 'categories']
  begin()
  try {
    tables.forEach((t) => db.prepare(`DELETE FROM ${t}`).run())
    commit()
  } catch (e) { rollback(); throw e }
  return true
}

export function initDemo() {
  const tables = ['doc_items', 'stock_moves', 'ledger', 'docs', 'bom_items', 'boms', 'stock', 'goods', 'warehouses', 'partners', 'categories']
  begin()
  try {
    tables.forEach((t) => db.prepare(`DELETE FROM ${t}`).run())
    const d = (s: string, n: number) => {
      const dt = new Date(); dt.setDate(dt.getDate() + n)
      return dt.toISOString().slice(0, 10)
    }
    const wh1 = insert('warehouses', { code: 'WH01', name: '原材料仓', remark: '存放采购物料' })
    const wh2 = insert('warehouses', { code: 'WH02', name: '成品仓', remark: '存放产成品' })
    const c1 = insert('partners', { code: 'C001', name: '华东贸易有限公司', kind: 'customer', contact: '王经理', phone: '13800000001', level: 'VIP', address: '上海市' })
    const c2 = insert('partners', { code: 'C002', name: '星辰科技有限公司', kind: 'customer', contact: '李主管', phone: '13800000002', level: '普通', address: '深圳市' })
    const s1 = insert('partners', { code: 'S001', name: '恒信电子物料', kind: 'supplier', contact: '陈经理', phone: '13900000001', address: '苏州市' })
    const s2 = insert('partners', { code: 'S002', name: '优联包装制品', kind: 'supplier', contact: '赵经理', phone: '13900000002', address: '杭州市' })
    const g1 = insert('goods', { code: 'M001', barcode: '690000000001', name: '控制芯片', spec: 'STM32F103', unit: '片', category: '原材料', purchase_price: 18.5, sale_price: 0, safety_stock: 200 })
    const g2 = insert('goods', { code: 'M002', barcode: '690000000002', name: '塑胶外壳', spec: 'A型-黑色', unit: '个', category: '原材料', purchase_price: 6.2, sale_price: 0, safety_stock: 300 })
    const g3 = insert('goods', { code: 'M003', barcode: '690000000003', name: '包装彩盒', spec: '标准版', unit: '个', category: '包材', purchase_price: 1.8, sale_price: 0, safety_stock: 500 })
    const g4 = insert('goods', { code: 'P001', barcode: '690000000004', name: '智能终端 A', spec: '标准版', unit: '台', category: '产成品', purchase_price: 0, sale_price: 899, safety_stock: 20 })
    const g5 = insert('goods', { code: 'P002', barcode: '690000000005', name: '智能终端 B', spec: '旗舰版', unit: '台', category: '产成品', purchase_price: 0, sale_price: 1299, safety_stock: 10 })
    const bom1 = insert('boms', { product_id: g4, code: 'BOM-P001', version: 'V1', qty_base: 1, remark: '标准版整机' })
    insert('bom_items', { bom_id: bom1, goods_id: g1, qty: 1, loss_rate: 0.01 })
    insert('bom_items', { bom_id: bom1, goods_id: g2, qty: 1, loss_rate: 0.02 })
    insert('bom_items', { bom_id: bom1, goods_id: g3, qty: 1, loss_rate: 0.01 })

    const mk = (type: string, date: string, partner: number | null, warehouse: number | null, items: any[], remark = '', extra: any = {}) => {
      const docId = insert('docs', {
        type, no: nextNumber(type, date), date, partner_id: partner, warehouse_id: warehouse,
        to_warehouse_id: null, status: 'draft',
        total_qty: items.reduce((s, i) => s + i.qty, 0),
        total_amount: items.reduce((s, i) => s + i.qty * i.price, 0),
        operator: '管理员', remark, extra, created_at: now(),
      })
      items.forEach((i) => insert('doc_items', { doc_id: docId, goods_id: i.goods, qty: i.qty, price: i.price, amount: i.qty * i.price, remark: '' }))
      confirmDoc(docId)
      return docId
    }

    const docPur1 = mk('purchase_in', d('', -25), s1, wh1, [
      { goods: g1, qty: 600, price: 18.5 }, { goods: g2, qty: 800, price: 6.2 },
    ], '首批物料采购')
    mk('purchase_in', d('', -12), s2, wh1, [{ goods: g3, qty: 1200, price: 1.8 }], '包材采购')
    mk('sale_out', d('', -18), c1, wh2, [{ goods: g4, qty: 40, price: 899 }], '季度订单')
    mk('sale_out', d('', -6), c2, wh2, [{ goods: g5, qty: 15, price: 1299 }], '试销订单')
    mk('material_issue', d('', -5), null, wh1, [
      { goods: g1, qty: 60, price: 18.5 }, { goods: g2, qty: 60, price: 6.2 }, { goods: g3, qty: 60, price: 1.8 },
    ], '工单领料')
    mk('product_in', d('', -4), null, wh2, [{ goods: g4, qty: 60, price: 0 }], '生产完工入库')
    mk('receipt', d('', -3), c1, null, [{ goods: g4, qty: 1, price: 20000 }], '客户回款', { method: '银行转账' })
    db.prepare(`UPDATE ledger SET link_id=(SELECT id FROM docs WHERE type='sale_out' ORDER BY id LIMIT 1) WHERE category='receipt'`).run()
    mk('payment', d('', -2), s1, null, [{ goods: g1, qty: 1, price: 5000 }], '供应商付款', { method: '银行转账' })
    db.prepare(`UPDATE ledger SET link_id=? WHERE category='payment'`).run(docPur1)
    mk('expense', d('', -1), null, null, [{ goods: g1, qty: 1, price: 1200 }], '当月水电费', { method: '现金' })
    mk('purchase_in', d('', 0), s1, wh1, [{ goods: g1, qty: 100, price: 18.5 }], '今日到货')
    commit()
  } catch (e) {
    rollback()
    throw e
  }
  return true
}

export function getDataDir() {
  return dataDir
}
