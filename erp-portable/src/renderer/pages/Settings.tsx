import React, { useEffect, useState } from 'react'
import { Card, Button, Field, Modal, Badge, toast, DataTable, Toolbar } from '../components'
import { call } from '../api'
import { exportAll } from '../export'
import { samplePrintHtml, printPreview } from '../print'
import { MODULES, DOC_TYPES, STATUS_LABEL, type CustomField, type FieldType, type NumberRule } from '../../shared/config'
import { useApp } from '../context'

const FIELD_ENTITIES: Record<string, string> = {
  goods: '商品档案', partners: '客户供应商', purchase_in: '采购入库', sale_out: '销售出库',
  purchase_return: '采购退货', sale_return: '销售退货', work_order: '生产工单',
  receipt: '收款单', payment: '付款单',
}

export default function Settings() {
  const { config, reloadConfig, version, dataDir } = useApp()
  const [tab, setTab] = useState('modules')
  const [draft, setDraft] = useState<any>(null)
  const [info, setInfo] = useState<any>(null)
  const [fieldEntity, setFieldEntity] = useState('goods')
  const [fieldModal, setFieldModal] = useState<CustomField | null>(null)
  const [fieldIdx, setFieldIdx] = useState(-1)

  useEffect(() => { setDraft(JSON.parse(JSON.stringify(config))); call('app.info').then(setInfo) }, [config]) // eslint-disable-line

  const save = async () => {
    try { await call('config.save', draft); reloadConfig(); toast('配置已保存') } catch (e: any) { toast(e.message, 'err') }
  }

  if (!draft) return <div className="muted">加载中…</div>

  const updateNumber = (type: string, patch: Partial<NumberRule>) => {
    setDraft({ ...draft, numbering: { ...draft.numbering, [type]: { ...draft.numbering[type], ...patch } } })
  }
  const saveField = () => {
    if (!fieldModal?.key || !fieldModal?.label) { toast('请填写字段标识和名称', 'err'); return }
    const list = [...(draft.fields[fieldEntity] || [])]
    if (fieldIdx >= 0) list[fieldIdx] = fieldModal
    else if (list.some((f) => f.key === fieldModal.key)) { toast('字段标识重复', 'err'); return }
    else list.push(fieldModal)
    setDraft({ ...draft, fields: { ...draft.fields, [fieldEntity]: list } })
    setFieldModal(null)
  }

  return (
    <>
      <div className="page-head">
        <div><h2>系统设置</h2><p>改配置不改代码 —— 模块、编号、字段与流程均可按业务场景调整</p></div>
        <Button variant="primary" onClick={save}>保存设置</Button>
      </div>

      <div className="tabs">
        {[
          ['modules', '模块管理'], ['numbering', '单据编号'], ['fields', '自定义字段'],
          ['workflow', '状态流转'], ['company', '公司信息'], ['print', '打印模板'], ['data', '数据管理'],
        ].map(([k, label]) => <div key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</div>)}
      </div>

      {tab === 'modules' && (
        <Card title="业务模块开关" extra={<span className="small muted">关闭后左侧导航不再显示，业务数据仍然保留</span>}>
          <div className="grid-2">
            <div>
              {Object.entries(MODULES).filter(([k]) => k !== 'dashboard' && k !== 'settings').map(([k, m]) => (
                <div className="toggle" key={k}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{m.label}</div>
                    <div className="t-desc">{m.desc}</div>
                  </div>
                  <input type="checkbox" checked={!!draft.modules[k]} onChange={(e) => setDraft({ ...draft, modules: { ...draft.modules, [k]: e.target.checked } })} />
                </div>
              ))}
            </div>
            <div style={{ padding: '0 0 0 22px', borderLeft: '1px solid var(--border)' }}>
              <div className="small muted" style={{ lineHeight: 2 }}>
                <div><b>适配不同业务场景</b></div>
                <div>· 纯贸易公司：关闭「生产制造」</div>
                <div>· 制造工厂：启用全部模块</div>
                <div>· 只做零售：关闭「采购管理」「生产制造」</div>
                <div>· 需要多字段：在「自定义字段」中增加</div>
                <div>· 编号规则不同：在「单据编号」中修改前缀与格式</div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {tab === 'numbering' && (
        <Card title="单据编号规则" extra={<span className="small muted">格式变量：{'{prefix}'} {'{yyyy}'} {'{mm}'} {'{seq:4}'}</span>}>
          <DataTable columns={[
            { title: '单据类型', key: 'label', width: 150, render: (r: any) => r.label },
            { title: '前缀', key: 'prefix', width: 110, render: (r: any) => <input value={r.rule.prefix || ''} onChange={(e) => updateNumber(r.key, { prefix: e.target.value })} style={{ width: 80, border: '1px solid var(--border)', borderRadius: 5, padding: 5 }} /> },
            { title: '格式', key: 'format', render: (r: any) => <input value={r.rule.format || ''} onChange={(e) => updateNumber(r.key, { format: e.target.value })} style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 5, padding: 5 }} /> },
            { title: '当前序号', key: 'seq', width: 100, align: 'right', render: (r: any) => r.rule.seq || 0 },
            { title: '周期', key: 'period', width: 100, render: (r: any) => r.rule.period || '-' },
          ]} rows={[
            ...Object.entries(DOC_TYPES).map(([key, v]) => ({ key, label: v.label, rule: draft.numbering[key] || { prefix: '', format: '', seq: 0 } })),
            { key: 'goods', label: '商品编码', rule: draft.numbering.goods || { prefix: '', format: '', seq: 0 } },
            { key: 'partner', label: '往来单位编码', rule: draft.numbering.partner || { prefix: '', format: '', seq: 0 } },
          ].map((r) => ({ ...r, label: r.label }))} />
          <div className="small muted mt12">提示：修改格式后，下一张单据按新格式生成；序号按年月自动归零。</div>
        </Card>
      )}

      {tab === 'fields' && (
        <Card title="自定义字段" extra={<Button size="sm" variant="primary" onClick={() => { setFieldIdx(-1); setFieldModal({ key: '', label: '', type: 'text' }) }}>+ 添加字段</Button>}>
          <Toolbar>
            <select value={fieldEntity} onChange={(e) => setFieldEntity(e.target.value)}>
              {Object.entries(FIELD_ENTITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <span className="small muted">这些字段会自动出现在对应单据/档案的编辑窗口中，并保存在 extra 数据中</span>
          </Toolbar>
          <DataTable columns={[
            { title: '字段标识', key: 'key', width: 150 },
            { title: '显示名称', key: 'label', width: 160 },
            { title: '类型', key: 'type', width: 110, render: (r: any) => <Badge tone="blue">{r.type}</Badge> },
            { title: '必填', key: 'required', width: 80, render: (r: any) => r.required ? '是' : '否' },
            { title: '选项', key: 'options', render: (r: any) => (r.options || []).join(' / ') || '-' },
            { title: '操作', key: 'ops', width: 130, render: (r: any, i?: number) => (
              <div>
                <button className="link-btn" onClick={() => { const idx = (draft.fields[fieldEntity] || []).findIndex((f: any) => f.key === r.key); setFieldIdx(idx); setFieldModal({ ...r }) }}>编辑</button>
                <button className="link-btn danger" onClick={() => setDraft({ ...draft, fields: { ...draft.fields, [fieldEntity]: (draft.fields[fieldEntity] || []).filter((f: any) => f.key !== r.key) } })}>删除</button>
              </div>
            ) },
          ]} rows={draft.fields[fieldEntity] || []} emptyText="该对象尚无自定义字段" />
        </Card>
      )}

      {tab === 'workflow' && (
        <Card title="单据状态流转" extra={<span className="small muted">当前版本支持 草稿 → 已确认 → 已作废</span>}>
          <DataTable columns={[
            { title: '单据类型', key: 'label', width: 160 },
            { title: '状态序列', key: 'statuses', render: (r: any) => (r.statuses || []).map((s: string) => <Badge key={s} tone={s === 'confirmed' ? 'green' : s === 'void' ? 'red' : 'gray'}>{STATUS_LABEL[s] || s}</Badge>) },
          ]} rows={Object.entries(DOC_TYPES).map(([key, v]) => ({ key, label: v.label, statuses: draft.workflow[key] || [] }))} />
        </Card>
      )}

      {tab === 'company' && (
        <Card title="公司信息" extra={<span className="small muted">用于单据打印与报表抬头</span>}>
          <div className="form-grid">
            {Object.entries({ name: '公司名称', taxNo: '统一社会信用代码', address: '地址', phone: '电话', contact: '联系人', currency: '币种符号' }).map(([k, label]) => (
              <Field key={k} label={label}>
                <input value={draft.company[k] || ''} onChange={(e) => setDraft({ ...draft, company: { ...draft.company, [k]: e.target.value } })} />
              </Field>
            ))}
          </div>
        </Card>
      )}

      {tab === 'print' && (
        <>
          <Card title="单据打印模板" extra={<span className="small muted">所有单据共用此模板，公司信息取「公司信息」页设置</span>}>
            <div className="form-grid">
              <Field label="纸张规格">
                <select value={draft.print.paper} onChange={(e) => setDraft({ ...draft, print: { ...draft.print, paper: e.target.value } })}>
                  <option value="A4">A4</option><option value="A5">A5</option><option value="80mm">80mm 小票</option>
                </select>
              </Field>
              <Field label="正文字号" hint="单位 px，建议 10-12">
                <input type="number" min={8} max={16} value={draft.print.fontSize} onChange={(e) => setDraft({ ...draft, print: { ...draft.print, fontSize: Number(e.target.value) } })} />
              </Field>
              <Field label="打印标题" hint="留空则使用公司名称">
                <input value={draft.print.title || ''} placeholder={config.company.name} onChange={(e) => setDraft({ ...draft, print: { ...draft.print, title: e.target.value } })} />
              </Field>
              <Field label="页眉附加文字">
                <input value={draft.print.header || ''} onChange={(e) => setDraft({ ...draft, print: { ...draft.print, header: e.target.value } })} />
              </Field>
              <Field label="页脚 / 签字栏">
                <input value={draft.print.footer || ''} onChange={(e) => setDraft({ ...draft, print: { ...draft.print, footer: e.target.value } })} />
              </Field>
            </div>
            <div className="check-row">
              {[
                ['showTax', '显示税号与电话'], ['showRemark', '显示备注'],
                ['showSign', '显示签字栏'], ['showAmountWords', '显示金额大写'],
              ].map(([key, label]) => (
                <label key={key}><input type="checkbox" checked={!!draft.print[key]}
                  onChange={(e) => setDraft({ ...draft, print: { ...draft.print, [key]: e.target.checked } })} /> {label}</label>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 9, marginTop: 12 }}>
              <Button variant="primary" onClick={async () => {
                try { await printPreview(samplePrintHtml({ ...config, print: draft.print }), '打印模板预览') }
                catch (e: any) { toast(e.message, 'err') }
              }}>预览单据效果</Button>
              <span className="small muted">修改后点击右上角「保存设置」才会应用到正式打印</span>
            </div>
          </Card>
          <Card title="条码标签规格" extra={<span className="small muted">商品档案中可打印单个或全部条码标签</span>}>
            <div className="form-grid">
              <Field label="标签宽度（mm）"><input type="number" min={30} max={100} value={draft.print.labelWidth} onChange={(e) => setDraft({ ...draft, print: { ...draft.print, labelWidth: Number(e.target.value) } })} /></Field>
              <Field label="标签高度（mm）"><input type="number" min={20} max={80} value={draft.print.labelHeight} onChange={(e) => setDraft({ ...draft, print: { ...draft.print, labelHeight: Number(e.target.value) } })} /></Field>
            </div>
            <div className="small muted mt12">条码采用 Code128 标准，扫码枪无需额外设置即可识别商品条码或编码。</div>
          </Card>
        </>
      )}

      {tab === 'data' && (
        <>
          <div className="grid-2">
            <Card title="数据备份与还原">
              <div className="small muted" style={{ lineHeight: 2 }}>
                <div>数据库文件：{info?.dbPath || '-'}</div>
                <div>数据目录：{info?.dataDir || '-'}</div>
                <div>程序版本：v{info?.version || version}</div>
              </div>
              <div style={{ display: 'flex', gap: 9, marginTop: 16 }}>
                <Button variant="primary" onClick={async () => { try { const p = await call('backup'); toast(p ? `已备份到 ${p}` : '已取消') } catch (e: any) { toast(e.message, 'err') } }}>备份数据库</Button>
                <Button onClick={async () => { try { const ok = await call('restore'); if (ok) { toast('还原成功，请重启客户端'); reloadConfig() } } catch (e: any) { toast(e.message, 'err') } }}>还原备份</Button>
                <Button onClick={() => call('app.openDir', { path: info?.dataDir })}>打开数据目录</Button>
                <Button onClick={async () => {
                  try { const p = await exportAll(); toast(p ? `已导出到 ${p}` : '已取消') } catch (e: any) { toast(e.message, 'err') }
                }}>导出全量数据</Button>
              </div>
            </Card>
            <Card title="初始化演示数据">
              <div className="small muted" style={{ lineHeight: 1.9 }}>
                会清空当前所有业务数据，写入一套完整的示例：供应商、客户、商品、BOM、采购/销售/领料/入库/收付款单据。
              </div>
              <div style={{ display: 'flex', gap: 9, marginTop: 16 }}>
                <Button onClick={async () => {
                  if (!window.confirm('确定清空所有业务数据？档案、单据、库存、财务流水都会被删除，且不可撤销。')) return
                  try { await call('data.clear'); toast('业务数据已清空'); reloadConfig() } catch (e: any) { toast(e.message, 'err') }
                }}>清空业务数据</Button>
                <Button variant="danger" onClick={async () => {
                  if (!window.confirm('确定清空现有业务数据并重建演示数据？此操作不可撤销。')) return
                  try { await call('demo.init'); toast('演示数据已生成'); reloadConfig() } catch (e: any) { toast(e.message, 'err') }
                }}>重建演示数据</Button>
              </div>
            </Card>
          </div>
        </>
      )}

      {fieldModal && (
        <Modal title={fieldIdx >= 0 ? '编辑字段' : '添加自定义字段'} onClose={() => setFieldModal(null)} width={560}
          footer={<><Button onClick={() => setFieldModal(null)}>取消</Button><Button variant="primary" onClick={saveField}>确定</Button></>}>
          <div className="form-grid">
            <Field label="字段标识" required hint="英文/数字，如 buyer、color"><input value={fieldModal.key} onChange={(e) => setFieldModal({ ...fieldModal, key: e.target.value })} /></Field>
            <Field label="显示名称" required><input value={fieldModal.label} onChange={(e) => setFieldModal({ ...fieldModal, label: e.target.value })} /></Field>
            <Field label="字段类型">
              <select value={fieldModal.type} onChange={(e) => setFieldModal({ ...fieldModal, type: e.target.value as FieldType })}>
                {['text', 'number', 'select', 'date', 'textarea', 'checkbox'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="提示文字"><input value={fieldModal.placeholder || ''} onChange={(e) => setFieldModal({ ...fieldModal, placeholder: e.target.value })} /></Field>
            <Field label="默认值"><input value={String(fieldModal.defaultValue ?? '')} onChange={(e) => setFieldModal({ ...fieldModal, defaultValue: e.target.value })} /></Field>
            <Field label="是否必填">
              <select value={fieldModal.required ? '1' : '0'} onChange={(e) => setFieldModal({ ...fieldModal, required: e.target.value === '1' })}>
                <option value="0">否</option><option value="1">是</option>
              </select>
            </Field>
          </div>
          {fieldModal.type === 'select' && <Field label="选项（用逗号分隔）"><input value={(fieldModal.options || []).join(',')} onChange={(e) => setFieldModal({ ...fieldModal, options: e.target.value.split(',').filter(Boolean) })} /></Field>}
        </Modal>
      )}
    </>
  )
}
