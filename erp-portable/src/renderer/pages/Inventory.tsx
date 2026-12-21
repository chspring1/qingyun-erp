import React, { useEffect, useState } from 'react'
import { Card, DataTable, Button, Stat, Badge, Toolbar, ExportButtons, toast } from '../components'
import { call, fmtMoney } from '../api'
import { useApp } from '../context'

export default function Inventory() {
  const { go } = useApp()
  const [rows, setRows] = useState<any[]>([])
  const [moves, setMoves] = useState<any[]>([])
  const [keyword, setKeyword] = useState('')
  const [scan, setScan] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const [s, m] = await Promise.all([
        call<any[]>('inventory.summary'),
        call<any[]>('db.list', { table: 'stock_moves', opts: { order: 'id DESC', limit: 30 } }),
      ])
      setRows(s); setMoves(m)
    } catch (e: any) { toast(e.message, 'err') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  const totalQty = rows.reduce((s, r) => s + Number(r.qty || 0), 0)
  const totalValue = rows.reduce((s, r) => s + Number(r.qty || 0) * Number(r.purchase_price || 0), 0)
  const low = rows.filter((r) => Number(r.safety_stock || 0) > 0 && Number(r.qty || 0) < Number(r.safety_stock))
  const filtered = rows.filter((r) => !keyword || `${r.name}${r.code}${r.barcode || ''}${r.spec}${r.warehouse}`.toLowerCase().includes(keyword.toLowerCase()))

  const scanStock = () => {
    const v = scan.trim()
    if (!v) return
    setKeyword(v)
    const hit = rows.find((r) => [r.code, r.barcode].some((x) => String(x || '') === v))
    toast(hit ? `已定位：${hit.name} · ${hit.warehouse} 现存 ${hit.qty} ${hit.unit}` : `未找到条码/编码：${v}`, hit ? 'ok' : 'err')
  }

  const exportColumns = [
    { title: '商品编码', key: 'code' }, { title: '条码', key: 'barcode' }, { title: '商品名称', key: 'name' },
    { title: '规格', key: 'spec' }, { title: '仓库', key: 'warehouse' }, { title: '现存量', key: 'qty' },
    { title: '单位', key: 'unit' }, { title: '安全库存', key: 'safety_stock' },
    { title: '成本单价', key: 'purchase_price' }, { title: '货值', key: 'value' },
  ]

  return (
    <>
      <div className="page-head">
        <div><h2>库存管理</h2><p>库存数量随出入库单据自动更新，盘点与调拨同样留痕</p></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button onClick={() => go('stock_transfer')}>仓库调拨</Button>
          <Button onClick={() => go('stock_check')}>库存盘点</Button>
        </div>
      </div>
      <div className="stats">
        <Stat label="库存记录" value={rows.length} sub="商品 × 仓库" tone="blue" />
        <Stat label="库存总量" value={totalQty.toLocaleString()} sub="所有仓库合计" />
        <Stat label="库存货值" value={`¥ ${fmtMoney(totalValue)}`} sub="按采购成本计价" tone="green" />
        <Stat label="库存预警" value={low.length} sub="低于安全库存" tone="red" />
      </div>

      {low.length > 0 && (
        <Card title="库存预警" extra={<Badge tone="red">{low.length} 条</Badge>}>
          <div className="grid-3">
            {low.slice(0, 6).map((r, i) => (
              <div key={i} style={{ border: '1px solid #fecaca', background: '#fff7f7', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ fontWeight: 700 }}>{r.name}</div>
                <div className="small muted mt12">现存 {r.qty} {r.unit} · 安全库存 {r.safety_stock} {r.unit}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="库存明细">
        <Toolbar>
          <input placeholder="搜索商品 / 仓库" value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 220 }} />
          <input className="scan-input" placeholder="扫码查询库存，回车定位" value={scan}
            onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') scanStock() }} style={{ width: 220 }} />
          <span style={{ flex: 1 }} />
          <ExportButtons name="库存明细" rows={filtered} columns={exportColumns} />
        </Toolbar>
        <DataTable columns={[
          { title: '商品编码', key: 'code', width: 110 },
          { title: '条码', key: 'barcode', width: 120 },
          { title: '商品名称', key: 'name' },
          { title: '规格', key: 'spec', width: 140 },
          { title: '仓库', key: 'warehouse', width: 120 },
          { title: '现存量', key: 'qty', width: 100, align: 'right', render: (r: any) => <b>{Number(r.qty).toLocaleString()}</b> },
          { title: '单位', key: 'unit', width: 70 },
          { title: '安全库存', key: 'safety_stock', width: 100, align: 'right' },
          { title: '成本单价', key: 'purchase_price', width: 110, align: 'right', render: (r: any) => fmtMoney(r.purchase_price) },
          { title: '货值', key: 'value', width: 130, align: 'right', render: (r: any) => fmtMoney(Number(r.qty) * Number(r.purchase_price)) },
          { title: '状态', key: 'flag', width: 90, render: (r: any) => Number(r.qty) < Number(r.safety_stock) && Number(r.safety_stock) > 0 ? <Badge tone="red">偏低</Badge> : <Badge tone="green">正常</Badge> },
        ]} rows={filtered} emptyText={loading ? '加载中…' : '暂无库存，请先做采购入库'} />
      </Card>

      <Card title="最近库存流水">
        <DataTable columns={[
          { title: '日期', key: 'date', width: 110 },
          { title: '单据类型', key: 'doc_type', width: 120, render: (r: any) => r.doc_type },
          { title: '单号', key: 'doc_no', width: 160 },
          { title: '入库', key: 'qty_in', width: 90, align: 'right', render: (r: any) => r.qty_in || '-' },
          { title: '出库', key: 'qty_out', width: 90, align: 'right', render: (r: any) => r.qty_out || '-' },
          { title: '结存', key: 'balance', width: 90, align: 'right' },
          { title: '备注', key: 'remark' },
        ]} rows={moves} />
      </Card>
    </>
  )
}
