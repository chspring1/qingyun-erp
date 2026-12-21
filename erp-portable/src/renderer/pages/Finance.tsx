import React, { useEffect, useState } from 'react'
import { Card, DataTable, Button, Stat, Badge, ExportButtons, toast } from '../components'
import { call, fmtMoney } from '../api'
import { useApp } from '../context'

const CATEGORY: Record<string, string> = {
  receivable: '应收账款', payable: '应付账款', receipt: '收款', payment: '付款', expense: '费用支出',
}

export default function Finance() {
  const { go } = useApp()
  const [data, setData] = useState<any>(null)
  const [tab, setTab] = useState('balance')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try { setData(await call('finance.summary')) } catch (e: any) { toast(e.message, 'err') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, []) // eslint-disable-line
  if (loading || !data) return <div className="muted">加载中…</div>

  const maxBal = Math.max(1, ...data.balances.flatMap((b: any) => [Math.abs(b.ar), Math.abs(b.ap)]))
  const arTotal = data.balances.reduce((s: number, b: any) => s + b.ar, 0)
  const apTotal = data.balances.reduce((s: number, b: any) => s + b.ap, 0)

  return (
    <>
      <div className="page-head">
        <div><h2>财务管理</h2><p>应收应付由业务单据自动生成，收付款单核销后自动冲减</p></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button onClick={() => go('receipt')}>收款单</Button>
          <Button onClick={() => go('payment')}>付款单</Button>
          <Button onClick={() => go('expense')}>费用支出</Button>
        </div>
      </div>

      <div className="stats">
        <Stat label="应收合计" value={`¥ ${fmtMoney(arTotal)}`} sub="客户未结款" tone="amber" />
        <Stat label="应付合计" value={`¥ ${fmtMoney(apTotal)}`} sub="供应商未付款" tone="red" />
        <Stat label="累计销售收入" value={`¥ ${fmtMoney(data.income)}`} sub="已确认销售" tone="blue" />
        <Stat label="累计采购成本" value={`¥ ${fmtMoney(data.cost)}`} sub="已确认采购" tone="green" />
      </div>

      <div className="tabs">
        {[['balance', '往来单位余额'], ['ledger', '收支流水'], ['report', '经营报表']].map(([k, label]) => (
          <div key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</div>
        ))}
      </div>

      {tab === 'balance' && (
        <Card title="往来单位应收应付" extra={<ExportButtons name="往来单位余额" rows={data.balances}
          columns={[{ title: '往来单位', key: 'name' }, { title: '身份', key: 'kind' }, { title: '应收余额', key: 'ar' }, { title: '应付余额', key: 'ap' }]} />}>
          <DataTable columns={[
            { title: '往来单位', key: 'name' },
            { title: '身份', key: 'kind', width: 100, render: (r: any) => <Badge tone={r.kind === 'customer' ? 'blue' : 'amber'}>{r.kind === 'customer' ? '客户' : '供应商'}</Badge> },
            { title: '应收余额', key: 'ar', width: 150, align: 'right', render: (r: any) => <span style={{ color: r.ar > 0 ? '#d97706' : undefined }}>¥ {fmtMoney(r.ar)}</span> },
            { title: '应付余额', key: 'ap', width: 150, align: 'right', render: (r: any) => <span style={{ color: r.ap > 0 ? '#dc2626' : undefined }}>¥ {fmtMoney(r.ap)}</span> },
            { title: '应收占比', key: 'bar', width: 180, render: (r: any) => <div className="bar-track" style={{ height: 7 }}><div className="bar-fill" style={{ width: `${Math.max(0, r.ar / maxBal * 100)}%` }} /></div> },
          ]} rows={data.balances} />
        </Card>
      )}

      {tab === 'ledger' && (
        <Card title="财务流水" extra={<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="small muted">共 {data.ledger.length} 条</span>
          <ExportButtons name="财务流水" rows={data.ledger}
            columns={[{ title: '日期', key: 'date' }, { title: '类别', key: 'category' }, { title: '往来单位', key: 'partnerName' }, { title: '金额', key: 'amount' }, { title: '收付方式', key: 'method' }, { title: '备注', key: 'remark' }]} /></div>}>
          <DataTable columns={[
            { title: '日期', key: 'date', width: 110 },
            { title: '类别', key: 'category', width: 110, render: (r: any) => <Badge tone={r.direction === 'in' ? 'blue' : 'amber'}>{CATEGORY[r.category] || r.category}</Badge> },
            { title: '往来单位', key: 'partnerName', width: 200 },
            { title: '金额', key: 'amount', width: 140, align: 'right', render: (r: any) => `¥ ${fmtMoney(r.amount)}` },
            { title: '收付方式', key: 'method', width: 110, render: (r: any) => r.method || '-' },
            { title: '备注', key: 'remark' },
          ]} rows={data.ledger} />
        </Card>
      )}

      {tab === 'report' && (
        <>
          <div className="grid-2">
            <Card title="经营利润（简表）">
              <table className="table">
                <tbody>
                  <tr><td>销售收入</td><td className="right">¥ {fmtMoney(data.income)}</td></tr>
                  <tr><td>减：采购成本</td><td className="right">¥ {fmtMoney(data.cost)}</td></tr>
                  <tr><td>减：费用支出</td><td className="right">¥ {fmtMoney(data.expense)}</td></tr>
                  <tr style={{ background: '#f8fafc', fontWeight: 700 }}><td>经营利润</td><td className="right">¥ {fmtMoney(data.profit)}</td></tr>
                </tbody>
              </table>
              <div className="small muted mt12">说明：本表按收付实现口径的简化统计，适用于小型团队快速查看经营情况。</div>
            </Card>
            <Card title="说明">
              <div className="small" style={{ lineHeight: 1.9 }}>
                <div>· 采购入库确认后自动生成应付账款</div>
                <div>· 销售出库确认后自动生成应收账款</div>
                <div>· 收款单/付款单选择对应单据核销后冲减余额</div>
                <div>· 退货单以负数冲销对应应收应付</div>
                <div>· 单据作废时自动回滚库存与财务流水</div>
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
