'use client'
import { useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import s from './shopee.module.css'
import { brl, type Product } from './shared'
import InstaShare from './InstaShare'
import { PostedSeal, refreshPosted, usePosted } from './posted'

// Cartão de produto da Shopee usado nas telas Natal e Em alta: foto, preço, vendas, comissão
// e os botões POSTAR NO INSTA (publica a foto agora no @kliccasa), COPIAR LINK (gera link curto com Sub ID),
// 🎬 ENVIAR VÍDEO (o vídeo do produto vira Reel: o editor automático corta, deixa vertical, põe preço e
// "Comente EU QUERO", e ele sai no próximo horário de Reel), WHATSAPP, COPIAR TEXTO e VER NA SHOPEE. Produto que já saiu no @kliccasa ganha o selo POSTADO NO INSTA.

const VIDEO_API = 'https://tazyeczbbgspqbyluynf.supabase.co/functions/v1/mm-video-api'
const PUBLISHABLE_KEY = 'sb_publishable_olCaCIksSYJGOaAYInXHeA_2pm-gaoF'
async function videoApi(body: Record<string, unknown>) {
  const res = await fetch(VIDEO_API, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE_KEY }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.error) throw new Error(json.error || `HTTP ${res.status}`)
  return json
}

export type OfferItem = {
  item_id: number; keyword: string; name: string; price: number; sales: number; rating: number
  commission_rate: number; commission: number; score: number; image: string | null
  product_link: string | null; affiliate_link: string | null
}

export const shortName = (n: string) => { const t = n.replace(/\s+/g, ' ').trim(); return t.length > 80 ? t.slice(0, 80).replace(/\s+\S*$/, '') + '…' : t }

export const fromProduct = (p: Product, keyword: string): OfferItem => ({
  item_id: p.id, keyword, name: p.name, price: p.price, sales: p.sales, rating: p.rating, commission_rate: p.commissionRate,
  commission: p.commission, score: p.score, image: p.image || null, product_link: p.productLink || null, affiliate_link: p.affiliateLink || null,
})

/** Converte uma linha de mm_shopee_offers (numéricos chegam como texto) em OfferItem. */
export const fromRow = (o: Record<string, unknown>): OfferItem => ({
  item_id: Number(o.item_id), keyword: String(o.keyword ?? ''), name: String(o.name ?? ''), price: Number(o.price), sales: Number(o.sales),
  rating: Number(o.rating), commission_rate: Number(o.commission_rate), commission: Number(o.commission), score: Number(o.score),
  image: (o.image as string) || null, product_link: (o.product_link as string) || null, affiliate_link: (o.affiliate_link as string) || null,
})

export function offerMessage(it: OfferItem, link: string, emoji = '🛍️') {
  return [
    `${emoji} *${shortName(it.name)}*`,
    `💰 *${brl(Number(it.price))}*`,
    `${it.rating >= 4 ? `⭐ ${Number(it.rating).toFixed(1).replace('.', ',')} · ` : ''}${Number(it.sales).toLocaleString('pt-BR')} vendidos`,
    ``,
    `👉 ${link}`,
    ``,
    `_Link de afiliado: posso ganhar comissão, sem custo a mais pra você. Preço e estoque podem mudar._`,
  ].join('\n')
}

