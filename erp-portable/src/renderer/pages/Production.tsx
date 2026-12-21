import React, { useEffect, useState } from 'react'
import { Card, DataTable, Button, Modal, Field, Badge, ExportButtons, toast } from '../components'
import { call, db, fmtMoney } from '../api'
import { useApp } from '../context'

export default function Production() {
  const { go } = useApp()
  const [boms, setBoms] = useState<any[]>([])
  const [goods, setGoods] = useState<any[]>([])
  const [wo, setWo] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<any>({})
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const [b, g, w, bi] = await Promise.all([
        db.list('boms', { order: 'id DESC' }),
        db.list('goods', { order: 'code ASC' }),
        db.list('docs', { where: "type='work_order'", order: 'date DESC', limit: 30 }),
        db.list('bom_items', { order: 'id ASC' }),
      ])
      setBoms(b.map((x: any) => ({ ...x, extra_items: bi.filter((y: any) => y.bom_id === x.id) })))
      setGoods(g); setWo(w)
    } catch (e: any) { toast(e.message, 'err') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  const nameOf = (id: number) => goods.find((g) => g.id === id)?.name || '-'
  const openNew = () => {
    setEditing(null)
    setForm({ code: `BOM-${String(boms.length + 1).padStart(3, '0')}`, version: 'V1', qty_base: 1, remark: '', product_id: goods.find((g) => g.category === '产成品')?.id || '', items: [{ goods_id: '', qty: 1, loss_rate: 0 }] })
    setOpen(true)
  }
  const openEdit = async (b: any) => {
    const items = await db.list('bom_items', { where: 'bom_id=?', params: [b.id], order: 'id ASC' })
    setEditing(b); setForm({ ...b, items: items.length ? items : [{ goods_id: '', qty: 1, loss_rate: 0 }] }); setOpen(true)
  }
  const save = async () => {
    try {
      if (!form.product_id) throw new Error('请选择产成品')
      const items = form.items.filter((i: any) => i.goods_id)
      if (!items.length) throw new Error('至少添加一个物料')
      if (editing) {
        await db.update('boms', editing.id, { product_id: form.product_id, code: form.code, version: form.version, qty_base: form.qty_base, remark: form.remark })
        const old = await db.list('bom_items', { where: 'bom_id=?', params: [editing.id] })
        for (const o of old) await db.remove('bom_items', o.id)
        for (const i of items) await db.insert('bom_items', { bom_id: editing.id, goods_id: i.goods_id, qty: i.qty, loss_rate: i.loss_rate })
      } else {
        const id = await db.insert('boms', { product_id: form.product_id, code: form.code, version: form.version, qty_base: form.qty_base, remark: form.remark, extra: {} })
        for (const i of items) await db.insert('bom_items', { bom_id: id, goods_id: i.goods_id, qty: i.qty, loss_rate: i.loss_rate })
      }
      toast('BOM 已保存'); setOpen(false); load()
    } catch (e: any) { toast(e.message || '保存失败', 'err') }
  }

  return (
    <>
      <div className="page-head">
        <div><h2>生产制造</h2><p>BOM 定义物料构成，工单驱动领料与成品入库</p></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="primary" onClick={openNew}>+ 新建BOM</Button>
          <Button onClick={() => go('work_order')}>新建工单</Button>
        </div>
      </div>

      <Card title="生产业务流程">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {['BOM 维护', '生产工单', '生产领料', '成品入库'].map((s, i) => (
            <React.Fragment key={s}>
              <div style={{ border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: 9, padding: '12px 16px', fontWeight: 600, color: '#1d4ed8' }}>{s}</div>
              {i < 3 && <span className="muted">→</span>}
            </React.Fragment>
          ))}
          <span className="small muted" style={{ marginLeft: 12 }}>领料与入库单据确认后自动扣减/增加库存</span>
        </div>
      </Card>

      <Card title="物料清单 BOM" extra={<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="small muted">共 {boms.length} 条</span>
        <ExportButtons name="物料清单" rows={boms.map((b: any) => ({ ...b, productName: nameOf(b.product_id) }))} columns={[{ title: 'BOM编码', key: 'code' }, { title: '产成品', key: 'productName' }, { title: '版本', key: 'version' }, { title: '基准数量', key: 'qty_base' }, { title: '备注', key: 'remark' }]} /></div>}>
        <DataTable columns={[
          { title: 'BOM编码', key: 'code', width: 140 },
          { title: '产成品', key: 'product', width: 180, render: (r: any) => nameOf(r.product_id) },
          { title: '版本', key: 'version', width: 80 },
          { title: '基准数量', key: 'qty_base', width: 100, align: 'right' },
          { title: '物料构成', key: 'items', render: (r: any) => {
            const list = Array.isArray(r.extra_items) ? r.extra_items : []
            return list.length ? list.map((i: any) => `${nameOf(i.goods_id)} ×${i.qty}`).join('、') : <span className="muted small">点击编辑查看</span>
          } },
          { title: '备注', key: 'remark' },
          { title: '操作', key: 'ops', width: 100, render: (r: any) => <button className="link-btn" onClick={() => openEdit(r)}>编辑</button> },
        ]} rows={boms} emptyText={loading ? '加载中…' : '暂无 BOM'} />
      </Card>

      <Card title="生产工单" extra={<ExportButtons name="生产工单" rows={wo} columns={[{ title: '工单号', key: 'no' }, { title: '日期', key: 'date' }, { title: '数量', key: 'total_qty' }, { title: '状态', key: 'status' }, { title: '备注', key: 'remark' }]} />}>
        <DataTable columns={[
          { title: '工单号', key: 'no', width: 160 },
          { title: '日期', key: 'date', width: 110 },
          { title: '数量', key: 'total_qty', width: 90, align: 'right' },
          { title: '状态', key: 'status', width: 100, render: (r: any) => <Badge tone={r.status === 'confirmed' ? 'green' : r.status === 'void' ? 'red' : 'gray'}>{r.status === 'draft' ? '草稿' : r.status === 'confirmed' ? '已确认' : '已作废'}</Badge> },
          { title: '备注', key: 'remark' },
        ]} rows={wo} emptyText="暂无工单" />
      </Card>

      {open && (
        <Modal title={`${editing ? '编辑' : '新建'} BOM`} onClose={() => setOpen(false)} width={840}
          footer={<><Button onClick={() => setOpen(false)}>取消</Button><Button variant="primary" onClick={save}>保存</Button></>}>
          <div className="form-grid">
            <Field label="BOM编码" required><input value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="产成品" required><select value={form.product_id || ''} onChange={(e) => setForm({ ...form, product_id: Number(e.target.value) })}>
              <option value="">请选择</option>{goods.filter((g) => g.category === '产成品' || g.sale_price > 0).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select></Field>
            <Field label="版本"><input value={form.version || ''} onChange={(e) => setForm({ ...form, version: e.target.value })} /></Field>
            <Field label="基准产量"><input type="number" value={form.qty_base || 1} onChange={(e) => setForm({ ...form, qty_base: Number(e.target.value) })} /></Field>
          </div>
          <div className="section-caption">物料明细</div>
          <table className="items-table">
            <thead><tr><th>物料</th><th>单位用量</th><th>损耗率(%)</th><th>参考成本</th><th></th></tr></thead>
            <tbody>
              {form.items?.map((i: any, idx: number) => (
                <tr key={idx}>
                  <td><select value={i.goods_id} onChange={(e) => setForm({ ...form, items: form.items.map((x: any, n: number) => n === idx ? { ...x, goods_id: Number(e.target.value) } : x) })}>
                    <option value="">请选择物料</option>{goods.filter((g) => !g.sale_price).map((g) => <option key={g.id} value={g.id}>{g.name} ({g.spec || g.code})</option>)}
                  </select></td>
                  <td><input type="number" step="0.01" value={i.qty} onChange={(e) => setForm({ ...form, items: form.items.map((x: any, n: number) => n === idx ? { ...x, qty: Number(e.target.value) } : x) })} /></td>
                  <td><input type="number" step="0.01" value={i.loss_rate || 0} onChange={(e) => setForm({ ...form, items: form.items.map((x: any, n: number) => n === idx ? { ...x, loss_rate: Number(e.target.value) } : x) })} /></td>
                  <td className="num">¥ {fmtMoney((goods.find((g) => g.id === Number(i.goods_id))?.purchase_price || 0) * Number(i.qty || 0))}</td>
                  <td><button className="link-btn danger" onClick={() => setForm({ ...form, items: form.items.filter((_: any, n: number) => n !== idx) })}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="link-btn mt12" onClick={() => setForm({ ...form, items: [...form.items, { goods_id: '', qty: 1, loss_rate: 0 }] })}>+ 添加物料</button>
          <Field label="备注"><textarea rows={2} value={form.remark || ''} onChange={(e) => setForm({ ...form, remark: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  )
}
