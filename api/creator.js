import {cookie,creatorName,session,verifyPassword,sameSite} from '../server/creator.js'

export default function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method==='GET')return res.json(session(req)||{user:null})
 if(req.method!=='POST'||req.headers['x-creator']!=='1'||!sameSite(req))return res.status(403).json({error:'Please open TRILLEWW directly.'})
 const {username,password,logout}=req.body||{}
 const name=creatorName(username)
 if(!logout&&!verifyPassword(name,password))return res.status(401).json({error:'Incorrect username or password.'})
 res.setHeader('Set-Cookie',cookie(logout?'':name))
 return res.json({ok:true})
}
