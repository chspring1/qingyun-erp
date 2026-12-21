export type FieldType = 'text' | 'number' | 'select' | 'date' | 'textarea' | 'checkbox'

export interface CustomField {
  key: string
  label: string
  type: FieldType
  required?: boolean
  options?: string[]
  defaultValue?: string | number | boolean
  placeholder?: string
}

export interface NumberRule {
  prefix: string
  format: string
  seq: number
  period?: string
}

export interface PrintConfig {
  paper: 'A4' | 'A5' | '80mm'
  fontSize: number
  title: string
  header: string
  footer: string
  showTax: boolean
  showRemark: boolean
  showSign: boolean
  showAmountWords: boolean
  labelWidth: number
  labelHeight: number
}

export interface AppConfig {
  company: {
    name: string
    taxNo: string
    address: string
    phone: string
    contact: string
    currency: string
  }
  modules: Record<string, boolean>
  numbering: Record<string, NumberRule>
  fields: Record<string, CustomField[]>
  workflow: Record<string, string[]>
  profile: { userName: string; role: string }
  print: PrintConfig
}

export const DOC_TYPES: Record<string, { label: string; module: string; stock: number; finance: '' | 'receivable' | 'payable' }> = {
  purchase_in: { label: '采购入库', module: 'purchase', stock: 1, finance: 'payable' },
  purchase_return: { label: '采购退货', module: 'purchase', stock: -1, finance: '' },
  sale_out: { label: '销售出库', module: 'sale', stock: -1, finance: 'receivable' },
  sale_return: { label: '销售退货', module: 'sale', stock: 1, finance: '' },
  stock_transfer: { label: '仓库调拨', module: 'inventory', stock: 0, finance: '' },
  stock_check: { label: '库存盘点', module: 'inventory', stock: 0, finance: '' },
  material_issue: { label: '生产领料', module: 'production', stock: -1, finance: '' },
  product_in: { label: '成品入库', module: 'production', stock: 1, finance: '' },
  work_order: { label: '生产工单', module: 'production', stock: 0, finance: '' },
  receipt: { label: '收款单', module: 'finance', stock: 0, finance: '' },
  payment: { label: '付款单', module: 'finance', stock: 0, finance: '' },
  expense: { label: '费用支出', module: 'finance', stock: 0, finance: '' },
}

export const MODULES: Record<string, { label: string; icon: string; desc: string }> = {
  dashboard: { label: '经营概览', icon: '◫', desc: '关键指标与近期动态' },
  purchase: { label: '采购管理', icon: '↓', desc: '采购入库、退货与供应商对账' },
  sale: { label: '销售管理', icon: '↑', desc: '销售出库、退货与客户对账' },
  inventory: { label: '库存管理', icon: '▦', desc: '商品、仓库、调拨与盘点' },
  production: { label: '生产制造', icon: '⚙', desc: 'BOM、工单、领料与成品入库' },
  finance: { label: '财务管理', icon: '¥', desc: '应收应付、收付款与经营报表' },
  crm: { label: '客户供应商', icon: '◎', desc: '往来单位档案与跟进记录' },
  settings: { label: '系统设置', icon: '⚒', desc: '模块、字段、编号与数据管理' },
}

const defaultNumbering = (): Record<string, NumberRule> => {
  const rules: Record<string, NumberRule> = {}
  Object.keys(DOC_TYPES).forEach((type) => {
    rules[type] = { prefix: type.toUpperCase().slice(0, 3), format: '{prefix}{yyyy}{mm}{seq:4}', seq: 0 }
  })
  rules.partner = { prefix: 'WL', format: '{prefix}{yyyy}{seq:4}', seq: 0 }
  rules.goods = { prefix: 'SP', format: '{prefix}{yyyy}{seq:4}', seq: 0 }
  return rules
}

export const DEFAULT_CONFIG: AppConfig = {
  company: {
    name: '示例科技有限公司',
    taxNo: '91310000MA1FL0X00X',
    address: '上海市浦东新区示例路 1 号',
    phone: '021-0000 0000',
    contact: '管理员',
    currency: '¥',
  },
  modules: {
    dashboard: true,
    purchase: true,
    sale: true,
    inventory: true,
    production: true,
    finance: true,
    crm: true,
    settings: true,
  },
  numbering: defaultNumbering(),
  fields: {
    goods: [
      { key: 'brand', label: '品牌', type: 'text', placeholder: '如：华为 / 西门子' },
      { key: 'origin', label: '产地', type: 'text' },
    ],
    partner: [
      { key: 'level', label: '客户等级', type: 'select', options: ['普通', 'VIP', '战略'] },
    ],
    purchase_in: [
      { key: 'buyer', label: '采购员', type: 'text' },
    ],
    sale_out: [
      { key: 'salesman', label: '销售员', type: 'text' },
    ],
  },
  workflow: {
    purchase_in: ['draft', 'confirmed', 'void'],
    purchase_return: ['draft', 'confirmed', 'void'],
    sale_out: ['draft', 'confirmed', 'void'],
    sale_return: ['draft', 'confirmed', 'void'],
    stock_transfer: ['draft', 'confirmed', 'void'],
    stock_check: ['draft', 'confirmed', 'void'],
    material_issue: ['draft', 'confirmed', 'void'],
    product_in: ['draft', 'confirmed', 'void'],
    work_order: ['draft', 'confirmed', 'completed', 'void'],
    receipt: ['draft', 'confirmed', 'void'],
    payment: ['draft', 'confirmed', 'void'],
    expense: ['draft', 'confirmed', 'void'],
  },
  profile: { userName: '管理员', role: 'admin' },
  print: {
    paper: 'A4',
    fontSize: 11,
    title: '',
    header: '',
    footer: '制单：____________    审核：____________    客户签收：____________',
    showTax: true,
    showRemark: true,
    showSign: true,
    showAmountWords: true,
    labelWidth: 50,
    labelHeight: 30,
  },
}

export const STATUS_LABEL: Record<string, string> = {
  draft: '草稿',
  confirmed: '已确认',
  completed: '已完成',
  void: '已作废',
}
