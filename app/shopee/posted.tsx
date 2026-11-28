'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import s from './shopee.module.css'

// Selo "POSTADO NO INSTA": diz em cada produto se ele já saiu no @kliccasa (foto ou Reel, manual ou automático).
// Fonte: mm_ig_posts, últimos 30 dias. Uma consulta só por tela, compartilhada por todos os cartões.

export type PostedInfo = { posted_at: string; permalink: string | null; media_type: string | null }
type PostedMap = Map<string, PostedInfo>

let cache: Promise<PostedMap> | null = null
const listeners = new Set<(m: PostedMap) => void>()

function load(): Promise<PostedMap> {
  if (!cache) {
    const since = new Date(Date.now() - 30 * 86400000).toISOString()
    cache = Promise.resolve(
      supabase.from('mm_ig_posts').select('item_id,posted_at,permalink,media_type').gte('posted_at', since)
        .order('posted_at', { ascending: false }).limit(2000),
    ).then(({ data }) => {
      const m: PostedMap = new Map()
      for (const r of (data ?? []) as { item_id: number | string; posted_at: string; permalink: string | null; media_type: string | null }[]) {
        const k = String(r.item_id)
        if (!m.has(k)) m.set(k, { posted_at: r.posted_at, permalink: r.permalink, media_type: r.media_type }) // fica o mais recente
      }
      return m
    }).catch(() => new Map())
  }
  return cache
}

/** Recarrega os selos de todos os cartões (chamar depois de publicar um produto). */
export function refreshPosted() {
  cache = null
  load().then(m => listeners.forEach(fn => fn(m)))
}

export function usePosted(itemId: number | string): PostedInfo | null {
  const [map, setMap] = useState<PostedMap | null>(null)
  useEffect(() => {
    let alive = true
    const fn = (m: PostedMap) => { if (alive) setMap(m) }
    listeners.add(fn)
    load().then(fn)
    return () => { alive = false; listeners.delete(fn) }
  }, [])
  return map?.get(String(itemId)) ?? null
}

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })

export function PostedSeal({ info }: { info: PostedInfo | null }) {
  if (!info) return null
  return (
    <span className={`${s.badge} ${s.seal}`} title="Este produto já foi publicado no @kliccasa">
      ✓ POSTADO NO INSTA{info.media_type === 'REELS' ? ' (REEL)' : ''} · {when(info.posted_at)}
      {info.permalink && <> · <a href={info.permalink} target="_blank" rel="noopener noreferrer">ver post</a></>}
    </span>
  )
}
