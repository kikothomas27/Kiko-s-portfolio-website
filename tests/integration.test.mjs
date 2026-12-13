import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync} from 'node:fs';
import {pbkdf2Sync} from 'node:crypto';
const password='test-password-only-1234',salt='test-salt';
test('authenticated edit, draft isolation, staged upload, publish, conflicts, trash and logout',async()=>{
 const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:"cms",modules:true,script:readFileSync(new URL('../functions/api/[[path]].js',import.meta.url),'utf8')+'\nexport default {fetch(request,env){return onRequest({request,env})}}',d1Databases:['DB'],bindings:{ADMIN_PASSWORD_HASH:`100000:${salt}:${pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex')}`}}]}));
 try{
 const db=await mf.getD1Database('DB');for(const statement of ['0001_cms.sql','0002_github_media.sql'].map(name=>readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8')).join('\n').split(';').filter(s=>s.trim()))await db.prepare(statement).run();
 let cookie='';
 const call=(path,method='GET',body,extra={})=>mf.dispatchFetch('https://example.com/api/'+path,{method,headers:{Origin:'https://example.com',Cookie:cookie,'Content-Type':'application/json',...extra},body:body===undefined?undefined:typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body)});
 assert.equal((await call('draft')).status,401);
 assert.equal((await call('draft','PUT',{})).status,401);
 assert.equal((await call('login','POST',{password},{Origin:'https://evil.example'})).status,403);
 assert.equal((await call('login','POST',{password:'wrong'})).status,401);
 const login=await call('login','POST',{password});assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];assert.match(login.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/);
 const content={works:[{id:'test-work',title:'Original',images:['assets/test.jpg']}],shows:[],featuredShow:''};
 let res=await call('draft','PUT',{content,revision:0,initial:true});assert.equal(res.status,200);let revision=(await res.json()).revision;
 content.works[0].title='Private draft';res=await call('draft','PUT',{content,revision});revision=(await res.json()).revision;
 assert.equal((await (await call('content')).json()).works[0].title,'Original');
 assert.equal((await call('draft','PUT',{content,revision:0})).status,409);
 assert.equal((await call('upload','POST','<svg onload="evil()"></svg>')).status,400);
 const upload=await call('upload','POST',new Uint8Array([255,216,255,...new Array(800000).fill(7)]),{'Content-Type':'image/jpeg'});assert.equal(upload.status,200);const media=(await upload.json()).url;
 const mediaResponse=await call(media.slice(5));assert.equal((await mediaResponse.arrayBuffer()).byteLength,800003);
 const savedCookie=cookie;cookie='';assert.equal((await call(media.slice(5))).status,404);cookie=savedCookie;
 content.works[0].images=[media];content.works[0].captions=['Detail 1'];content.works[0].fileNames=['studio.jpg'];res=await call('draft','PUT',{content,revision});revision=(await res.json()).revision;
 res=await call('publish','POST',{revision});assert.equal(res.status,200);revision=(await res.json()).revision;
 assert.deepEqual((await (await call('draft')).json()).content.works[0].fileNames,['studio.jpg']);
 const published=(await (await call('content')).json()).works[0];
 assert.deepEqual(published.captions,['Detail 1']);assert.equal(published.fileNames,undefined);
 cookie='';assert.equal((await call(media.slice(5))).status,200);assert.equal((await (await call('content')).json()).works[0].title,'Private draft');cookie=savedCookie;
 content.works[0].deleted=true;res=await call('draft','PUT',{content,revision});revision=(await res.json()).revision;res=await call('publish','POST',{revision});assert.equal(res.status,200);assert.equal((await (await call('content')).json()).works.length,0);
 assert.equal((await (await call('draft')).json()).content.works[0].deleted,true);
 assert.equal((await call('logout','POST',{})).status,200);assert.equal((await call('draft')).status,401);
 for(let i=0;i<10;i++)await call('login','POST',{password:'wrong'});assert.equal((await call('login','POST',{password})).status,429);
 }finally{await mf.dispose()}
});
