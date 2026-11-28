import { NextRequest, NextResponse } from 'next/server'
import { COOKIE, iguais, tokenDaSenha } from '@/lib/senha'

// Portão de senha do painel (Next 16: proxy.ts é o antigo middleware.ts).
// Livre, sem senha:
//   /vip     -> link da bio do Instagram (seguidores)
//   /login   -> tela da senha
//   /api/*   -> chamado pelos robôs do Supabase (mm-shopee-*, mm-instagram, mm-video-api) sem chave;
//               travar aqui exige mudar os robôs junto (próximo passo).
//   arquivos com extensão (sw.js, ícones, verificação do TikTok, _next/*) -> pelo matcher abaixo.
const LIVRES = ['/vip', '/login', '/logout', '/api/']

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname
  if (LIVRES.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'))) return NextResponse.next()

  const senha = process.env.MM_SENHA
  const cookie = req.cookies.get(COOKIE)?.value
  if (senha && cookie && iguais(cookie, await tokenDaSenha(senha))) return NextResponse.next()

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
