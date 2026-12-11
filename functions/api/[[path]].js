import {publishToGitHub} from '../../lib/github.js';
const enc=new TextEncoder();
const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const cookie=(value,age)=>`kiko_session=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;
export async function passwordMatches(password,stored){
 const [iterations,salt,expected]=stored.split(':');
 if(iterations!=='100000'||!salt||!expected||expected.length!==64)return false;
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const actual=hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:100000,hash:'SHA-256'},key,256));
 let diff=0;for(let i=0;i<64;i++)diff|=actual.charCodeAt(i)^expected.charCodeAt(i);return diff===0;
}
const text=(s,max=20000)=>{if(typeof s!=='string'||s.length>max)fail('Invalid or oversized text.');return s};
export function validateContent(data){
 if(!data||!Array.isArray(data.works)||!Array.isArray(data.shows)||data.works.length>500||data.shows.length>500)fail('Invalid content.');
 const result={works:[],shows:[],featuredShow:text(data.featuredShow||'',100)};
 for(const kind of ['works','shows']){
  const ids=new Set();for(const item of data[kind]){
   const id=text(item.id,100);if(!/^[a-z0-9-]+$/.test(id)||ids.has(id))fail('Invalid or duplicate ID.');ids.add(id);
   const out={id,deleted:!!item.deleted};
   for(const k of ['title','year','medium','dimensions','alt','description','venue','dates','artists','curator','photography','category'])out[k]=text(item[k]||'',k==='description'?30000:2000);
   if(!out.title.trim())fail('Every item needs a title.');
   if(!Array.isArray(item.images)||item.images.length>40)fail('Invalid images.');
   out.images=item.images.map(s=>{text(s,300);if(!/^(assets\/[^/]+|\/api\/media\/[a-f0-9-]+\.(jpg|png|webp|pdf))$/.test(s)||s.endsWith('.pdf'))fail('Invalid image path.');return s});
   out.publication=text(item.publication||'',1000);
   if(out.publication&&!/^\/api\/media\/[a-f0-9-]+\.pdf$/.test(out.publication)&&!/^assets\/[a-f0-9-]+\.pdf$/.test(out.publication)&&!/^https:\/\//.test(out.publication))fail('Use an HTTPS publication link.');
   result[kind].push(out);
  }
 }
 if(result.featuredShow&&!result.shows.some(s=>s.id===result.featuredShow&&!s.deleted))fail('Choose an existing show for the homepage.');
 return result;
}
const publicContent=d=>({...d,works:d.works.filter(x=>!x.deleted),shows:d.shows.filter(x=>!x.deleted)});
async function body(req,max=1200000){if(Number(req.headers.get('content-length'))>max)fail('Request too large.',413);const raw=await req.text();if(raw.length>max)fail('Request too large.',413);try{return JSON.parse(raw)}catch{fail('Invalid JSON.')}}
export async function onRequest({request:req,env}){
 try{
 const url=new URL(req.url),path=url.pathname.replace('/api/',''),now=Math.floor(Date.now()/1000),write=!['GET','HEAD'].includes(req.method);
 if(write&&req.headers.get('origin')!==url.origin)return json({error:'Please use the website to make changes.'},403);
 if(!env.DB)return json({error:'Management is not configured yet.'},503);
 const db=env.DB.withSession?env.DB.withSession('first-primary'):env.DB;
 if(path==='content'&&req.method==='GET'){
  const row=await db.prepare('SELECT published FROM content WHERE id=1').first();return row?json(JSON.parse(row.published)):json({error:'No published content yet.'},404);
 }
 if(path==='login'&&req.method==='POST'){
  if(!env.ADMIN_PASSWORD_HASH)return json({error:'The administrator password has not been configured.'},503);
  const ip=await digest(req.headers.get('CF-Connecting-IP')||'local');
  const limit=await db.prepare('INSERT INTO attempts(id,count,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=CASE WHEN attempts.expires<=? THEN 1 ELSE attempts.count+1 END, expires=CASE WHEN attempts.expires<=? THEN excluded.expires ELSE attempts.expires END RETURNING count').bind(ip,now+900,now,now).first();
  if(limit.count>10)return json({error:'Too many attempts. Please wait 15 minutes.'},429);
  const data=await body(req,2000);
  if(typeof data.password!=='string'||data.password.length>500||!await passwordMatches(data.password,env.ADMIN_PASSWORD_HASH))return json({error:'Incorrect password.'},401);
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),db.prepare('DELETE FROM attempts WHERE expires<=? OR id=?').bind(now,ip),db.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').bind(await digest(token),now+28800)]);
  return json({ok:true},200,{'Set-Cookie':cookie(token,28800)});
 }
 const token=(req.headers.get('cookie')||'').match(/(?:^|;\s*)kiko_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 const session=token?await db.prepare('SELECT token FROM sessions WHERE token=? AND expires>?').bind(await digest(token),now).first():null;
 if(path.startsWith('media/')&&req.method==='GET'){
  if(!session){const row=await db.prepare('SELECT published FROM content WHERE id=1').first();const content=row?JSON.parse(row.published):{works:[],shows:[]};if(![...content.works,...content.shows].some(x=>x.images.includes(url.pathname)||x.publication===url.pathname))return json({error:'Not found.'},404)}
  const key=path.slice(6);if(!/^[a-f0-9-]+\.(jpg|png|webp|pdf)$/.test(key))return json({error:'Not found.'},404);
  const media=await db.prepare('SELECT type,size,github_sha FROM media WHERE id=?').bind(key).first();if(!media)return json({error:'Not found.'},404);
  // Prefer the deployed GitHub asset; staged bytes cover the brief deployment interval.
  if(media.github_sha&&env.ASSETS){const asset=await env.ASSETS.fetch(new Request(new URL('/assets/'+key,req.url)));if(asset.ok&&asset.headers.get('content-type')?.split(';')[0]===media.type)return new Response(asset.body,{headers:{'Content-Type':media.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}
  const chunks=await db.prepare('SELECT data FROM media_chunks WHERE media_id=? ORDER BY part').bind(key).all();
  const bytes=new Uint8Array(media.size);let offset=0;for(const chunk of chunks.results){const part=atob(chunk.data);for(let i=0;i<part.length;i++)bytes[offset++]=part.charCodeAt(i)}
  if(offset!==media.size)return json({error:'File unavailable.'},404);
  return new Response(bytes,{headers:{'Content-Type':media.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }
 if(!session)return json({error:'Please sign in.'},401);
 if(path==='session'&&req.method==='GET')return json({ok:true});
 if(path==='logout'&&req.method==='POST'){await db.prepare('DELETE FROM sessions WHERE token=?').bind(await digest(token)).run();return json({ok:true},200,{'Set-Cookie':cookie('',0)})}
 if(path==='draft'&&req.method==='GET'){
  const row=await db.prepare('SELECT draft,revision,published_at FROM content WHERE id=1').first();return row?json({content:JSON.parse(row.draft),revision:row.revision,publishedAt:row.published_at}):json({content:null,revision:0});
 }
 if(path==='draft'&&req.method==='PUT'){
  const data=await body(req),content=validateContent(data.content),value=JSON.stringify(content);if(enc.encode(value).length>800000)fail('Content is too large. Please shorten some descriptions.',413);
  const locked=await db.prepare('SELECT expires FROM publish_lock WHERE id=1').first();if(locked?.expires>now)fail('Publishing is in progress. Please wait before saving.',409);
  const row=await db.prepare('SELECT revision FROM content WHERE id=1').first();
  if(!row){if(data.revision!==0)fail('Content changed. Reload before saving.',409);const result=await db.prepare("INSERT OR IGNORE INTO content(id,draft,published,revision) VALUES(1,?,?,1)").bind(value,JSON.stringify(data.initial?publicContent(content):{works:[],shows:[],featuredShow:''})).run();if(!result.meta.changes)fail('Content changed. Reload before saving.',409);return json({revision:1})}
  const result=await db.prepare('UPDATE content SET draft=?,revision=revision+1 WHERE id=1 AND revision=? AND NOT EXISTS(SELECT 1 FROM publish_lock WHERE expires>?)').bind(value,data.revision,now).run();if(!result.meta.changes)fail('Content changed in another window. Reload before saving.',409);return json({revision:data.revision+1});
 }
 if(path==='publish'&&req.method==='POST'){
  if(!env.GITHUB_TOKEN)fail('GitHub publishing has not been connected yet.',503);
  const data=await body(req,1000),lockToken=crypto.randomUUID();
  const lock=await db.prepare('UPDATE publish_lock SET token=?,expires=? WHERE id=1 AND expires<=?').bind(lockToken,now+600,now).run();
  if(!lock.meta.changes)fail('Another publication is in progress. Please wait before trying again.',409);
  try{
   const row=await db.prepare('SELECT draft,revision FROM content WHERE id=1').first();if(!row||row.revision!==data.revision)fail('Save the latest draft before publishing.',409);
   const content=publicContent(validateContent(JSON.parse(row.draft))),keys=new Set();
   for(const item of [...content.works,...content.shows]){if(!item.images.length)fail(`Add an image to “${item.title}” before publishing.`);for(const file of [...item.images,item.publication].filter(x=>x?.startsWith('/api/media/')))keys.add(file.slice(11))}
   const files=[];let newCount=0,totalBytes=0;
   const mediaRows=await db.prepare('SELECT id,github_sha,size FROM media WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify([...keys])).all();
   const mediaMap=new Map(mediaRows.results.map(m=>[m.id,m]));
   for(const id of keys){
    const media=mediaMap.get(id);if(!media)fail('An uploaded file is missing. Please upload it again.');
    if(media.github_sha){files.push({id,sha:media.github_sha});continue}
    // Keep each publish within the free runtime's request and memory limits.
    newCount++;totalBytes+=media.size;if(newCount>10||totalBytes>30*1024*1024)fail('Publish up to 10 new files (30 MB total) at a time. Move other new items to the recycle bin, then restore and publish them next.');
    const chunks=await db.prepare('SELECT data FROM media_chunks WHERE media_id=? ORDER BY part').bind(id).all();
    const base64=chunks.results.map(x=>x.data).join('');if(!base64)fail('An uploaded file is missing.');files.push({id,base64});
   }
   const publication=await publishToGitHub(env,content,files);
   const updates=publication.files.filter(file=>!mediaMap.get(file.id)?.github_sha).map(file=>db.prepare('UPDATE media SET github_sha=? WHERE id=?').bind(file.sha,file.id));
   updates.push(db.prepare('UPDATE content SET published=?,published_at=?,revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(content),new Date().toISOString(),data.revision));
   await db.batch(updates);
   return json({revision:data.revision+1,commit:publication.commit});
  }finally{await db.prepare('UPDATE publish_lock SET expires=0,token=NULL WHERE id=1 AND token=?').bind(lockToken).run()}
 }

 if(path==='upload'&&req.method==='POST'){

  if(Number(req.headers.get('content-length'))>20*1024*1024)fail('Maximum file size is 20 MB.',413);
  const bytes=await req.arrayBuffer();if(bytes.byteLength>20*1024*1024)fail('Maximum file size is 20 MB.',413);
  const b=new Uint8Array(bytes),sig=String.fromCharCode(...b.slice(0,12));let ext,type;
  if(b[0]===255&&b[1]===216&&b[2]===255){ext='jpg';type='image/jpeg'}
  else if(b[0]===137&&sig.slice(1,4)==='PNG'){ext='png';type='image/png'}
  else if(sig.startsWith('RIFF')&&sig.slice(8)==='WEBP'){ext='webp';type='image/webp'}
  else if(sig.startsWith('%PDF-')){ext='pdf';type='application/pdf'}
  else fail('Choose a JPEG, PNG, WebP image or PDF.');
  const key=`${crypto.randomUUID()}.${ext}`;
  const statements=[db.prepare('INSERT INTO media(id,type,size,created_at) VALUES(?,?,?,?)').bind(key,type,bytes.byteLength,now)];
  // 768 KiB is divisible by 3, so base64 chunks can be joined without interior padding.
  for(let start=0,part=0;start<b.length;start+=786432,part++){
   let binary='';const chunk=b.subarray(start,start+786432);for(let i=0;i<chunk.length;i+=8192)binary+=String.fromCharCode(...chunk.subarray(i,i+8192));
   statements.push(db.prepare('INSERT INTO media_chunks(media_id,part,data) VALUES(?,?,?)').bind(key,part,btoa(binary)));
  }
  await db.batch(statements);return json({url:`/api/media/${key}`,type});
 }
 return json({error:'Not found.'},404);
 }catch(e){return json({error:e.status?e.message:'The server could not complete this request. Please try again.'},e.status||500)}
}
