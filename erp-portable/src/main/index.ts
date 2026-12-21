import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import {
  initDatabase, getConfig, saveConfig, list, get, insert, update, remove,
  createDoc, updateDoc, confirmDoc, voidDoc, nextNumber, dashboard,
  financeSummary, inventorySummary, backup, restore, initDemo, clearData, getDataDir, dbPath,
  lookupBarcode, snapshot,
} from './db'

let win: BrowserWindow | null = null

function resolveDataDir() {
  if (app.isPackaged) {
    const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(app.getPath('exe'))
    return path.join(exeDir, 'data')
  }
  return path.join(process.cwd(), 'data')
}

function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1120,
    minHeight: 700,
    title: '轻云ERP',
    backgroundColor: '#f5f7fb',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  const pageArg = process.argv.find((a) => a.startsWith('--page='))?.slice(7)
  const hash = pageArg ? `#/${pageArg}` : ''
  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL + hash)
  } else {
    win.loadFile(path.join(__dirname, '../../dist/index.html'), pageArg ? { hash: `/${pageArg}` } : undefined)
  }

  win.on('closed', () => { win = null })
}

const handlers: Record<string, (payload: any) => any> = {
  'config.get': () => getConfig(),
  'config.save': (p) => saveConfig(p),
  'db.list': (p) => list(p.table, p.opts || {}),
  'db.get': (p) => get(p.table, p.id),
  'db.insert': (p) => insert(p.table, p.data),
  'db.update': (p) => update(p.table, p.id, p.data),
  'db.remove': (p) => remove(p.table, p.id),
  'doc.create': (p) => createDoc(p),
  'doc.update': (p) => updateDoc(p.id, p),
  'doc.confirm': (p) => confirmDoc(p.id),
  'doc.void': (p) => voidDoc(p.id),
  'number.next': (p) => nextNumber(p.type, p.date),
  'dashboard': () => dashboard(),
  'finance.summary': () => financeSummary(),
  'inventory.summary': () => inventorySummary(),
  'demo.init': () => initDemo(),
  'data.clear': () => clearData(),
  'app.info': () => ({
    version: app.getVersion(),
    dataDir: getDataDir(),
    dbPath: dbPath,
    packaged: app.isPackaged,
  }),
  'app.openDir': async (p) => { await shell.openPath(p.path || getDataDir()) },
  'barcode.lookup': (p) => lookupBarcode(p?.value),
  'export.save': async (p) => {
    if (!win) return null
    const ext = p?.format === 'csv' ? 'csv' : 'json'
    const res = await dialog.showSaveDialog(win, {
      title: '导出文件',
      defaultPath: p?.defaultName || `轻云ERP导出-${new Date().toISOString().slice(0, 10)}.${ext}`,
      filters: [{ name: ext === 'csv' ? 'CSV 表格（Excel 可打开）' : 'JSON 数据', extensions: [ext] }],
    })
    if (res.canceled || !res.filePath) return null
    fs.writeFileSync(res.filePath, String(p?.content || ''), 'utf8')
    return res.filePath
  },
  'export.all': async () => {
    if (!win) return null
    const res = await dialog.showSaveDialog(win, {
      title: '导出全部数据',
      defaultPath: `轻云ERP全量数据-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON 数据', extensions: ['json'] }],
    })
    if (res.canceled || !res.filePath) return null
    fs.writeFileSync(res.filePath, JSON.stringify(snapshot(), null, 2), 'utf8')
    return res.filePath
  },
  'print.preview': (p) => {
    const html = String(p?.html || '')
    if (!html) throw new Error('打印内容为空')
    const preview = new BrowserWindow({
      width: 960, height: 760, minWidth: 700, minHeight: 560,
      title: p?.title || '打印预览', backgroundColor: '#eef1f5',
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    })
    preview.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
    return true
  },
  'backup': async () => {
    if (!win) return null
    const res = await dialog.showSaveDialog(win, {
      title: '备份数据库',
      defaultPath: `轻云ERP备份-${new Date().toISOString().slice(0, 10)}.db`,
      filters: [{ name: '数据库文件', extensions: ['db'] }],
    })
    if (res.canceled || !res.filePath) return null
    return backup(res.filePath)
  },
  'restore': async () => {
    if (!win) return false
    const res = await dialog.showOpenDialog(win, {
      title: '选择备份文件',
      properties: ['openFile'],
      filters: [{ name: '数据库文件', extensions: ['db'] }],
    })
    if (res.canceled || !res.filePaths[0]) return false
    restore(res.filePaths[0])
    return true
  },
}

app.whenReady().then(() => {
  const dir = resolveDataDir()
  fs.mkdirSync(dir, { recursive: true })
  initDatabase(dir)

  ipcMain.handle('api:call', async (_event, action: string, payload: any) => {
    try {
      const fn = handlers[action]
      if (!fn) throw new Error(`未知操作: ${action}`)
      return { ok: true, data: await fn(payload) }
    } catch (e: any) {
      return { ok: false, error: e?.message || String(e) }
    }
  })

  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
