import { Logo } from './Logo'
// Indikator loading yang konsisten: spinner, layar pemuatan, dan kerangka (skeleton) daftar.
export const Spinner = ({ size = 20 }: { size?: number }) => <span className="spinner" style={{ width: size, height: size }} role="status" aria-label="Memuat" />
// Di HP memakai ombak, di layar lebar tetap tampilan lama (diatur CSS di ombak.css).
export const PageLoader = ({ text = 'Memuat…' }: { text?: string }) => (<>
  <div className="pageload" role="status"><Logo animated className="lg-loader" label="TaskPro" /><span>{text}</span></div>
  <div className="ol-hp"><OmbakLoader text={text} /></div></>)
export const SkelRows = ({ n = 5 }: { n?: number }) => (
  <div role="status" aria-busy="true" aria-label="Memuat daftar">{Array.from({ length: n }, (_, i) =>
    <div className="skrow" key={i} style={{ animationDelay: `${i * 60}ms` }}>
      <span className="skel" style={{ width: 52, height: 52, borderRadius: '50%', flex: 'none' }} />
      <div className="grow"><span className="skel" style={{ display: 'block', width: `${55 + (i % 3) * 12}%`, height: 14 }} />
        <span className="skel" style={{ display: 'block', width: `${82 - (i % 2) * 18}%`, height: 12, marginTop: 9 }} /></div></div>)}</div>)

// Layar pemuatan frontliner: ombak naik dari bawah, dua bola mengapung, logo di tengah.
export const OmbakLoader = ({ text = 'Memuat…' }: { text?: string }) => (
  <div className="ol" role="status">
    <div className="ol-air" aria-hidden="true"><svg viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0,20C50,0 50,0 100,20S150,40 200,20S250,0 300,20S350,40 400,20V40H0Z" /></svg></div>
    <i className="ol-bola satu" aria-hidden="true" /><i className="ol-bola dua" aria-hidden="true" />
    <div className="ol-kartu"><Logo animated className="lg-loader" label="TaskPro" /><span>{text}</span></div>
  </div>)
