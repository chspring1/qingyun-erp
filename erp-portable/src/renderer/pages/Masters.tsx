import React, { useEffect, useState } from 'react'
import { Card, DataTable, Button, Modal, Field, CustomFields, Toolbar, ExportButtons, Badge, toast } from '../components'
import { call, fmtMoney, db } from '../api'
import { useApp } from '../context'
import { labelPrintHtml, printPreview } from '../print'
import { code128Svg } from '../barcode'

type Kind = 'goods' | 'partners' | 'warehouses'

const CONFIG: Record<Kind, { title: string; desc: string; numType?: string; columns: any[]; fields: any[] }> = {
  goods: {
    title: '商品档案', desc: '管理商品、物料、产成品与价格体系', numType: 'goods',
    columns: [
      { title: '编码', key: 'code', width: 110 },
      { title: '条码', key: 'barcode', width: 130 },
      { title: '名称', key: 'name' },
      { title: '规格', key: 'spec', width: 140 },
      { title: '类别', key: 'category', width: 110 },
      { title: '单位', key: 'unit', width: 70 },
      { title: '采购价', key: 'purchase_price', width: 110, align: 'right', render: (r: any) => fmtMoney(r.purchase_price) },
      { title: '销售价', key: 'sale_price', width: 110, align: 'right', render: (r: any) => fmtMoney(r.sale_price) },
      { title: '安全库存', key: 'safety_stock', width: 100, align: 'right' },
      { title: '状态', key: 'enabled', width: 80, render: (r: any) => <Badge tone={r.enabled ? 'green' : 'gray'}>{r.enabled ? '启用' : '停用'}</Badge> },
    ],
    fields: [
      { key: 'code', label: '商品编码', req: true }, { key: 'barcode', label: '商品条码' }, { key: 'name', label: '商品名称', req: true },
      { key: 'spec', label: '规格型号' }, { key: 'unit', label: '单位', def: '件' },
      { key: 'category', label: '商品类别' },
      { key: 'purchase_price', label: '采购价', type: 'number', def: 0 },
      { key: 'sale_price', label: '销售价', type: 'number', def: 0 },
      { key: 'safety_stock', label: '安全库存', type: 'number', def: 0 },
    ],
  },
  partners: {
    title: '客户与供应商', desc: '统一维护往来单位档案，支持客户供应商双重身份', numType: 'partner',
    columns: [
      { title: '编码', key: 'code', width: 110 },
      { title: '名称', key: 'name' },
      { title: '身份', key: 'kind', width: 110, render: (r: any) => <Badge tone={r.kind === 'customer' ? 'blue' : r.kind === 'supplier' ? 'amber' : 'green'}>{r.kind === 'customer' ? '客户' : r.kind === 'supplier' ? '供应商' : '两者兼有'}</Badge> },
      { title: '联系人', key: 'contact', width: 110 },
      { title: '电话', key: 'phone', width: 140 },
      { title: '等级', key: 'level', width: 90 },
      { title: '状态', key: 'enabled', width: 80, render: (r: any) => <Badge tone={r.enabled ? 'green' : 'gray'}>{r.enabled ? '启用' : '停用'}</Badge> },
    ],
    fields: [
      { key: 'code', label: '单位编码', req: true }, { key: 'name', label: '单位名称', req: true },
      { key: 'kind', label: '身份', type: 'select', options: ['customer', 'supplier', 'both'], def: 'customer' },
      { key: 'contact', label: '联系人' }, { key: 'phone', label: '联系电话' },
      { key: 'tax_no', label: '税号' }, { key: 'address', label: '地址' },
      { key: 'level', label: '客户等级', type: 'select', options: ['普通', 'VIP', '战略'], def: '普通' },
    ],
  },
  warehouses: {
    title: '仓库档案', desc: '设置仓库与存放地点',
    columns: [
      { title: '编码', key: 'code', width: 120 },
      { title: '仓库名称', key: 'name' },
      { title: '备注', key: 'remark' },
      { title: '状态', key: 'enabled', width: 90, render: (r: any) => <Badge tone={r.enabled ? 'green' : 'gray'}>{r.enabled ? '启用' : '停用'}</Badge> },
    ],
    fields: [
      { key: 'code', label: '仓库编码', req: true }, { key: 'name', label: '仓库名称', req: true },
      { key: 'remark', label: '备注' },
    ],
  },
}

