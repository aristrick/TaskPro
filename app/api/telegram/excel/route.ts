import ExcelJS from 'exceljs'
import { NextRequest, NextResponse } from 'next/server'
import { admin, fail, handler } from '../../../../lib/server'
import { ZONA, type RekapFl } from '../../../../lib/telegram'
import { ttdExcel } from '../../../../lib/telegramApp'

export const dynamic = 'force-dynamic'

export const GET = handler(async (req: NextRequest) => {
  const [p, t, e, s] = ['p', 't', 'e', 's'].map(k => req.nextUrl.searchParams.get(k) || '')
  if (!process.env.TELEGRAM_WEBHOOK_SECRET || s !== ttdExcel(p, t, e) || Date.now() > Number(e)) return fail('Tautan tidak berlaku. Minta /rekap lagi.', 401)
  const { data, error } = await admin().rpc('telegram_rekap_frontliner', { p_profile: p, p_tgl: t })
  if (error) throw error
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Rekap')
  ws.columns = ['Tanggal', 'Cabang', 'Kode Frontliner', 'Nama Frontliner', 'Call', 'OC', 'Produk', 'EC', 'QTY', 'Value', 'Selesai Input'].map((header, i) => ({ header, width: i === 3 || i === 6 ? 28 : 16 }))
  ws.getRow(1).font = { bold: true }
  for (const f of data.frontliner as RekapFl[])
    for (const x of f.produk.length ? f.produk : [null])
      ws.addRow([t, f.cabang, f.user_id, f.nama, f.call, f.oc, x?.nama, x?.ec, x?.qty, x ? Number(x.value) : null, f.selesai ? `${f.selesai} ${ZONA[f.tz] || ''}` : ''])
  ws.getColumn(10).numFmt = '"Rp" #,##0'
  return new NextResponse(new Uint8Array(await wb.xlsx.writeBuffer()), { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="rekap-taskpro-${t.replace(/[^\d-]/g, '')}.xlsx"` } })
})
