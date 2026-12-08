// Kode QR sebagai SVG (untuk dialog cetak sistem / simpan PDF). Printer thermal memakai perintah QR bawaannya sendiri (lihat qrBytes di escpos.ts).
import qrcode from 'qrcode-generator'

export function qrSvg(isi: string, px = 96): string {
  const q = qrcode(0, 'M'); q.addData(isi); q.make()
  const n = q.getModuleCount(); let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg>`
}
