// Mode maintenance: isi MAINTENANCE_MODE=1 di Vercel lalu Redeploy. API (termasuk bot Telegram) dan file statis tetap jalan.
import { NextRequest, NextResponse } from 'next/server'

export const config = { matcher: ['/((?!api|_next|maintenance|tg|.*\\..*).*)'] }

export function middleware(req: NextRequest) {
  if (process.env.MAINTENANCE_MODE !== '1') return NextResponse.next()
  return NextResponse.rewrite(new URL('/maintenance', req.url))
}
