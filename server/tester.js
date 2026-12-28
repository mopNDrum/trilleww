const encoder=new TextEncoder()
export const cookieName='__Host-trilleww-test'
export const lifetime=86400
export const pin=()=>process.env.TRILLEWW_TESTER_PIN?.trim()
async function key(){
 const secret=process.env.TRILLEWW_SESSION_SECRET?.trim()
 if(!secret||!pin())throw Error('Tester access unavailable')
 return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
}
const payload=expires=>encoder.encode('tester-v1:'+pin()+':'+expires)
export async function issue(){
 const expires=Date.now()+lifetime*1000
 const signature=await crypto.subtle.sign('HMAC',await key(),payload(expires))
 const hex=Array.from(new Uint8Array(signature),n=>n.toString(16).padStart(2,'0')).join('')
 return cookieName+'='+expires+'.'+hex+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+lifetime
}
export async function allowed(cookies){
 const pair=(cookies||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))
 const m=pair?.slice(cookieName.length+1).match(/^(\d{13})\.([0-9a-f]{64})$/)
 if(!m||Number(m[1])<=Date.now())return false
 const bytes=Uint8Array.from(m[2].match(/../g),h=>parseInt(h,16))
 return crypto.subtle.verify('HMAC',await key(),bytes,payload(m[1]))
}
