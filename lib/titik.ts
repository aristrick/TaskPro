// "-6.189037, 106.919500" (format salin dari Google Maps) menjadi { lat, long }. Kosong = hapus titik; salah format = null.
export function bacaTitik(t: string): { lat: number | null; long: number | null } | null {
  if (!t.trim()) return { lat: null, long: null }
  const m = t.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/)
  if (!m) return null
  const lat = +m[1], long = +m[2]
  return Math.abs(lat) <= 90 && Math.abs(long) <= 180 ? { lat, long } : null
}
