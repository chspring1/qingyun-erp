import React, { useEffect, useState } from 'react'
import { call } from './api'
import { Ctx } from './context'
import { MODULES, DOC_TYPES, type AppConfig } from '../shared/config'
import Dashboard from './pages/Dashboard'
import DocPage from './pages/DocPage'
import Masters from './pages/Masters'
import Inventory from './pages/Inventory'
import Finance from './pages/Finance'
import Production from './pages/Production'
import Settings from './pages/Settings'

type NavItem = { key: string; label: string; subs?: string[] }
const NAV: { group: string; items: NavItem[] }[] = [
  { group: '工作区', items: [{ key: 'dashboard', label: '经营概览' }] },
  {
    group: '业务管理', items: [
      { key: 'purchase', label: '采购管理', subs: ['purchase_in', 'purchase_return'] },
      { key: 'sale', label: '销售管理', subs: ['sale_out', 'sale_return'] },
      { key: 'inventory', label: '库存管理', subs: ['inventory', 'stock_transfer', 'stock_check', 'goods', 'warehouses'] },
      { key: 'production', label: '生产制造', subs: ['production', 'work_order', 'material_issue', 'product_in'] },
    ],
  },
  {
    group: '财务与基础', items: [
      { key: 'finance', label: '财务管理', subs: ['finance', 'receipt', 'payment', 'expense'] },
      { key: 'crm', label: '客户供应商', subs: ['crm'] },
      { key: 'settings', label: '系统设置', subs: ['settings'] },
    ],
  },
]

const SUB_LABEL: Record<string, string> = {
  inventory: '库存总览', stock_transfer: '仓库调拨', stock_check: '库存盘点',
  goods: '商品档案', warehouses: '仓库档案', production: '生产总览',
  work_order: '生产工单', material_issue: '生产领料', product_in: '成品入库',
  finance: '财务总览', receipt: '收款单', payment: '付款单', expense: '费用支出',
  crm: '客户供应商', settings: '系统设置', dashboard: '经营概览',
}

function moduleOf(page: string) {
  if (DOC_TYPES[page]) return DOC_TYPES[page].module
  if (page === 'goods' || page === 'warehouses') return 'inventory'
  if (['work_order', 'material_issue', 'product_in', 'production'].includes(page)) return 'production'
  if (['receipt', 'payment', 'expense'].includes(page)) return 'finance'
  if (page === 'crm') return 'crm'
  if (page === 'settings') return 'settings'
  return page
}

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [page, setPage] = useState(() => {
    const h = window.location.hash.replace(/^#\/?/, '')
    return h || 'dashboard'
  })
  const [params, setParams] = useState<any>({})
  const [info, setInfo] = useState<any>({})

  const reloadConfig = () => { call<AppConfig>('config.get').then(setConfig).catch((e) => alert(e.message)) }
  useEffect(() => {
    reloadConfig()
    call('app.info').then(setInfo).catch(() => {})
  }, [])

  const go = (p: string, prm?: any) => { setPage(p); setParams(prm || {}) }

  useEffect(() => {
    if (!config) return
    const mod = moduleOf(page)
    if (mod && config.modules[mod] === false) setPage('dashboard')
  }, [config, page])

  if (!config) return <div style={{ padding: 40, color: '#64748b' }}>正在加载本地数据库…</div>

  const title = DOC_TYPES[page]?.label || SUB_LABEL[page] || MODULES[page]?.label || '经营概览'
  const moduleLabel = MODULES[moduleOf(page)]?.label || '工作区'

  const renderPage = () => {
    if (page === 'dashboard') return <Dashboard />
    if (page === 'inventory') return <Inventory />
    if (page === 'finance') return <Finance />
    if (page === 'production') return <Production />
    if (page === 'goods' || page === 'warehouses') return <Masters kind={page} />
    if (page === 'crm') return <Masters kind="partners" />
    if (page === 'settings') return <Settings />
    if (DOC_TYPES[page]) return <DocPage type={page} />
    return <Dashboard />
  }

  return (
    <Ctx.Provider value={{ config, reloadConfig, go, params, version: info.version || '', dataDir: info.dataDir || '' }}>
      <div className="app">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-logo">云</div>
            <div><div className="brand-name">轻云ERP</div><div className="brand-sub">本地部署 · 配置驱动</div></div>
          </div>
          <nav className="nav">
            {NAV.map((g) => {
              const visible = g.items.filter((it) => config.modules[it.key] !== false)
              if (!visible.length) return null
              return (
                <div key={g.group}>
                  <div className="nav-group">{g.group}</div>
                  {visible.map((it) => {
                    const active = it.subs ? it.subs.includes(page) : page === it.key
                    const target = it.subs ? it.subs[0] : it.key
                    return (
                      <React.Fragment key={it.key}>
                        <div className={`nav-item ${active ? 'active' : ''}`} onClick={() => go(target)}>
                          <span className="nav-icon">{MODULES[it.key]?.icon || '•'}</span>
                          <span>{it.label}</span>
                        </div>
                        {active && it.subs && it.subs.length > 1 && it.subs.map((s) => (
                          <div key={s} className={`nav-item ${page === s ? 'active' : ''}`} style={{ paddingLeft: 50, height: 34, fontSize: 13 }} onClick={() => go(s)}>
                            <span>{SUB_LABEL[s] || DOC_TYPES[s]?.label || s}</span>
                          </div>
                        ))}
                      </React.Fragment>
                    )
                  })}
                </div>
              )
            })}
          </nav>
          <div className="side-foot">v{info.version || '1.0.0'} · {config.company.name}</div>
        </aside>

        <main className="main">
          <header className="topbar">
            <div><h1>{title}</h1><div className="crumb">{moduleLabel} / {title}</div></div>
            <div className="user-chip">
              <span className="small">{config.company.name}</span>
              <div className="avatar">{String(config.profile.userName || '管').slice(0, 1)}</div>
              <span>{config.profile.userName || '管理员'}</span>
            </div>
          </header>
          <div className="content">{renderPage()}</div>
        </main>
      </div>
    </Ctx.Provider>
  )
}
