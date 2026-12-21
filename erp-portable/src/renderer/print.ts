import { call } from './api'
import { DOC_TYPES, STATUS_LABEL, type AppConfig } from '../shared/config'
import { code128Svg } from './barcode'

export function esc(v: any): string {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const CN_NUM = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
export function amountInWords(n: number): string {
  const v = Math.abs(Number(n || 0))
  if (!v) return '零元整'
  const integer = Math.floor(v)
  const cents = Math.round((v - integer) * 100)
  const section = (num: number) => {
    let s = ''
    const digits = String(num).split('').reverse()
    const units = ['', '拾', '佰', '仟']
    let zero = false
    for (let i = digits.length - 1; i >= 0; i--) {
      const d = Number(digits[i])
      if (d === 0) { zero = true; continue }
      if (zero && s) s += '零'
      zero = false
      s += CN_NUM[d] + units[i]
    }
    return s
  }
  let result = ''
  const yi = Math.floor(integer / 100000000)
  const wan = Math.floor((integer % 100000000) / 10000)
  const rest = integer % 10000
  if (yi) result += section(yi) + '亿'
  if (wan) { if (yi && wan < 1000) result += '零'; result += section(wan) + '万' }
  if (rest) { if ((yi || wan) && rest < 1000) result += '零'; result += section(rest) }
  result = result.replace(/零+/g, '零').replace(/零$/, '') || '零'
  let out = result + '元'
  if (cents === 0) out += '整'
  else {
    const jiao = Math.floor(cents / 10)
    const fen = cents % 10
    if (jiao) out += CN_NUM[jiao] + '角'
    else if (fen) out += '零'
    if (fen) out += CN_NUM[fen] + '分'
    else if (jiao) out += '整'
  }
  return (Number(n) < 0 ? '负' : '') + out
}

function shell(title: string, body: string, paper = 'A4', extraCss = '') {
  const size = paper === '80mm' ? '80mm 297mm' : paper === 'A5' ? 'A5' : 'A4'
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
@page { size: ${size}; margin: 12mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Microsoft YaHei", "SimSun", sans-serif; color: #111; background: #eef1f5; }
.paper { background: #fff; width: 100%; padding: 6mm 4mm; margin: 0 auto; box-shadow: 0 4px 20px rgba(0,0,0,.12); }
.print-bar { position: sticky; top: 0; z-index: 9; display: flex; gap: 10px; justify-content: center; padding: 12px; background: #1f2937; }
.print-bar button { border: 0; border-radius: 6px; padding: 8px 20px; font-size: 14px; cursor: pointer; background: #3b82f6; color: #fff; }
.print-bar button.gray { background: #4b5563; }
@media print { .print-bar { display: none !important; } body { background: #fff; } .paper { box-shadow: none; padding: 0; } }
${extraCss}
</style></head><body>
<div class="print-bar"><button onclick="window.print()">打印</button><button class="gray" onclick="window.close()">关闭</button></div>
<div class="paper">${body}</div></body></html>`
}

function docBody(doc: any, items: any[], goods: any[], config: AppConfig, sample: boolean) {
  const c = config.company
  const p = config.print
  const partner = doc.partnerName || '-'
  const typeLabel = DOC_TYPES[doc.type]?.label || doc.type || '业务单据'
  const title = p.title || c.name
  const rows = items.map((it, i) => {
    const g = goods.find((x) => x.id === Number(it.goods_id)) || {}
    return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(g.name || it.goodsName || '-')}</td><td>${esc(g.code || it.goodsCode || '')}</td><td>${esc(g.spec || it.goodsSpec || '')}</td><td style="text-align:center">${esc(g.unit || it.unit || '')}</td><td style="text-align:right">${Number(it.qty || 0).toLocaleString()}</td><td style="text-align:right">${Number(it.price || 0).toFixed(2)}</td><td style="text-align:right">${Number(it.amount ?? (Number(it.qty || 0) * Number(it.price || 0))).toFixed(2)}</td></tr>`
  }).join('')
  const total = Number(doc.total_amount ?? items.reduce((s, i) => s + Number(i.amount || 0), 0))
  const totalQty = Number(doc.total_qty ?? items.reduce((s, i) => s + Number(i.qty || 0), 0))
  return `
<div style="text-align:center;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:10px">
  <div style="font-size:${p.fontSize + 9}px;font-weight:800;letter-spacing:2px">${esc(title)}</div>
  <div style="font-size:${p.fontSize + 2}px;font-weight:700;margin-top:5px">${esc(typeLabel)}</div>
</div>
${p.header ? `<div style="font-size:${p.fontSize}px;margin-bottom:6px">${esc(p.header)}</div>` : ''}
<table style="width:100%;font-size:${p.fontSize}px;margin-bottom:6px">
  <tr><td>单据编号：<b>${esc(doc.no || '')}</b></td><td>日期：${esc(doc.date || '')}</td><td>经办人：${esc(doc.operator || '')}</td></tr>
  <tr><td>往来单位：<b>${esc(partner)}</b></td><td>仓库：${esc(doc.warehouseName || '')}</td><td>状态：${esc(STATUS_LABEL[doc.status] || doc.status || '')}</td></tr>
  ${p.showTax ? `<tr><td colspan="3">统一社会信用代码：${esc(c.taxNo || '')}　电话：${esc(c.phone || '')}</td></tr>` : ''}
</table>
<table style="width:100%;border-collapse:collapse;font-size:${p.fontSize}px">
  <thead><tr style="background:#f2f2f2">
    <th style="border:1px solid #333;padding:5px">序号</th><th style="border:1px solid #333;padding:5px">商品名称</th>
    <th style="border:1px solid #333;padding:5px">编码</th><th style="border:1px solid #333;padding:5px">规格</th>
    <th style="border:1px solid #333;padding:5px">单位</th><th style="border:1px solid #333;padding:5px">数量</th>
    <th style="border:1px solid #333;padding:5px">单价</th><th style="border:1px solid #333;padding:5px">金额</th>
  </tr></thead>
  <tbody>${rows || `<tr><td colspan="8" style="border:1px solid #333;text-align:center;padding:18px">（无明细）</td></tr>`}</tbody>
  <tfoot><tr style="font-weight:700"><td colspan="5" style="border:1px solid #333;padding:5px;text-align:right">合计 ${totalQty.toLocaleString()}</td><td colspan="3" style="border:1px solid #333;padding:5px;text-align:right">${esc(c.currency || '¥')} ${total.toFixed(2)}</td></tr></tfoot>
</table>
${p.showAmountWords ? `<div style="font-size:${p.fontSize}px;margin-top:6px">金额大写：<b>${amountInWords(total)}</b></div>` : ''}
${p.showRemark && doc.remark ? `<div style="font-size:${p.fontSize}px;margin-top:6px">备注：${esc(doc.remark)}</div>` : ''}
${p.showSign ? `<div style="font-size:${p.fontSize}px;margin-top:16px">${esc(p.footer)}</div>` : ''}
${!sample ? `<div style="font-size:10px;color:#666;margin-top:12px;text-align:right">打印时间：${new Date().toLocaleString('zh-CN')}　${esc(c.address || '')}</div>` : ''}`
}

export function docPrintHtml(doc: any, items: any[], goods: any[], config: AppConfig) {
  const body = docBody(doc, items, goods, config, !doc.id)
  return shell(`${DOC_TYPES[doc.type]?.label || '单据'} ${doc.no || ''}`.trim(), body, config.print.paper)
}

export function samplePrintHtml(config: AppConfig) {
  const doc = { type: 'sale_out', no: 'SO20260001', date: new Date().toISOString().slice(0, 10), partnerName: '示例客户有限公司', warehouseName: '成品仓', operator: config.profile.userName, status: 'confirmed', remark: '这是打印模板效果预览，内容仅作示例。', total_amount: 2680, total_qty: 3 }
  const items = [
    { goods_id: 1, qty: 2, price: 899, amount: 1798 },
    { goods_id: 2, qty: 1, price: 882, amount: 882 },
  ]
  const goods = [{ id: 1, name: '智能终端 A', code: 'P001', spec: '标准版', unit: '台' }, { id: 2, name: '智能终端 B', code: 'P002', spec: '旗舰版', unit: '台' }]
  return docPrintHtml(doc, items, goods, config)
}

export function labelPrintHtml(list: any[], config: AppConfig) {
  const p = config.print
  const w = Math.max(30, Math.min(100, Number(p.labelWidth) || 50))
  const h = Math.max(20, Math.min(80, Number(p.labelHeight) || 30))
  const cells = list.map((g) => {
    const value = g.barcode || g.code || String(g.id)
    return `<div class="label"><div class="name">${esc(g.name)}</div><div class="spec">${esc(g.spec || '')} ${esc(g.unit || '')}</div><div class="code">${esc(g.code || '')}</div><div class="bar">${code128Svg(value, { width: 2, height: Math.max(22, h - 14), showText: false, quiet: 6 })}</div><div class="num">${esc(value)}</div></div>`
  }).join('')
  const css = `.labels { display:flex; flex-wrap:wrap; gap:4mm; }
.label { width:${w}mm; min-height:${h}mm; border:1px dashed #999; padding:2mm; text-align:center; overflow:hidden; break-inside:avoid; }
.label .name { font-weight:700; font-size:11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.label .spec, .label .code, .label .num { font-size:9px; color:#333; line-height:1.3; }
.label .bar svg { max-width:100%; height:auto; }
@media print { .label { border-color:transparent; } }`
  return shell('商品条码标签', `<div style="font-weight:700;margin-bottom:8px">${esc(config.company.name)} · 商品条码标签（共 ${list.length} 张）</div><div class="labels">${cells}</div>`, 'A4', css)
}

export async function printPreview(html: string, title: string) {
  await call('print.preview', { html, title })
}
