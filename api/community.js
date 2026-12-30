import {del,get,head,issueSignedToken,presignUrl,put,setTtl} from '@vercel/blob'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {creatorName,session,sign,sameSite} from '../server/creator.js'
import {readFeed,updateFeed} from '../server/feed.js'

const uuid=s=>typeof s==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(s)
const max=40*1024*1024
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{publicStatus:status})}
const access='private'
const clean=(s,n)=>String(s||'').trim().slice(0,n)
const mediaKey=(id,owner)=>'community/media/'+id+'/'+sign('owner:'+id+':'+owner)

// Use the same identities as posts. Never return another account's follow list.
async function follows(req,res,actor){
 const {target=actor,initial=[],changes=[]}=req.body||{}
 const valid=k=>typeof k==='string'&&k.length>0&&k.length<=90&&!/[\x00-\x1f]/.test(k)
 check(valid(target)&&Array.isArray(initial)&&initial.length<=2000&&initial.every(valid)&&
   Array.isArray(changes)&&changes.length<=2000&&changes.every(c=>valid(c?.key)&&typeof c.on==='boolean'),400,'Invalid follows.')
 let summary
 await updateFeed(rows=>{
   const row=rows.find(r=>r.id===actor)
   const list=new Set(row?row.keys:initial)
   for(const {key,on} of changes)on?list.add(key):list.delete(key)
   list.delete(actor)
   check(list.size<=2000,400,'Following limit reached.')
   const keys=[...list]
   const changed=row?keys.length!==row.keys.length||keys.some((k,i)=>k!==row.keys[i]):keys.length>0||changes.length>0
   if(row)row.keys=keys
   else if(changed)rows.push({id:actor,keys})
   summary={keys,self:actor===target,followers:rows.filter(r=>r.keys.includes(target)).length,
     following:rows.find(r=>r.id===target)?.keys.length||0}
   if(changed)return true
 },'community/follows-v1.json')
 return res.json(summary)
}