export default function Masters({ kind }: { kind: Kind }) {
  const { config } = useApp()
  const cfg = CONFIG[kind]
  const [rows, setRows] = useState<any[]>([])
  const [keyword, setKeyword] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<any>({})
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try { setRows(await db.list(kind, { order: 'id ASC' })) } catch (e: any) { toast(e.message, 'err') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [kind]) // eslint-disable-line

  const openNew = async () => {
    const data: any = { enabled: 1 }
    for (const f of cfg.fields) data[f.key] = f.def ?? (f.type === 'number' ? 0 : '')
    if (cfg.numType) data.code = await call<string>('number.next', { type: cfg.numType })
    const extra: any = {}
    ;(config.fields?.[kind] || []).forEach((f: any) => { if (f.defaultValue !== undefined) extra[f.key] = f.defaultValue })
    setEditing(null); setForm({ ...data, extra }); setOpen(true)
  }

  const openEdit = (row: any) => {
    setEditing(row)
    setForm({ ...row, extra: (() => { try { return JSON.parse(row.extra || '{}') } catch { return {} } })() })
    setOpen(true)
  }

  const save = async () => {
    try {
      for (const f of cfg.fields) if (f.req && !form[f.key]) throw new Error(`请填写${f.label}`)
      const data: any = {}
      cfg.fields.forEach((f) => { data[f.key] = f.type === 'number' || f.type === 'select' && f.key === 'kind' ? form[f.key] : form[f.key] })
      data.enabled = form.enabled ? 1 : 0
      data.extra = form.extra || {}
      if (editing) await db.update(kind, editing.id, data)
      else await db.insert(kind, data)
      toast('已保存'); setOpen(false); load()
    } catch (e: any) { toast(e.message || '保存失败', 'err') }
  }

  const filtered = rows.filter((r: any) => !keyword || Object.values(r).some((v) => String(v).toLowerCase().includes(keyword.toLowerCase())))

  const printLabels = async (list: any[]) => {
    try {
      if (!list.length) { toast('请先选择商品', 'err'); return }
      await printPreview(labelPrintHtml(list, config), '商品条码标签')
    } catch (e: any) { toast(e.message, 'err') }
  }

  const columns = kind === 'goods'
    ? [...cfg.columns, { title: '操作', key: 'ops', width: 120, render: (r: any) => (
        <div><button className="link-btn" onClick={() => openEdit(r)}>编辑</button>
          <button className="link-btn" onClick={() => printLabels([r])}>打印条码</button></div>
      ) }]
    : cfg.columns

  return (
    <>
      <div className="page-head">
        <div><h2>{cfg.title}</h2><p>{cfg.desc} · 共 {rows.length} 条记录</p></div>
        <Button variant="primary" onClick={openNew}>+ 新增</Button>
      </div>
      <Card>
        <Toolbar>
          <input placeholder="搜索编码、条码、名称…" value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 260 }} />
          <span className="small muted">商品与往来单位的扩展字段可在系统设置中自定义</span>
          <span style={{ flex: 1 }} />
          <ExportButtons name={cfg.title} rows={filtered} columns={cfg.columns} />
          {kind === 'goods' && <Button size="sm" onClick={() => printLabels(filtered)}>打印全部条码</Button>}
        </Toolbar>
        <DataTable columns={columns} rows={filtered} emptyText={loading ? '加载中…' : '暂无记录'} />
      </Card>

      {open && (
        <Modal title={`${editing ? '编辑' : '新增'}${cfg.title}`} onClose={() => setOpen(false)} width={720}
          footer={<><Button onClick={() => setOpen(false)}>取消</Button><Button variant="primary" onClick={save}>保存</Button></>}>
          <div className="form-grid">
            {cfg.fields.map((f) => (
              <Field key={f.key} label={f.label} required={f.req}>
                {f.type === 'select' ? (
                  <select value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                    {f.options.map((o: string) => <option key={o} value={o}>{o === 'customer' ? '客户' : o === 'supplier' ? '供应商' : o === 'both' ? '两者兼有' : o}</option>)}
                  </select>
                ) : (
                  <input type={f.type === 'number' ? 'number' : 'text'} step={f.type === 'number' ? '0.01' : undefined}
                    value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value })} />
                )}
              </Field>
            ))}
            <Field label="状态">
              <select value={form.enabled ?? 1} onChange={(e) => setForm({ ...form, enabled: Number(e.target.value) })}>
                <option value={1}>启用</option><option value={0}>停用</option>
              </select>
            </Field>
          </div>
          {kind === 'goods' && (form.barcode || form.code) && (
            <div className="barcode-preview">
              <div className="section-caption">条码预览（{form.barcode || form.code}）</div>
              <div dangerouslySetInnerHTML={{ __html: code128Svg(form.barcode || form.code, { width: 2, height: 46 }) }} />
            </div>
          )}
          <CustomFields fields={config.fields?.[kind] || []} values={form.extra || {}}
            onChange={(k, v) => setForm({ ...form, extra: { ...form.extra, [k]: v } })} />
        </Modal>
      )}
    </>
  )
}
