import '@fontsource-variable/urbanist'
import './globals.css'
import './ombak.css'
import Providers from '../components/Providers'
export const metadata = { title: 'TaskPro', applicationName: 'TaskPro', icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' }, appleWebApp: { capable: true, title: 'TaskPro', statusBarStyle: 'default' as const } }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="id" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('taskpro-tema');if(t&&t!=='default')document.documentElement.dataset.tema=t}catch(e){}document.addEventListener('gesturestart',function(e){e.preventDefault()},{passive:false})" }} /><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" /><meta name="theme-color" content="#0E2F6E" /></head><body><Providers>{children}</Providers></body></html>
}