async function upload(req,res,user,owner){
 const {id,title,artist,genre,duration,bpm,mime,cover}=req.body||{}
 check(uuid(id)&&uuid(owner)&&['video/mp4','video/webm'].includes(mime)&&duration>0&&duration<=181&&bpm>=40&&bpm<=240&&clean(title,55)&&clean(artist,40),400,'Check video details.')
 check(user||!creatorName(artist),403,'Sign in to use that creator name.')
 const path=mediaKey(id,owner),pathname=path+'/video'
 if(!cover){
   const options={pathname,validUntil:Date.now()+600000,maximumSizeInBytes:max,allowedContentTypes:[mime]}
   const token=await issueSignedToken({...options,operations:['put']})
   const {presignedUrl}=await presignUrl(token,{...options,operation:'put',access,addRandomSuffix:false,allowOverwrite:false,ttlDays:1})
   return res.json({upload:presignedUrl})
 }
 const jpeg=Buffer.from(String(cover),'base64')
 check(jpeg.length<=300000&&jpeg[0]===255&&jpeg[1]===216&&jpeg[2]===255,400,'Invalid cover.')
 const video=await head(pathname)
 check(video.size>16&&video.size<=max&&video.contentType.split(';')[0]===mime,400,'Invalid video upload.')
 const prefix=await get(pathname,{access,headers:{Range:'bytes=0-15'}})
 const reader=prefix.stream.getReader()
 const {value}=await reader.read()
 await reader.cancel()
 const bytes=Buffer.from(value||[])
 check(mime==='video/mp4'?bytes.toString('ascii',4,8)==='ftyp':bytes.toString('hex',0,4)==='1a45dfa3',415,'Unrecognized video format.')
 await put(path+'/cover',jpeg,{access,addRandomSuffix:false,allowOverwrite:true,contentType:'image/jpeg'})
 const saved=await setTtl(pathname,{ttlDays:null})
 check(saved&&!saved.error,503,'Could not finalize upload.')
 await updateFeed(posts=>{
   const old=posts.find(p=>p.id===id)
   if(old){check(old.path===path,409,'Duplicate post.');return}
   posts.unshift({id,path,title:clean(title,55),artist:user?.name||clean(artist,40),creator:user?.id,
     profileId:user?.id||sign('profile:'+req.headers['x-trilleww-visitor']),
     genre:clean(genre,40)||'Community',bpm:Number(bpm),duration:Number(duration),mime,created:Date.now(),votes:[]})
   return true
 })
 return res.status(201).json({id})
}
async function media(req,res,post,kind){
 check(post,404,'Post not found.')
 const range=req.headers.range
 if(range)check(/^bytes=\d*-\d*$/.test(range),416,'Invalid range.')
 const file=await get(post.path+'/'+kind,{access,headers:range?{Range:range}:{}})
 check(file,404,'File not found.')
 res.setHeader('Cache-Control','private, max-age=60')
 res.setHeader('Content-Type',kind==='cover'?'image/jpeg':post.mime)
 res.setHeader('Accept-Ranges','bytes')
 res.setHeader('X-Content-Type-Options','nosniff')
 for(const h of ['content-range','content-length'])if(file.headers.has(h))res.setHeader(h,file.headers.get(h))
 if(file.headers.has('content-range'))res.statusCode=206
 if(req.method==='HEAD'){await file.stream.cancel();return res.end()}
 return pipeline(Readable.fromWeb(file.stream),res)
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 try{
   const route=String(req.query.route||'')
   const [id,action]=route.split('/')
   const {method}=req
   if(uuid(id)&&['cover','video'].includes(action)&&['GET','HEAD'].includes(method)){
     const {posts}=await readFeed()
     return await media(req,res,posts.find(p=>p.id===id),action)
   }
   const visitor=req.headers['x-trilleww-visitor'],owner=req.headers['x-trilleww-owner']
   check(sameSite(req)&&uuid(visitor),403,'Open TRILLEWW to continue.')
   const user=session(req)?.user
   if(route==='profiles'){
     const path='community/search-profiles-v1.json'
     const profileId=user?.id||sign('profile:'+visitor)
     if(method==='GET'){
       const {posts}=await readFeed(path)
       return res.json({profiles:posts.map(p=>({...p,mine:p.profileId===profileId}))})
     }
     check(method==='PUT'&&!user,403,'Creator accounts already appear in search.')
     const {listed,handle,display}=req.body||{}
     check(typeof listed==='boolean',400,'Choose your search visibility.')
     const artist=clean(handle,30),label=clean(display,32)
     if(listed)check(artist&&!/[\s@]/.test(artist)&&!creatorName(artist)&&!creatorName(label),400,'Choose a different public username or display name.')
     await updateFeed(rows=>{
       const i=rows.findIndex(p=>p.profileId===profileId)
       if(!listed){
         if(i<0)return
         rows.splice(i,1)
       }else{
         const entry={profileId,artist,display:label}
         if(i<0)rows.push(entry)
         else rows[i]=entry
       }
       return true
     },path)
     return res.json({ok:true})
   }
   if(method==='POST'&&route==='follows'){
     check(req.body?.creator===(user?.name||null),409,'Refresh your account to sync follows.')
     return await follows(req,res,user?.name||'profile:'+sign('profile:'+visitor))
   }
   if(method==='POST'&&!route)return await upload(req,res,user,owner)
   const voter=sign('like:'+(user?.id||visitor))
   if(method==='GET'&&!route){
     const {posts}=await readFeed()
     const offset=Math.max(0,Number(req.query.before)||0)
     return res.json({posts:posts.slice(offset,offset+40).map(({path,creator,votes,...post},i)=>({
       ...post,profileId:post.profileId||creator||'legacy-'+post.id,
       artist:!creator&&(!post.profileId||post.profileId.startsWith('legacy-'))&&/^creator\s*\d*$/i.test(post.artist)?'Tester':post.artist,
       cursor:offset+i+1,likes:votes.length,liked:votes.includes(voter),mine:!!creator&&user?.id===creator
     }))})
   }
   check(uuid(id),400,'Invalid post.')
   if(action==='like'&&['PUT','DELETE'].includes(method)){
     const likes=await updateFeed(posts=>{
       const p=posts.find(p=>p.id===id)
       check(p,404,'Post not found.')
       p.votes=p.votes.filter(v=>v!==voter)
       if(method==='PUT')p.votes.push(voter)
       return p.votes.length
     })
     return res.json({likes})
   }
   if(!action&&method==='DELETE'){
     const path=await updateFeed(posts=>{
       const i=posts.findIndex(p=>p.id===id)
       if(i<0)return
       const p=posts[i]
       check((p.creator&&user?.id===p.creator)||(uuid(owner)&&mediaKey(id,owner)===p.path),403,'Only the creator can delete this post.')
       posts.splice(i,1)
       return p.path
     })
     if(path)await del([path+'/video',path+'/cover'])
     return res.json({deleted:true})
   }
   res.status(405).json({})
 }catch(error){
   if(res.headersSent)return res.end()
   if(!error.publicStatus)console.error('Community operation failed',error.name,error.code)
   res.status(error.publicStatus||503).json({error:error.publicStatus?error.message:'Community unavailable. Please try again.'})
 }
}
