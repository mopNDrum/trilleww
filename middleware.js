import {next} from '@vercel/functions'
import {allowed} from './server/tester.js'

const page=`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b0b10"><title>TRILLEWW · Private beta</title>
<link rel="manifest" href="/manifest.json"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#29111e,transparent 54%),#0b0b10;color:white;font:16px system-ui,sans-serif;text-align:center}
main{width:min(340px,88vw);padding:32px 0}strong{font:italic 950 45px Arial,sans-serif;letter-spacing:-3px}span{color:#ff375f}
small{display:block;color:#ff809b;margin:12px 0 42px;letter-spacing:3px;font-weight:700;font-size:11px}
label{display:block;font-size:19px;font-weight:650;margin-bottom:16px}
input,button{width:100%;height:56px;border-radius:16px;color:white}
input{background:#1a1a21;border:1px solid #ffffff38;font:26px monospace;text-align:center;letter-spacing:.5em;padding-left:.5em}
input:focus{outline:2px solid #ff375f}button{border:0;background:#ff375f;font:700 16px system-ui;margin-top:16px;cursor:pointer}
button:disabled{opacity:.6}p{font-size:14px;color:#ff97aa;min-height:24px}
</style></head><body><main>
<strong>trille<span>ww</span></strong><small>PRIVATE BETA</small>
<form><label for="pin">Enter your tester PIN</label>
<input id="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required>
<button>Enter TRILLEWW</button><p role="status"></p></form></main>
<script>
const form=document.querySelector('form'),field=document.querySelector('input'),button=document.querySelector('button'),statusLine=document.querySelector('p')
form.onsubmit=async e=>{
 e.preventDefault();button.disabled=true;statusLine.textContent=''
 try{
   const response=await fetch('/api/tester',{method:'POST',headers:{'Content-Type':'application/json','X-Trilleww-Test':'1'},body:JSON.stringify({pin:field.value})})
   if(response.ok&&(await response.json()).ok){location.reload();return}
   statusLine.textContent=response.status===429?'Too many attempts. Try again in a minute.':response.status===401?'Incorrect PIN. Try again.':'Access unavailable. Try again shortly.'
 }catch{statusLine.textContent='Check your connection and try again.'}
 button.disabled=false;field.value='';field.focus()
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
</script></body></html>`

export default async function middleware(request){
 const path=new URL(request.url).pathname
 if(['/api/tester','/sw.js','/manifest.json','/icons/apple-touch-icon.png','/icons/icon-192.png','/icons/icon-512.png'].includes(path))return next()
 if(await allowed(request.headers.get('cookie')))return next()
 const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}
 if(path.startsWith('/api/')||!['GET','HEAD'].includes(request.method)){
   return Response.json({error:'Enter the tester PIN to continue.'},{status:401,headers})
 }
 return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}
