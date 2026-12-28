import {get,put,BlobPreconditionFailedError} from '@vercel/blob'

const index='community/feed-v1.json'
export async function readFeed(){
 const result=await get(index,{access:'private',useCache:false})
 if(!result)return {posts:[]}
 return {posts:await new Response(result.stream).json(),etag:result.blob.etag}
}
// Concurrent likes and uploads must not overwrite one another.
export async function updateFeed(edit){
 for(let i=0;i<6;i++){
   const {posts,etag}=await readFeed()
   const value=edit(posts)
   if(value===undefined)return
   try{
     await put(index,JSON.stringify(posts),{access:'private',contentType:'application/json',
       addRandomSuffix:false,...(etag?{ifMatch:etag}:{allowOverwrite:false})})
     return value
   }catch(e){
     if(etag&&!(e instanceof BlobPreconditionFailedError))throw e
     if(i===5)throw e
   }
 }
}
