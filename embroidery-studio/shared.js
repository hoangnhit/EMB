const api='https://api.github.com/repos/hoangnhit/EMB/contents/catalog.json';
const raw='https://raw.githubusercontent.com/hoangnhit/EMB/thread-catalog-data/catalog.json';
const encoder=new TextEncoder();
let key='';
export const unlocked=()=>Boolean(key);
export function lock(){key='';}
export async function unlock(input){
  const r=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+input}});
  if(!r.ok || (await r.json()).login.toLowerCase()!=='hoangnhit')throw Error('auth');
  key=input;
}
async function blobId(bytes){
  const prefix=encoder.encode('blob '+bytes.length+'\0');
  const packet=new Uint8Array(prefix.length+bytes.length);packet.set(prefix);packet.set(bytes,prefix.length);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-1',packet));
  return Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
}
export async function readShared(){
  const r=await fetch(raw+'?v='+Math.floor(Date.now()/10000),{cache:'no-store',credentials:'omit'});
  if(!r.ok)throw Error('read');
  const bytes=new Uint8Array(await r.arrayBuffer());
  return {sha:await blobId(bytes),data:JSON.parse(new TextDecoder().decode(bytes))};
}
export async function publishShared(data,sha){
  if(!key||!sha)throw Error('auth');
  const bytes=encoder.encode(JSON.stringify(data));
  if(bytes.length>24*1024*1024)throw Error('size');
  let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const r=await fetch(api,{method:'PUT',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({branch:'thread-catalog-data',message:'Update shared thread catalogue',content:btoa(binary),sha})});
  if(!r.ok)throw Error(r.status===409||r.status===422?'conflict':'publish');
  return (await r.json()).content.sha;
}
