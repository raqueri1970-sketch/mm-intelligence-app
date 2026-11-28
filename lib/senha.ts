// Senha do painel (variável MM_SENHA na Vercel). Usado pelo proxy.ts e por /login.
// O cookie guarda um hash da senha, nunca a senha. Trocar a MM_SENHA e fazer redeploy derruba todos os logins.

export const COOKIE = 'mm_auth'
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30 dias

export async function tokenDaSenha(senha: string): Promise<string> {
  const data = new TextEncoder().encode(`mm-painel:${senha}`)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}

// Comparação em tempo constante (não revela quantos caracteres bateram).
export function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

// Só aceita voltar para um caminho interno ("/shopee"), nunca para outro site.
export function destinoSeguro(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
  if (next.startsWith('/login')) return '/'
  return next
}
