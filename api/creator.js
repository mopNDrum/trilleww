import {randomBytes} from 'node:crypto'
import {cookie,creatorLifetime,creatorName,session,verifyPassword,sameSite,sign} from '../server/creator.js'

// A single private slot per account. Conditional replacement allows only one redemption.
async function creatorLink(name,code,res){
 const {get,put,BlobPreconditionFailedError}=await import('@vercel/blob')
 const path='creator-links/'+name+'.json'
 const options={access:'private',addRandomSuffix:false,contentType:'application/json'}
 const digest=value=>sign('creator-link:'+name+':'+value)
 const invalid=()=>res.status(410).json({error:'This sign-in link has expired or was already used.'})
 if(code===undefined){
   const token=randomBytes(32).toString('base64url')
   const expires=Date.now()+15*60*1000
   await put(path,JSON.stringify({digest:digest(token),expires}),{...options,allowOverwrite:true})
   return res.json({token,expires})
 }
 if(typeof code!=='string'||!/^[-_a-zA-Z0-9]{43}$/.test(code))return invalid()
 const slot=await get(path,{access:'private',useCache:false})
 const etag=slot?.blob?.etag
 if(!etag)return invalid()
 const data=await new Response(slot.stream).json()
 if(!(data.expires>Date.now())||data.digest!==digest(code))return invalid()
 try{
   await put(path,'{}',{...options,ifMatch:etag})
 }catch(e){
   if(e instanceof BlobPreconditionFailedError)return invalid()
   throw e
 }
 res.setHeader('Set-Cookie',cookie(name))
 return res.json({ok:true})
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method==='GET'){
   const current=session(req),now=Date.now()
   // Upgrade valid older cookies and renew active sessions at most once a day.
   if(current&&req.headers['x-creator']==='1'&&sameSite(req)&&current.expires-now<=(creatorLifetime-86400)*1000){
     res.setHeader('Set-Cookie',cookie(current.user.name,now))
     current.expires=now+creatorLifetime*1000
   }
   return res.json(current||{user:null})
 }
 if(req.method!=='POST'||req.headers['x-creator']!=='1'||!sameSite(req))return res.status(403).json({error:'Please open TRILLEWW directly.'})
 const {username,password,logout,action,code}=req.body||{}
 const name=creatorName(username)
 if(action==='redeem'&&name&&typeof code==='string')return creatorLink(name,code,res)
 if(!logout&&!verifyPassword(name,password))return res.status(401).json({error:'Incorrect username or password.'})
 if(!logout&&action==='issue')return creatorLink(name,undefined,res)
 res.setHeader('Set-Cookie',cookie(logout?'':name))
 return res.json({ok:true})
}
