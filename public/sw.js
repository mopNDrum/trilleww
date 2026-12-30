// The static build bundles the feed, editor, styles and artwork into index.html.
const cacheName='trilleww-shell-1dc4f7fb262fb75b'
const shell=['/manifest.json','/icons/apple-touch-icon.png','/icons/icon-192.png','/icons/icon-512.png']
const local=self.location.hostname==='localhost'
self.addEventListener('install',event=>{
 if(local)return
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   if(local)return
   for(const key of await caches.keys()){
     if(key.startsWith('trilleww-shell-')&&key!==cacheName)await caches.delete(key)
   }
   await self.clients.claim()
 })())
})
self.addEventListener('fetch',event=>{
 if(local)return
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||req.headers.has('range'))return
 const navigation=req.mode==='navigate'
 if(!navigation&&!shell.includes(url.pathname))return
 event.respondWith((async()=>{
   const cache=await caches.open(cacheName)
   if(navigation){
     try{
       return await fetch(req,{cache:'no-store'})
     }catch{}
     return new Response('Connect to the internet to open the TRILLEWW private beta.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})
   }
   return await cache.match(url.pathname)||fetch(req)
 })())
})