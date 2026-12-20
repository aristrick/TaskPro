'use client'
import PilihanOpsi, { OPSI_JAWAB } from './PilihanOpsi'
import type { Butir, JawabanMap } from '../../lib/otj-template'

// Daftar butir penilaian dengan tombol Ya / Tidak / N/A. Tiap butir bernomor; judul subbagian muncul saat berganti subbagian.
// Warna latar baris mengikuti jawaban (hijau muda = Ya, merah muda = Tidak, abu = N/A) supaya mudah dipindai.
export default function ChecklistOtj({ butir, jawab, onJawab }: { butir: Butir[]; jawab: JawabanMap; onJawab: (id: string, v: string) => void }) {
  let sub: string | null = null
  return (
    <div className="otj-list">
      {butir.map((b, i) => {
        const judul = b.subTitle !== sub && b.subTitle ? <p className="tg-sub">{b.subTitle}</p> : null
        sub = b.subTitle
        const v = jawab[b.id] as 'Ya' | 'Tidak' | 'N/A' | undefined
        return (
          <div key={b.id}>{judul}
            <div className="otj-row" data-jawab={v || ''}><i className="otj-no">{i + 1}</i><span className="otj-q">{b.label}</span>
              <PilihanOpsi label={b.label} nilai={v} opsi={OPSI_JAWAB} onPilih={x => onJawab(b.id, x)} /></div>
          </div>)
      })}
    </div>)
}
