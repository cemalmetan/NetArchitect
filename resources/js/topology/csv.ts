/**
 * Excel ile uyumlu CSV okuma / yazma.
 * - Yazarken: noktalı virgül ayırıcı (Türkçe Excel'in varsayılanı) ve UTF-8 BOM (Türkçe karakterler
 *   doğru açılsın).
 * - Okurken: ayırıcı ilk satırdan tahmin edilir (; , ya da sekme); tırnaklı alanlar, alan içindeki
 *   satır sonları ve "" kaçışları desteklenir.
 */

const BOM = '﻿'

/**
 * Hücre değerini CSV için hazırlar. =, +, -, @ ile başlayan değerlerin başına ' eklenir: Excel bunları
 * formül olarak çalıştırmasın (CSV formül enjeksiyonu). Ayırıcı, tırnak ya da satır sonu içeren
 * değerler tırnağa alınır.
 */
function cell(value: string, delimiter: string): string {
  let text = value ?? ''
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  if (text.includes(delimiter) || /["\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`
  return text
}

export function toCsv(header: string[], rows: string[][], delimiter = ';'): string {
  const lines = [header, ...rows].map((row) => row.map((v) => cell(v, delimiter)).join(delimiter))
  return BOM + lines.join('\r\n') + '\r\n'
}

/** Metni tarayıcıda dosya olarak indirir. */
export function download(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function guessDelimiter(firstLine: string): string {
  const counts = [';', ',', '\t'].map((d) => [d, firstLine.split(d).length - 1] as const)
  return counts.sort((a, b) => b[1] - a[1])[0][1] > 0 ? counts[0][0] : ';'
}

/** CSV metnini satır ve hücrelere ayırır. Tamamen boş satırlar atlanır. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '')
  const firstLine = text.slice(0, text.search(/\r?\n|$/))
  const delimiter = guessDelimiter(firstLine)

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"' && field === '') {
      quoted = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
    .map((r) => r.map((v) => v.replace(/^'(?=[=+\-@])/, '')))
    .filter((r) => r.some((v) => v.trim() !== ''))
}
