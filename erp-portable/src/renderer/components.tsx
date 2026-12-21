import React, { useEffect, useState } from 'react'
import type { CustomField } from '../shared/config'
import { call } from './api'
import { exportData, type ExportColumn } from './export'

export function Card({ title, extra, children, className = '' }: {
  title?: React.ReactNode; extra?: React.ReactNode; children: React.ReactNode; className?: string
}) {
  return (
    <section className={`card ${className}`}>
      {(title || extra) && (
        <div className="card-head">
          <div className="card-title">{title}</div>
          <div className="card-extra">{extra}</div>
        </div>
      )}
      <div className="card-body">{children}</div>
    </section>
  )
}

export function Button({ children, onClick, variant = 'default', size = 'md', disabled, title, style }: {
  children: React.ReactNode; onClick?: () => void; variant?: 'primary' | 'default' | 'danger' | 'ghost' | 'success'
  size?: 'sm' | 'md'; disabled?: boolean; title?: string; style?: React.CSSProperties
}) {
  return (
    <button className={`btn btn-${variant} btn-${size}`} onClick={onClick} disabled={disabled} title={title} style={style}>
      {children}
    </button>
  )
}

export function Badge({ children, tone = 'gray' }: { children: React.ReactNode; tone?: string }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function Empty({ text = '暂无数据' }: { text?: string }) {
  return <div className="empty"><div className="empty-icon">▤</div><div>{text}</div></div>
}

export function Modal({ title, onClose, children, width = 720, footer }: {
  title: string; onClose: () => void; children: React.ReactNode; width?: number; footer?: React.ReactNode
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [onClose])
  return (
    <div className="modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" style={{ width }}>
        <div className="modal-head"><span>{title}</span><button className="icon-btn" onClick={onClose}>✕</button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function Field({ label, required, children, hint }: {
  label: string; required?: boolean; children: React.ReactNode; hint?: string
}) {
  return (
    <label className="field">
      <span className="field-label">{label}{required && <i className="req">*</i>}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function CustomFields({ fields, values, onChange, prefix = '' }: {
  fields: CustomField[]; values: Record<string, any>; onChange: (key: string, v: any) => void; prefix?: string
}) {
  if (!fields?.length) return null
  return (
    <div className="custom-fields">
      <div className="section-caption">扩展字段</div>
      <div className="form-grid">
        {fields.map((f) => {
          const key = `${prefix}${f.key}`
          const value = values[f.key] ?? f.defaultValue ?? ''
          const common = { id: `cf-${key}`, value: value as any, onChange: (e: any) => onChange(f.key, e.target.value) }
          return (
            <Field key={key} label={f.label} required={f.required}>
              {f.type === 'select' ? (
                <select {...common}>
                  <option value="">请选择</option>
                  {(f.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea {...common} rows={2} placeholder={f.placeholder} />
              ) : f.type === 'checkbox' ? (
                <input type="checkbox" checked={!!value} onChange={(e) => onChange(f.key, e.target.checked)} />
              ) : (
                <input {...common} type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} placeholder={f.placeholder} />
              )}
            </Field>
          )
        })}
      </div>
    </div>
  )
}

export function DataTable({ columns, rows, rowKey = 'id', onRowClick, emptyText }: {
  columns: { title: string; key: string; width?: number; render?: (row: any) => React.ReactNode; align?: 'left' | 'right' | 'center' }[]
  rows: any[]; rowKey?: string; onRowClick?: (row: any) => void; emptyText?: string
}) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>{columns.map((c) => <th key={c.key} style={{ width: c.width, textAlign: c.align || 'left' }}>{c.title}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={columns.length}><Empty text={emptyText} /></td></tr>
          ) : rows.map((r) => (
            <tr key={r[rowKey]} onClick={() => onRowClick?.(r)} className={onRowClick ? 'clickable' : ''}>
              {columns.map((c) => <td key={c.key} style={{ textAlign: c.align || 'left' }}>{c.render ? c.render(r) : r[c.key] ?? '-'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="toolbar">{children}</div>
}

export function ExportButtons({ name, rows, columns }: {
  name: string; rows: any[]; columns?: ExportColumn[]
}) {
  const run = async (format: 'csv' | 'json') => {
    if (!rows.length) { toast('没有可导出的数据', 'err'); return }
    try {
      const p = await exportData(format, name, rows, columns)
      toast(p ? `已导出到 ${p}` : '已取消导出')
    } catch (e: any) { toast(e.message, 'err') }
  }
  return (
    <div className="export-btns">
      <Button size="sm" onClick={() => run('csv')} title="导出为 CSV，Excel 可直接打开">导出 CSV</Button>
      <Button size="sm" onClick={() => run('json')} title="导出原始 JSON 数据">导出 JSON</Button>
    </div>
  )
}

export function Stat({ label, value, sub, tone = 'blue' }: { label: string; value: React.ReactNode; sub?: string; tone?: string }) {
  return (
    <div className={`stat stat-${tone}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}

export function useLoad<T>(action: string, payload?: any, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const reload = () => {
    setLoading(true)
    call<T>(action, payload).then((r) => { setData(r); setError('') })
      .catch((e) => setError(e.message)).finally(() => setLoading(false))
  }
  useEffect(() => { reload() }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, loading, error, reload }
}

export function toast(msg: string, tone: 'ok' | 'err' = 'ok') {
  const el = document.createElement('div')
  el.className = `toast toast-${tone}`
  el.textContent = msg
  document.body.appendChild(el)
  setTimeout(() => el.classList.add('show'), 10)
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300) }, 2600)
}
