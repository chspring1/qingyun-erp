import { call } from './api'

export type ExportColumn = { title: string; key: string }

function cell(v: any): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object') return JSON.stringify(v)
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function keysOf(rows: any[], columns?: ExportColumn[]) {
  if (columns?.length) return columns.map((c) => ({ key: c.key, title: c.title }))
  const keys: string[] = []
  rows.forEach((r) => Object.keys(r || {}).forEach((k) => { if (!keys.includes(k)) keys.push(k) }))
  return keys.map((k) => ({ key: k, title: k }))
}

export function toCsv(rows: any[], columns?: ExportColumn[]): string {
  const cols = keysOf(rows, columns)
  const lines = [cols.map((c) => cell(c.title)).join(',')]
  rows.forEach((r) => lines.push(cols.map((c) => cell(r?.[c.key])).join(',')))
  return '\uFEFF' + lines.join('\r\n')
}

export async function exportData(
  format: 'csv' | 'json', name: string, rows: any[], columns?: ExportColumn[],
): Promise<string | null> {
  const content = format === 'csv' ? toCsv(rows, columns) : JSON.stringify(rows, null, 2)
  return call<string | null>('export.save', {
    format, content, defaultName: `${name}-${new Date().toISOString().slice(0, 10)}.${format}`,
  })
}

export async function exportAll(): Promise<string | null> {
  return call<string | null>('export.all')
}
