/**
 * CSV untuk Excel/Google Sheets: pemisah ";" (default Excel berlokal Indonesia), BOM UTF-8
 * supaya huruf Indonesia terbaca, baris CRLF. Sel teks yang diawali = + - @ diberi awalan "'"
 * agar tidak dijalankan sebagai rumus (CSV injection).
 */
const SEP = ';'

export function csvCell(value: string | number): string {
  let text = String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(rows: (string | number)[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(SEP)).join('\r\n') + '\r\n'
}
