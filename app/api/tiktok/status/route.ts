import { NextResponse } from 'next/server'

const SUPABASE_URL='https://tazyeczbbgspqbyluynf.supabase.co'
const PUBLISHABLE_KEY='sb_publishable_olCaCIksSYJGOaAYInXHeA_2pm-gaoF'

async function read(path:string,key:string){
 const r=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{headers:{apikey:key,Authorization:`Bearer ${key}`},cache:'no-store'})
 if(!r.ok)throw new Error(`Supabase ${r.status}: ${await r.text()}`)
 return r.json()
}
export async function GET(){
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_ANON_KEY||PUBLISHABLE_KEY
 try{
  const [health,signals,guards]=await Promise.all([
   read('mm_source_health?source_name=in.(TikTok,TikTok%20Ads,TikTok%20Shop,TikTok%20Creative%20Center)&order=source_name.asc',key).catch(()=>[]),
   Promise.all(['TikTok','TikTok Ads','TikTok Shop','TikTok Creative Center'].map(source=>read(`mm_source_signals?select=source_name,title,url,score,observed_at,metric_value,market_code,evidence,image_url&source_name=eq.${encodeURIComponent(source)}&order=observed_at.desc&limit=100`,key))).then(rows=>rows.flat()),
   read('mm_free_tier_guard?select=source,month,limit_per_month,used,updated_at&source=in.(tiktok,tiktokAds)&order=source.asc',key).catch(()=>[]),
  ])
  return NextResponse.json({ok:true,health,signals,guards},{headers:{'Cache-Control':'no-store'}})
 }catch(e:any){return NextResponse.json({ok:false,error:e?.message||'tiktok_status_failed'},{status:500})}
}
