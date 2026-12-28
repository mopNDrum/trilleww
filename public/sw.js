// The static build bundles the feed, editor, styles and artwork into index.html.
const cacheName='trilleww-shell-69dec74e8b223964'
const shell=['/','/manifest.json','/icons/apple-touch-icon.png','/icons/icon-192.png','/icons/icon-512.png']
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell)))
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   for(const key of await caches.keys()){
     if(key.startsWith('trilleww-shell-')&&key!==cacheName)await caches.delete(key)
   }
   await self.clients.claim()
 })())
})
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||req.headers.has('range'))return
 const navigation=req.mode==='navigate'
 if(!navigation&&!shell.includes(url.pathname))return
 event.respondWith((async()=>{
   const cache=await caches.open(cacheName)
   if(navigation){
     try{
       const response=await fetch(req)
       if(response.ok)return response
     }catch{}
     return await cache.match('/')||Response.error()
   }
   return await cache.match(url.pathname)||fetch(req)
 })())
})