import type { MetadataRoute } from 'next'
// Manifest PWA: membuat TaskPro bisa dipasang ke layar utama dan dibuka layar penuh seperti aplikasi.
// start_url '/' lalu diarahkan otomatis: frontliner ke /m, admin ke dasbor.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'TaskPro', short_name: 'TaskPro', description: 'Kunjungan dan penjualan Taskforce', lang: 'id',
    start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait', categories: ['business', 'productivity'],
    background_color: '#0B1F4B', theme_color: '#0B1F4B',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  }
}
