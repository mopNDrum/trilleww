import {timingSafeEqual} from 'node:crypto'
import {sameSite} from '../server/creator.js'
import {issue,pin} from '../server/tester.js'

const attempts=new Map()
export default async function tester(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='POST'||req.headers['x-trilleww-test']!=='1'||!sameSite(req))return res.status(403).end()
 const expected=pin()
 if(!expected||!/^\d{6}$/.test(expected))return res.status(503).end()
 const ip=req.headers['x-vercel-forwarded-for']||req.socket.remoteAddress
 const now=Date.now()
 for(const [key,state] of attempts)if(state.until<=now)attempts.delete(key)
 const state=attempts.get(ip)||{count:0,until:now+60000}
 if(state.count>=6){
   res.setHeader('Retry-After',Math.ceil((state.until-now)/1000))
   return res.status(429).end()
 }
 const value=req.body?.pin
 if(typeof value!=='string'||!/^\d{6}$/.test(value)||!timingSafeEqual(Buffer.from(expected),Buffer.from(value))){
   state.count++;attempts.set(ip,state)
   return res.status(401).end()
 }
 attempts.delete(ip)
 res.setHeader('Set-Cookie',await issue())
 res.status(200).json({ok:true})
}
