// Mengelompokkan outlet yang koordinatnya berjarak paling jauh `batas` meter dari outlet pertama kelompok
// (diukur ke outlet pertama, bukan berantai, agar deretan toko tidak menyatu jadi satu kelompok panjang).
import { meters } from './hp'

export function satuLokasi<T extends { lat: number | null; long: number | null }>(list: T[], batas: number): T[][] {
  const sel = batas / 111000   // ukuran petak dalam derajat; cukup memeriksa petak tetangga
  const petak = new Map<string, T[][]>(), hasil: T[][] = []
  for (const o of list) {
    if (o.lat == null || o.long == null) continue
    const y = Math.floor(o.lat / sel), x = Math.floor(o.long / sel)
    let kelompok: T[] | undefined
    for (let i = -1; i <= 1 && !kelompok; i++) for (let j = -2; j <= 2 && !kelompok; j++)
      kelompok = petak.get(`${y + i},${x + j}`)?.find(k => meters(k[0].lat!, k[0].long!, o.lat!, o.long!) <= batas)
    if (kelompok) { kelompok.push(o); continue }
    const baru = [o], kunci = `${y},${x}`
    hasil.push(baru)
    petak.set(kunci, [...(petak.get(kunci) || []), baru])
  }
  return hasil.filter(k => k.length > 1).sort((a, b) => b.length - a.length)
}
