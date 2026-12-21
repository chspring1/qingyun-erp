import React from 'react'
import { Card, Stat, DataTable, Badge, Button, useLoad } from '../components'
import { call, fmtMoney } from '../api'
import { STATUS_LABEL, DOC_TYPES } from '../../shared/config'
import { useApp } from '../context'

const toneOf = (s: string) => s === 'confirmed' ? 'green' : s === 'void' ? 'red' : s === 'completed' ? 'blue' : 'gray'

export default function Dashboard() {
  const { go, config } = useApp()
  const { data, reload, loading } = useLoad<any>('dashboard', undefined, [])
  if (loading || !data) return <div className="muted">加载中…</div>
  const maxTrend = Math.max(1, ...data.salesTrend.map((t: any) => Number(t.v || 0)))

  return (
    <>
      <div className="page-head">
        <div><h2>经营概览</h2><p>{config.company.name} · 数据实时取自本机数据库</p></div>
        <Button variant="primary" onClick={() => go('sale')}>+ 新建销售单</Button>
      </div>

      <div className="stats">
        <Stat label="今日销售额" value={`¥ ${fmtMoney(data.todaySale)}`} sub="已确认销售出库" tone="blue" />
        <Stat label="本月销售额" value={`¥ ${fmtMoney(data.monthSale)}`} sub="当月累计" tone="green" />
        <Stat label="应收余额" value={`¥ ${fmtMoney(data.ar)}`} sub="客户未结款" tone="amber" />
        <Stat label="应付余额" value={`¥ ${fmtMoney(data.ap)}`} sub="供应商未付款" tone="red" />
      </div>
      <div className="stats">
        <Stat label="库存货值" value={`¥ ${fmtMoney(data.stockValue)}`} sub="按采购成本计价" />
        <Stat label="库存预警" value={data.lowStock} sub="低于安全库存的商品种类" tone="red" />
        <Stat label="本月采购" value={`¥ ${fmtMoney(data.monthPurchase)}`} sub="当月累计入库" tone="blue" />
        <Stat label="今日采购" value={`¥ ${fmtMoney(data.todayPurchase)}`} sub="当日入库金额" tone="green" />
      </div>

      <div className="grid-2">
        <Card title="近半年销售趋势" extra={<span className="small muted">单位：元</span>}>
          {data.salesTrend.length === 0 ? <div className="muted small">暂无销售数据</div> : data.salesTrend.map((t: any) => (
            <div className="bar-row" key={t.m}>
              <div className="bar-label">{t.m}</div>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(3, (Number(t.v) / maxTrend) * 100)}%` }} /></div>
              <div className="bar-value">{fmtMoney(t.v)}</div>
            </div>
          ))}
        </Card>
        <Card title="快捷入口">
          <div className="grid-2">
            {[
              ['purchase_in', '采购入库'], ['sale_out', '销售出库'],
              ['material_issue', '生产领料'], ['receipt', '登记收款'],
            ].map(([type, label]) => (
              <Button key={type} onClick={() => go(type)} style={{ justifyContent: 'center', height: 62 }}>{label}</Button>
            ))}
          </div>
          <div className="small muted mt12">提示：所有业务操作均在本机完成，数据保存在应用目录下的 data/erp.db。</div>
        </Card>
      </div>

      <Card title="最近单据" extra={<Button size="sm" variant="ghost" onClick={reload}>刷新</Button>}>
        <DataTable
          columns={[
            { title: '单据编号', key: 'no', width: 160 },
            { title: '类型', key: 'typeLabel', width: 100, render: (r) => r.typeLabel },
            { title: '日期', key: 'date', width: 110 },
            { title: '往来单位', key: 'partnerName', render: (r) => r.partnerName || '-' },
            { title: '金额', key: 'total_amount', align: 'right', width: 130, render: (r) => `¥ ${fmtMoney(r.total_amount)}` },
            { title: '状态', key: 'status', width: 90, render: (r) => <Badge tone={toneOf(r.status)}>{STATUS_LABEL[r.status] || r.status}</Badge> },
          ]}
          rows={data.recent}
        />
      </Card>
    </>
  )
}
