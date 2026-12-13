import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {publishToGitHub} from '../lib/github.js';

const origin='https://kiko-s-portfolio-website.pages.dev';
async function get(path){
 const res=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(60000)});
 if(!res.ok) throw Error('Public portfolio request failed: '+res.status);
 return res;
}
const content=await (await get('/api/content')).json();
const previous=JSON.parse(readFileSync('dist/content.json','utf8'));
const tracked=new Set(execFileSync('git',['ls-tree','-r','--name-only','HEAD','dist/assets'],{encoding:'utf8'}).split('\n'));
const snapshot=structuredClone(content);
const missing=new Set();
function asset(path){
 if(!path?.startsWith('/api/media/'))return path;
 const id=path.slice(11);
 if(!/^[a-f0-9-]+\.(jpg|png|webp|pdf)$/.test(id))throw Error('Invalid media path');
 if(!tracked.has('dist/assets/'+id))missing.add(id);
 return 'assets/'+id;
}
for(const item of [...snapshot.works,...snapshot.shows]){
 if(item.deleted)throw Error('Unexpected private item');
 item.images=item.images.map(asset);
 item.publication=asset(item.publication)||'';
}
if(!missing.size && JSON.stringify(previous)===JSON.stringify(snapshot)){
 console.log('Already up to date.');
}else{
 const files=[];
 for(const id of missing){
  const response=await get('/api/media/'+id);
  const type={jpg:'image/jpeg',webp:'image/webp',png:'image/png',pdf:'application/pdf'}[id.split('.').pop()];
  if(response.headers.get('content-type')?.split(';')[0]!==type)throw Error('Unexpected media type');
  files.push({id,base64:Buffer.from(await response.arrayBuffer()).toString('base64')});
 }
 const result=await publishToGitHub(process.env,content,files);
 console.log('Published snapshot',result.commit,'New files:',files.length);
}
