// Pembantu murni kalender jadwal. Rumus siklus sama dengan schedule_posisi() di database.
import { rapiKecamatan, tambahHari } from './jadwal'

export const TANPA_KEC = 'Tanpa kecamatan'
export const kecamatanOutlet = (district: unknown) => rapiKecamatan(district as string | null) || TANPA_KEC
const ms = (t: string) => Date.parse(`${t}T00:00:00Z`)

// hari: 1 = Senin ... 7 = Minggu
export function posisiTanggal(tgl: string, awal?: string | null): { minggu: number; hari: number } {
  const n = Math.floor((ms(tgl) - ms(awal || '2024-01-01')) / 864e5 / 7)
  return { minggu: (((n % 4) + 4) % 4) + 1, hari: new Date(ms(tgl)).getUTCDay() || 7 }
}
// Kotak kalender satu bulan (mulai Senin); sel di luar bulan = null.
export function selBulan(bulan: string): (string | null)[] {
  const awal = `${bulan}-01`, sel: (string | null)[] = Array(posisiTanggal(awal).hari - 1).fill(null)
  for (let t = awal; t.startsWith(bulan); t = tambahHari(t, 1)) sel.push(t)
  while (sel.length % 7) sel.push(null)
  return sel
}
