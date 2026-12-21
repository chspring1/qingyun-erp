// 轻量 Code128 条码生成器（子集 B，支持 ASCII 32-126），无第三方依赖，可离线使用。
const PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
]

function encode(text: string): number[] {
  const chars = String(text || '').split('').filter((c) => {
    const n = c.charCodeAt(0)
    return n >= 32 && n <= 126
  })
  if (!chars.length) return []
  const values = chars.map((c) => c.charCodeAt(0) - 32)
  let sum = 104 // START B
  values.forEach((v, i) => { sum += v * (i + 1) })
  return [104, ...values, sum % 103, 106]
}

export function code128Svg(text: string, opts: { width?: number; height?: number; showText?: boolean; quiet?: number } = {}) {
  const module = opts.width || 2
  const height = opts.height || 40
  const quiet = opts.quiet ?? 10
  const showText = opts.showText !== false
  const codes = encode(text)
  if (!codes.length) return ''
  let x = quiet * module
  let bars = ''
  codes.forEach((code) => {
    const pattern = PATTERNS[code]
    if (!pattern) return
    let pos = 0
    for (let i = 0; i < pattern.length; i++) {
      const w = Number(pattern[i]) * module
      if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${height}" fill="#000"/>`
      x += w
      pos += w
    }
    void pos
  })
  const total = x + quiet * module
  const label = showText
    ? `<text x="${total / 2}" y="${height + 14}" text-anchor="middle" font-family="Consolas,monospace" font-size="12" letter-spacing="1">${escapeXml(text)}</text>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${height + (showText ? 20 : 0)}" viewBox="0 0 ${total} ${height + (showText ? 20 : 0)}">${bars}${label}</svg>`
}

function escapeXml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
