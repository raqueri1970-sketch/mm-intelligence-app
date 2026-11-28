import { COOKIE } from '@/lib/senha'

export const dynamic = 'force-dynamic'

// Sai do painel neste aparelho: /logout
export async function GET() {
  return new Response(null, {
    status: 303,
    headers: {
      location: '/login',
      'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
      'cache-control': 'no-store',
    },
  })
}
