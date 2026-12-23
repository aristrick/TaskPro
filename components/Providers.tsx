'use client'
import DialogProvider from './Dialog'
import NetBar from './NetBar'
import OnlineBanner from './OnlineBanner'
import ErrorReporter from './ErrorReporter'
import SwRegister from './SwRegister'
import Sapuan from './gerak/Sapuan'
import TemaProvider from './TemaProvider'
export default function Providers({ children }: { children: React.ReactNode }) {
  return <TemaProvider><DialogProvider><NetBar /><OnlineBanner /><ErrorReporter /><SwRegister /><Sapuan />{children}</DialogProvider></TemaProvider>
}
