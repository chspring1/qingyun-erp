import React, { useEffect, useRef, useState } from 'react'
import { Card, DataTable, Button, Badge, Modal, Field, CustomFields, Toolbar, ExportButtons, toast } from '../components'
import { call, fmtMoney } from '../api'
import { DOC_TYPES, STATUS_LABEL, type CustomField } from '../../shared/config'
import { useApp } from '../context'
import { docPrintHtml, printPreview } from '../print'

const toneOf = (s: string) => s === 'confirmed' ? 'green' : s === 'void' ? 'red' : s === 'completed' ? 'blue' : 'gray'

type Item = { goods_id: number | ''; qty: number; price: number; amount: number; remark: string; extra: any }

export default function DocPage({ type }: { type: string }) {
  const { config, go } = useApp()
  const meta = DOC_TYPES[type] || { label: type, module: '', stock: 0, finance: '' as const }
  const [rows, setRows] = useState<any[]>([])
  const [goods, setGoods] = useState<any[]>([])
  const [partners, setPartners] = useState<any[]>([])
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<any>({})
  const [links, setLinks] = useState<any[]>([])
  const [scanValue, setScanValue] = useState('')
  const scanRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    setLoading(true)
    try {
      const [docs, g, p, w] = await Promise.all([
        call<any[]>('db.list', { table: 'docs', opts: { where: 'type=?', params: [type], order: 'date DESC, id DESC' } }),
        call<any[]>('db.list', { table: 'goods', opts: { where: 'enabled=1', order: 'code ASC' } }),
        call<any[]>('db.list', { table: 'partners', opts: { where: 'enabled=1', order: 'code ASC' } }),
        call<any[]>('db.list', { table: 'warehouses', opts: { where: 'enabled=1', order: 'id ASC' } }),
      ])
      const withName = docs.map((d) => ({
        ...d,
        partnerName: p.find((x) => x.id === d.partner_id)?.name || '-',
        warehouseName: w.find((x) => x.id === d.warehouse_id)?.name || '-',
      }))
      setRows(withName); setGoods(g); setPartners(p); setWarehouses(w)
    } catch (e: any) { toast(e.message, 'err') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [type]) // eslint-disable-line

  const needPartner = ['purchase_in', 'purchase_return', 'sale_out', 'sale_return', 'receipt', 'payment'].includes(type)
  const needWarehouse = meta.stock !== 0
  const customFields: CustomField[] = config.fields?.[type] || []
  const workflow: string[] = config.workflow?.[type] || ['draft', 'confirmed', 'void']

  const openNew = async () => {
    try {
      const no = await call<string>('number.next', { type })
      const date = new Date().toISOString().slice(0, 10)
      const extra: any = {}
      customFields.forEach((f) => { if (f.defaultValue !== undefined) extra[f.key] = f.defaultValue })
      if (type === 'receipt' || type === 'payment') {
        const sourceType = type === 'receipt' ? 'sale_out' : 'purchase_in'
        const src = await call<any[]>('db.list', { table: 'docs', opts: { where: 'type=? AND status=?', params: [sourceType, 'confirmed'], order: 'date DESC' } })
        const ledger = await call<any[]>('db.list', { table: 'ledger' })
        const settled = (id: number, cats: string[]) => ledger.filter((l) => l.link_id === id && cats.includes(l.category)).reduce((s, l) => s + Number(l.amount), 0)
        setLinks(src.filter((d) => d.total_amount - settled(d.id, type === 'receipt' ? ['receipt'] : ['payment']) > 0.01)
          .map((d) => ({ ...d, remain: d.total_amount - settled(d.id, type === 'receipt' ? ['receipt'] : ['payment']) })))
      }
      setEditing(null)
      setForm({
        no, date, type, partner_id: '', warehouse_id: warehouses[0]?.id || '',
        to_warehouse_id: warehouses[1]?.id || '', remark: '', extra, operator: config.profile.userName,
        items: [{ goods_id: '', qty: 1, price: 0, amount: 0, remark: '', extra: {} }],
      })
      setOpen(true)
    } catch (e: any) { toast(e.message, 'err') }
  }

  const openEdit = async (row: any) => {
    try {
      const items = await call<any[]>('db.list', { table: 'doc_items', opts: { where: 'doc_id=?', params: [row.id], order: 'id ASC' } })
      setEditing(row)
      setForm({
        ...row,
        total: row.total_amount,
        extra: (() => { try { return JSON.parse(row.extra || '{}') } catch { return {} } })(),
        items: items.length ? items.map((i) => ({ ...i, extra: (() => { try { return JSON.parse(i.extra || '{}') } catch { return {} } })() })) : [],
      })
      setOpen(true)
    } catch (e: any) { toast(e.message, 'err') }
  }

  const setItem = (idx: number, patch: Partial<Item>) => {
    setForm((f: any) => {
      const items = [...f.items]
      const next = { ...items[idx], ...patch }
      if (patch.goods_id !== undefined) {
        const g = goods.find((x) => x.id === Number(patch.goods_id))
        const p = type === 'purchase_in' || type === 'purchase_return' ? Number(g?.purchase_price || 0)
          : type === 'sale_out' || type === 'sale_return' ? Number(g?.sale_price || 0) : 0
        next.price = p
      }
      if (patch.qty !== undefined || patch.price !== undefined) next.amount = Number(next.qty || 0) * Number(next.price || 0)
      items[idx] = next
      return { ...f, items }
    })
  }

  const addScanned = (g: any) => {
    setForm((f: any) => {
      const items = [...(f.items || [])]
      const idx = items.findIndex((i: Item) => Number(i.goods_id) === Number(g.id))
      if (idx >= 0) {
        const qty = Number(items[idx].qty || 0) + 1
        items[idx] = { ...items[idx], qty, amount: qty * Number(items[idx].price || 0) }
      } else {
        const price = type === 'purchase_in' || type === 'purchase_return' ? Number(g.purchase_price || 0)
          : type === 'sale_out' || type === 'sale_return' ? Number(g.sale_price || 0) : 0
        const item = { goods_id: Number(g.id), qty: 1, price, amount: price, remark: '', extra: {} }
        const empty = items.findIndex((i: Item) => !i.goods_id)
        if (empty >= 0) items[empty] = item
        else items.push(item)
      }
      return { ...f, items }
    })
    toast(`已添加：${g.name}`)
    setTimeout(() => scanRef.current?.focus(), 0)
  }

  const scan = async () => {
    const value = scanValue.trim()
    if (!value) return
    try {
      const g = await call<any>('barcode.lookup', { value })
      if (!g || !g.enabled) { toast(`未找到启用商品：${value}`, 'err'); return }
      addScanned(g)
    } catch (e: any) { toast(e.message, 'err') }
    setScanValue('')
  }

  const printDoc = async (row: any) => {
    try {
      const items = await call<any[]>('db.list', { table: 'doc_items', opts: { where: 'doc_id=?', params: [row.id], order: 'id ASC' } })
      const partner = partners.find((p) => p.id === row.partner_id)?.name || ''
      const warehouseName = warehouses.find((w) => w.id === row.warehouse_id)?.name || ''
      const html = docPrintHtml({ ...row, partnerName: partner, warehouseName }, items, goods, config)
      await printPreview(html, `${meta.label} ${row.no}`)
    } catch (e: any) { toast(e.message, 'err') }
  }

  const exportColumns = [
    { title: '单据编号', key: 'no' }, { title: '日期', key: 'date' },
    ...(needPartner ? [{ title: '往来单位', key: 'partnerName' }] : []),
    ...(needWarehouse ? [{ title: '仓库', key: 'warehouseName' }] : []),
    { title: '数量', key: 'total_qty' }, { title: '金额', key: 'total_amount' },
    { title: '状态', key: 'status' }, { title: '经办人', key: 'operator' }, { title: '备注', key: 'remark' },
  ]

  const save = async () => {
    try {
      const items = form.items.filter((i: Item) => i.goods_id !== '' && Number(i.qty) > 0)
        .map((i: Item) => ({
          goods_id: Number(i.goods_id), qty: Number(i.qty), price: Number(i.price),
          amount: Number(i.qty) * Number(i.price), remark: i.remark || '', extra: i.extra || {},
        }))
      if (needPartner && !form.partner_id) throw new Error('请选择往来单位')
      if (needWarehouse && !form.warehouse_id) throw new Error('请选择仓库')
      if (type === 'stock_transfer' && form.warehouse_id === form.to_warehouse_id) throw new Error('调出与调入仓库不能相同')
      if (type === 'receipt' || type === 'payment') {
        if (!form.extra?.docId) throw new Error('请选择要核销的单据')
        const linked = links.find((l) => l.id === Number(form.extra.docId))
        if (linked && Number(form.total) > Number(linked.remain) + 0.01) throw new Error(`核销金额不能超过剩余金额 ${fmtMoney(linked.remain)}`)
      }
      const payload = {
        ...form, items, total_qty: items.reduce((s: number, i: any) => s + i.qty, 0),
        total_amount: type === 'receipt' || type === 'payment'
          ? Number(form.total || 0)
          : items.reduce((s: number, i: any) => s + i.amount, 0),
      }
      if (editing) await call('doc.update', { id: editing.id, ...payload })
      else await call('doc.create', payload)
      toast(editing ? '单据已保存' : '单据已创建')
      setOpen(false); load()
    } catch (e: any) { toast(e.message || '保存失败', 'err') }
  }

  const act = async (action: string, id: number, msg: string) => {
    try { await call(action, { id }); toast(msg); load() } catch (e: any) { toast(e.message, 'err') }
  }
  const removeDraft = async (id: number) => {
    try { await call('db.remove', { table: 'docs', id }); toast('已删除'); load() } catch (e: any) { toast(e.message, 'err') }
  }

  const filtered = rows.filter((r: any) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false
    if (!keyword) return true
    const k = keyword.toLowerCase()
    return String(r.no).toLowerCase().includes(k) || String(r.partnerName).toLowerCase().includes(k) || String(r.remark || '').toLowerCase().includes(k)
  })

  const isCash = type === 'receipt' || type === 'payment' || type === 'expense'
  const isCount = type === 'stock_check'

  return (
    <>
      <div className="page-head">
        <div><h2>{meta.label}</h2><p>共 {rows.length} 张单据 · 编号规则由系统设置控制</p></div>
        <Button variant="primary" onClick={openNew}>+ 新建{meta.label}</Button>
      </div>

      <Card>
        <Toolbar>
          <input placeholder="搜索单号 / 往来单位 / 备注" value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 240 }} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">全部状态</option>
            {workflow.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] || s}</option>)}
          </select>
          <span className="small muted">已确认单据将自动更新库存与财务数据</span>
          <span style={{ flex: 1 }} />
          <ExportButtons name={meta.label} rows={filtered} columns={exportColumns} />
        </Toolbar>
        <DataTable
          columns={[
            { title: '单据编号', key: 'no', width: 160 },
            { title: '日期', key: 'date', width: 110 },
            ...(needPartner ? [{ title: '往来单位', key: 'partnerName' }] : []),
            ...(needWarehouse ? [{ title: '仓库', key: 'warehouseName', width: 110 }] : []),
            { title: '数量', key: 'total_qty', align: 'right' as const, width: 100, render: (r: any) => Number(r.total_qty || 0).toLocaleString() },
            { title: '金额', key: 'total_amount', align: 'right' as const, width: 140, render: (r: any) => `¥ ${fmtMoney(r.total_amount)}` },
            { title: '状态', key: 'status', width: 92, render: (r: any) => <Badge tone={toneOf(r.status)}>{STATUS_LABEL[r.status] || r.status}</Badge> },
            {
              title: '操作', key: 'ops', width: 260, render: (r: any) => (
                <div style={{ display: 'flex', gap: 4 }}>
                  <button className="link-btn" onClick={(e) => { e.stopPropagation(); printDoc(r) }}>打印</button>
                  {r.status === 'draft' && <>
                    <button className="link-btn" onClick={(e) => { e.stopPropagation(); openEdit(r) }}>编辑</button>
                    <button className="link-btn" onClick={(e) => { e.stopPropagation(); act('doc.confirm', r.id, '单据已确认并过账') }}>确认</button>
                  </>}
                  {r.status === 'confirmed' && workflow.includes('void') &&
                    <button className="link-btn danger" onClick={(e) => { e.stopPropagation(); act('doc.void', r.id, '单据已作废并回滚') }}>作废</button>}
                  {r.status === 'draft' &&
                    <button className="link-btn danger" onClick={(e) => { e.stopPropagation(); removeDraft(r.id) } }>删除</button>}
                </div>
              ),
            },
          ]}
          rows={filtered}
          emptyText={loading ? '加载中…' : '暂无单据，点击右上角新建'}
        />
      </Card>

      {open && (
        <Modal title={`${editing ? '编辑' : '新建'}${meta.label}`} onClose={() => setOpen(false)} width={isCash ? 620 : 940}
          footer={<>
            <Button onClick={() => setOpen(false)}>取消</Button>
            <Button variant="primary" onClick={save}>保存单据</Button>
          </>}>
          <div className="form-grid cols-3">
            <Field label="单据编号"><input value={form.no || ''} readOnly style={{ background: '#f8fafc' }} /></Field>
            <Field label="单据日期" required><input type="date" value={form.date || ''} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            {needPartner && <Field label={['receipt', 'payment'].includes(type) ? '往来单位' : (['purchase_in', 'purchase_return'].includes(type) ? '供应商' : '客户')} required>
              <select value={form.partner_id || ''} onChange={(e) => setForm({ ...form, partner_id: e.target.value ? Number(e.target.value) : '' })}>
                <option value="">请选择</option>
                {partners.filter((p) => ['receipt', 'payment'].includes(type) ? true : (['purchase_in', 'purchase_return'].includes(type) ? p.kind !== 'customer' : p.kind !== 'supplier')).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>}
            {needWarehouse && <Field label={type === 'stock_transfer' ? '调出仓库' : '仓库'} required>
              <select value={form.warehouse_id || ''} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value ? Number(e.target.value) : '' })}>
                <option value="">请选择</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>}
            {type === 'stock_transfer' && <Field label="调入仓库" required>
              <select value={form.to_warehouse_id || ''} onChange={(e) => setForm({ ...form, to_warehouse_id: e.target.value ? Number(e.target.value) : '' })}>
                <option value="">请选择</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>}
            <Field label="经办人"><input value={form.operator || ''} onChange={(e) => setForm({ ...form, operator: e.target.value })} /></Field>
          </div>

          {isCash && (
            <>
              <div className="section-caption">核销信息</div>
              <div className="form-grid cols-3">
                <Field label={type === 'receipt' ? '核销销售单' : type === 'payment' ? '核销采购单' : '费用项目'} required={type !== 'expense'}>
                  {type === 'expense' ? (
                    <input value={form.extra?.expenseItem || ''} placeholder="如：办公租金" onChange={(e) => setForm({ ...form, extra: { ...form.extra, expenseItem: e.target.value } })} />
                  ) : (
                    <select value={form.extra?.docId || ''} onChange={(e) => setForm({ ...form, extra: { ...form.extra, docId: e.target.value ? Number(e.target.value) : '' } })}>
                      <option value="">请选择</option>
                      {links.map((l) => <option key={l.id} value={l.id}>{l.no} · 剩余 ¥{fmtMoney(l.remain)}</option>)}
                    </select>
                  )}
                </Field>
                <Field label={type === 'receipt' ? '收款金额' : type === 'payment' ? '付款金额' : '支出金额'} required>
                  <input type="number" step="0.01" value={form.total ?? ''} onChange={(e) => setForm({ ...form, total: e.target.value })} />
                </Field>
                <Field label="收付方式">
                  <select value={form.extra?.method || '现金'} onChange={(e) => setForm({ ...form, extra: { ...form.extra, method: e.target.value } })}>
                    {['现金', '银行转账', '微信', '支付宝', '其他'].map((m) => <option key={m}>{m}</option>)}
                  </select>
                </Field>
              </div>
            </>
          )}

          {!isCash && (
            <>
              <div className="section-caption">扫码录入</div>
              <div className="scan-bar">
                <span className="scan-icon">▣</span>
                <input ref={scanRef} autoFocus value={scanValue} placeholder="扫码枪扫描商品条码 / 输入商品编码，按回车添加"
                  onChange={(e) => setScanValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); scan() } }} />
                <span className="small muted">重复扫描累加数量</span>
              </div>
              <div className="section-caption">明细行</div>
              <table className="items-table">
                <thead><tr>
                  <th style={{ width: '34%' }}>商品</th>
                  <th style={{ width: '13%' }}>{isCount ? '账面数量' : '数量'}</th>
                  {isCount && <th style={{ width: '13%' }}>实盘数量</th>}
                  {type !== 'work_order' && <th style={{ width: '14%' }}>单价</th>}
                  <th style={{ width: '14%' }}>金额</th>
                  <th style={{ width: '18%' }}>备注</th>
                  <th style={{ width: 44 }}></th>
                </tr></thead>
                <tbody>
                  {form.items?.map((it: Item, idx: number) => (
                    <tr key={idx}>
                      <td><select value={it.goods_id} onChange={(e) => setItem(idx, { goods_id: e.target.value ? Number(e.target.value) : '' })}>
                        <option value="">请选择商品</option>
                        {goods.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}{g.spec ? ` (${g.spec})` : ''}</option>)}
                      </select></td>
                      <td><input type="number" value={it.qty} onChange={(e) => setItem(idx, { qty: Number(e.target.value) })} /></td>
                      {isCount && <td><input type="number" value={it.extra?.target_qty ?? it.qty} onChange={(e) => setItem(idx, { extra: { ...it.extra, target_qty: Number(e.target.value) } })} /></td>}
                      {type !== 'work_order' && <td><input type="number" step="0.01" value={it.price} onChange={(e) => setItem(idx, { price: Number(e.target.value) })} /></td>}
                      <td className="num">¥ {fmtMoney(it.amount)}</td>
                      <td><input value={it.remark || ''} onChange={(e) => setItem(idx, { remark: e.target.value })} /></td>
                      <td><button className="link-btn danger" onClick={() => setForm((f: any) => ({ ...f, items: f.items.filter((_: any, i: number) => i !== idx) }))}>✕</button></td>
                    </tr>
                  ))}
                  <tr className="total-row">
                    <td colSpan={99} className="right">合计金额：¥ {fmtMoney((form.items || []).reduce((s: number, i: Item) => s + Number(i.amount || 0), 0))}</td>
                  </tr>
                </tbody>
              </table>
              <button className="link-btn mt12" onClick={() => setForm((f: any) => ({ ...f, items: [...f.items, { goods_id: '', qty: 1, price: 0, amount: 0, remark: '', extra: {} }] }))}>+ 添加明细行</button>
            </>
          )}

          <Field label="备注"><textarea rows={2} value={form.remark || ''} onChange={(e) => setForm({ ...form, remark: e.target.value })} /></Field>
          <CustomFields fields={customFields} values={form.extra || {}} onChange={(k, v) => setForm({ ...form, extra: { ...form.extra, [k]: v } })} />
        </Modal>
      )}
    </>
  )
}
