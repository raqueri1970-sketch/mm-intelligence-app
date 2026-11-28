import { NextRequest, NextResponse } from 'next/server'
import { COOKIE, iguais, tokenDaSenha } from '@/lib/senha'

// Portão de senha do painel (Next 16: proxy.ts é o antigo middleware.ts).
// Livre, sem senha:
//   /vip         -> link da bio do Instagram (seguidores)
//   /login       -> tela da senha (e /logout)
//   /api/auth/*  -> retorno do login da Meta e do TikTok (validam o "state" por conta própria)
//   arquivos com extensão (sw.js, ícones, verificação do TikTok, _next/*) -> pelo matcher abaixo.
// /api/* (resto) -> cookie da senha (telas do painel) OU header x-mm-cron com a chave do cofre
//                   (robôs do Supabase: mm-shopee-daily, mm-shopee-trends, mm-shopee-vip, mm-instagram, mm-video-api).
const LIVRES = ['/vip', '/login', '/logout', '/api/auth/']

const SUPABASE_URL = 'https://tazyeczbbgspqbyluynf.supabase.co'
const PUBLISHABLE_KEY = 'sb_publishable_olCaCIksSYJGOaAYInXHeA_2pm-gaoF'

// Chave do robô conferida no Supabase (rpc mm_check_cron_secret) e lembrada por 5 min nesta instância,
// para não consultar o banco a cada chamada de um robô que faz dezenas de buscas seguidas.
const cronOk = new Map<string, number>()
async function chaveDoRobo(chave: string | null): Promise<boolean> {
  if (!chave || chave.length < 16) return false
  const h = await tokenDaSenha(chave)
  const ate = cronOk.get(h)
  if (ate && ate > Date.now()) return true
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mm_check_cron_secret`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${PUBLISHABLE_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_secret: chave }),
      cache: 'no-store',
    })
    const ok = r.ok && (await r.json()) === true
    if (ok) cronOk.set(h, Date.now() + 5 * 60 * 1000)
    return ok
  } catch {
    return false
  }
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname
  if (LIVRES.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'))) return NextResponse.next()

  const senha = process.env.MM_SENHA
  const cookie = req.cookies.get(COOKIE)?.value
  if (senha && cookie && iguais(cookie, await tokenDaSenha(senha))) return NextResponse.next()

  const api = path === '/api' || path.startsWith('/api/')
  if (api) {
    if (await chaveDoRobo(req.headers.get('x-mm-cron'))) return NextResponse.next()
    return NextResponse.json({ error: 'não autorizado: entre no painel com a senha' }, { status: 401 })
  }

  // Sem MM_SENHA configurada o painel fica fechado (nunca abre por engano).
  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  url.searchParams.set('next', path + req.nextUrl.search)
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)'],
}