export default function OfferCard({ it, sub, emoji }: { it: OfferItem; sub: string; emoji?: string }) {
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<'' | 'link' | 'msg'>('')
  // POSTAR NO INSTA: 1º toque pede confirmação, 2º publica (é público e não dá para desfazer pelo app)
  const [insta, setInsta] = useState<'' | 'confirm' | 'posting' | 'ok' | 'err'>('')
  const [instaMsg, setInstaMsg] = useState('')
  const posted = usePosted(it.item_id)
  // ENVIAR VÍDEO: escolhe o arquivo → sobe por URL assinada → fila do editor de Reels
  const fileRef = useRef<HTMLInputElement>(null)
  const [vid, setVid] = useState<'' | 'sending' | 'ok' | 'err'>('')
  const [vidMsg, setVidMsg] = useState('')
  async function sendVideo(file: File | undefined) {
    if (!file) return
    const isMov = /quicktime/i.test(file.type) || /\.mov$/i.test(file.name)
    if (!/^video\//i.test(file.type) && !/\.(mp4|mov)$/i.test(file.name)) { setVid('err'); setVidMsg('use um vídeo MP4 ou MOV'); return }
    if (file.size > 100 * 1024 * 1024) { setVid('err'); setVidMsg('o vídeo passa de 100 MB; corte ou comprima antes'); return }
    setVid('sending'); setVidMsg('preparando…')
    try {
      const url = it.product_link || `https://shopee.com.br/product/0000/${it.item_id}`
      const p = await videoApi({ action: 'from-link', url }) as { item_id: string }
      const up = await videoApi({ action: 'upload-url', filename: isMov ? 'video.mov' : 'video.mp4' }) as { path: string; token: string }
      setVidMsg(`enviando ${(file.size / 1048576).toFixed(1)} MB…`)
      const { error } = await supabase.storage.from('mm-videos').uploadToSignedUrl(up.path, up.token, file, { contentType: file.type || (isMov ? 'video/quicktime' : 'video/mp4') })
      if (error) throw new Error(error.message)
      setVidMsg('colocando na fila do editor…')
      await videoApi({ action: 'submit', item_id: p.item_id, path: up.path })
      setVid('ok'); setVidMsg('Vídeo na fila ✓ O editor deixa pronto em até 15 min e ele sai no próximo horário de Reel.')
    } catch (e) {
      setVid('err'); setVidMsg((e as Error).message)
    } finally { if (fileRef.current) fileRef.current.value = '' }
  }
  async function postInsta() {
    if (insta === 'posting' || insta === 'ok') return
    if (posted && insta !== 'confirm' && !window.confirm('Este produto já foi postado no @kliccasa. Postar de novo?')) return
    if (insta !== 'confirm') { setInsta('confirm'); setTimeout(() => setInsta(v => (v === 'confirm' ? '' : v)), 6000); return }
    setInsta('posting'); setInstaMsg('')
    try {
      const url = it.product_link || `https://shopee.com.br/product/0000/${it.item_id}`
      const p = await videoApi({ action: 'from-link', url }) as { item_id: string }
      const r = await videoApi({ action: 'post-now', item_id: p.item_id }) as { permalink?: string }
      setInsta('ok'); setInstaMsg(r.permalink || '')
      refreshPosted()
    } catch (e) {
      setInsta('err'); setInstaMsg((e as Error).message)
    }
  }

  // Gera (uma vez) o link curto com Sub ID <sub>/app/<item>; se a Shopee falhar, usa o link de afiliado padrão.
  async function linkFor() {
    if (link) return link
    let l = it.affiliate_link || ''
    if (it.product_link) {
      try {
        const r = await fetch('/api/shopee/shortlink', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: it.product_link, subIds: [sub, 'app', String(it.item_id)] }) })
        const j = await r.json()
        if (r.ok && j.shortLink) l = j.shortLink
      } catch { /* fica o link padrão */ }
    }
    if (l) setLink(l)
    return l
  }
  async function act(what: 'link' | 'msg' | 'zap') {
    setBusy(true)
    const l = await linkFor()
    setBusy(false)
    if (!l) return
    if (what === 'zap') { window.location.href = `https://wa.me/?text=${encodeURIComponent(offerMessage(it, l, emoji))}`; return }
    const text = what === 'msg' ? offerMessage(it, l, emoji) : l
    try { await navigator.clipboard.writeText(text) } catch { window.prompt('Copie:', text) }
    setDone(what)
  }

  const good = it.commission_rate >= 10
  return (
    <article className={`${s.xItem} ${posted ? s.xPosted : ''}`}>
      {it.image ? <img className={s.xImg} src={it.image} alt="" loading="lazy" /> : <span className={s.xImg} />}
      <div className={s.xInfo}>
        <b className={s.xName}>{it.name}</b>
        <div className={s.xMeta}>
          <span className={s.xPrice}>{brl(it.price)}</span>
          <span>⭐ {it.rating ? it.rating.toFixed(1).replace('.', ',') : '—'}</span>
          <span>{it.sales.toLocaleString('pt-BR')} vendidos</span>
        </div>
        <div className={s.xMeta}>
          <span className={good ? s.xCom : s.xComLow}>{brl(it.commission)} por venda</span>
          <span style={{ color: good ? '#34d399' : 'var(--amber)' }}>{it.commission_rate.toFixed(0)}%</span>
          <span className={s.xTag}>{it.keyword}</span>
        </div>
        <PostedSeal info={posted} />
        {link && <small className={s.xLink}>{link}</small>}
        {insta === 'ok' && <small className={s.ok}>Publicado no @kliccasa ✓ {instaMsg && <a href={instaMsg} target="_blank" rel="noopener noreferrer">ver post</a>}</small>}
        {insta === 'err' && <small className={s.err}>Não postou: {instaMsg}</small>}
        {vid === 'sending' && <small className={s.wait}>🎬 {vidMsg}</small>}
        {vid === 'ok' && <small className={s.ok}>🎬 {vidMsg}</small>}
        {vid === 'err' && <small className={s.err}>Vídeo não enviado: {vidMsg}</small>}
      </div>
      <div className={s.xActions}>
        <button className={s.btn} disabled={insta === 'posting' || insta === 'ok'} onClick={postInsta}
          style={insta === 'confirm' ? { background: '#e1306c', borderColor: '#e1306c', color: '#fff' } : undefined}>
          {insta === 'posting' ? 'POSTANDO…' : insta === 'ok' ? 'POSTADO ✓' : insta === 'confirm' ? 'TOQUE DE NOVO P/ POSTAR' : posted ? '📸 POSTAR DE NOVO' : '📸 POSTAR NO INSTA'}
        </button>
        <input ref={fileRef} type="file" accept="video/mp4,video/quicktime,video/*" hidden onChange={e => sendVideo(e.target.files?.[0])} />
        <button className={`${s.btn} ${s.btnInsta}`} disabled={vid === 'sending'} onClick={() => fileRef.current?.click()}
          title="Envie o vídeo do produto: vira Reel no @kliccasa no próximo horário de Reel">
          {vid === 'sending' ? 'ENVIANDO VÍDEO…' : vid === 'ok' ? '🎬 VÍDEO NA FILA ✓' : '🎬 ENVIAR VÍDEO'}
        </button>
        <InstaShare p={{ name: it.name, price: it.price, sales: it.sales, rating: it.rating, image: it.image, keyword: it.keyword }} />
        <button className={s.btn} disabled={busy} onClick={() => act('link')}>{busy ? 'GERANDO…' : done === 'link' ? 'LINK COPIADO ✓' : 'COPIAR LINK'}</button>
        <button className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => act('zap')}>WHATSAPP ↗</button>
        <button className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => act('msg')}>{done === 'msg' ? 'TEXTO COPIADO ✓' : 'COPIAR TEXTO'}</button>
        {it.product_link && <a className={`${s.btn} ${s.btnGhost}`} href={it.product_link} target="_blank" rel="noopener noreferrer">VER NA SHOPEE ↗</a>}
      </div>
    </article>
  )
}
