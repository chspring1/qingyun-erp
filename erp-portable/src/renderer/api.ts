declare global {
  interface Window {
    erpApi?: { call: (action: string, payload?: any) => Promise<any> }
  }
}

export async function call<T = any>(action: string, payload?: any): Promise<T> {
  const api = window.erpApi
  if (!api) throw new Error('桌面环境未就绪，请在 Electron 客户端中运行')
  return api.call(action, payload) as Promise<T>
}

export const db = {
  list: <T = any>(table: string, opts?: any) => call<T[]>('db.list', { table, opts }),
  get: <T = any>(table: string, id: number) => call<T>('db.get', { table, id }),
  insert: (table: string, data: any) => call<number>('db.insert', { table, data }),
  update: (table: string, id: number, data: any) => call('db.update', { table, id, data }),
  remove: (table: string, id: number) => call('db.remove', { table, id }),
}

export function fmtMoney(v: number | string | null | undefined) {
  const n = Number(v || 0)
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fmtDate(v?: string) {
  return v ? String(v).slice(0, 10) : '-'
}
