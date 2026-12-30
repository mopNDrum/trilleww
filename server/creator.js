import {createHmac,createHash,timingSafeEqual} from 'node:crypto'

export const creatorName=input=>['Moptucked','UNPDrum'].find(name=>name.toLowerCase()===String(input||'').normalize('NFKC').trim().replace(/^@+/,'').toLowerCase())
export function sign(value){
 const secret=process.env.TRILLEWW_SESSION_SECRET?.trim()
 if(!secret)throw Error('Missing session secret')
 return createHmac('sha256',secret).update(value).digest('hex')
}
function same(a,b){
 return /^[\da-f]{64}$/i.test(b||'')&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))
}
export function verifyPassword(name,password){
 if(!name||typeof password!=='string'||password.length>128)return false
 return same(createHash('sha256').update(password.trim()).digest('hex'),process.env['TRILLEWW_'+name.toUpperCase()]?.trim())
}
export function session(req){
 const token=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-trilleww=([A-Za-z]+)\.(\d{13})\.([a-f0-9]{64})(?:;|$)/)
 if(!token)return null
 const [,name,expires,sig]=token
 if(name!==creatorName(name)||Number(expires)<=Date.now()||!same(sign('session:'+name+'.'+expires),sig))return null
 return {user:{name,id:'creator-'+name.toLowerCase(),creator:true},expires:Number(expires)}
}
export const creatorLifetime=90*24*60*60
export function cookie(name,now=Date.now()){
 const ttl=name?creatorLifetime:0
 const payload=name+'.'+(now+ttl*1000)
 const value=name?payload+'.'+sign('session:'+payload):''
 return '__Host-trilleww='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+ttl
}
export function sameSite(req){
 return (!req.headers.origin||req.headers.origin==='https://'+req.headers.host)&&req.headers['sec-fetch-site']!=='cross-site'
}
