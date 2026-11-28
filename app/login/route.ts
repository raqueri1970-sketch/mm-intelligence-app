import { NextRequest } from 'next/server'
import { COOKIE, COOKIE_MAX_AGE, destinoSeguro, iguais, tokenDaSenha } from '@/lib/senha'

export const dynamic = 'force-dynamic'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function tela(next: string, erro = '', status = 200) {
  return new Response(
    `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>MM Intelligence · Entrar</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,sans-serif;background:#0b1020;color:#e5e7eb;padding:16px}
form{width:100%;max-width:340px;background:#111833;border:1px solid #1f2a4d;border-radius:16px;padding:28px 22px}
h1{font-size:20px;margin:0 0 4px}p{margin:0 0 20px;color:#9ca3af;font-size:14px}
input{width:100%;padding:13px 14px;border-radius:10px;border:1px solid #2b3866;background:#0b1020;color:#fff;font-size:16px}
input:focus{outline:2px solid #6366f1;border-color:transparent}
button{width:100%;margin-top:14px;padding:13px;border:0;border-radius:10px;background:#6366f1;color:#fff;font-size:16px;font-weight:600;cursor:pointer}
.erro{margin:12px 0 0;color:#f87171;font-size:14px}
</style></head><body>
<form method="post" action="/login">
<h1>MM Intelligence</h1><p>Painel restrito. Digite a senha.</p>
<input type="hidden" name="next" value="${esc(next)}">
<input type="password" name="senha" placeholder="Senha" autocomplete="current-password" autofocus required>
<button type="submit">Entrar</button>
${erro ? `<p class="erro">${esc(erro)}</p>` : ''}
</form></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  )
}

export async function GET(req: NextRequest) {
  return tela(destinoSeguro(req.nextUrl.searchParams.get('next')))
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null)
  const next = destinoSeguro(String(form?.get('next') ?? ''))
  const tentativa = String(form?.get('senha') ?? '')
  const senha = process.env.MM_SENHA

  if (!senha) return tela(next, 'Senha do painel não configurada (MM_SENHA na Vercel).', 503)

  const [a, b] = await Promise.all([tokenDaSenha(tentativa), tokenDaSenha(senha)])
  if (!iguais(a, b)) {
    await new Promise((r) => setTimeout(r, 800)) // freia tentativa por força bruta
    return tela(next, 'Senha incorreta.', 401)
  }

  return new Response(null, {
    status: 303,
    headers: {
      location: next,
      'set-cookie': `${COOKIE}=${b}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
      'cache-control': 'no-store',
    },
  })
}
