const main=document.querySelector('main'),nav=document.querySelector('nav'),menu=document.querySelector('#menu'),viewer=document.querySelector('#viewer');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paragraphs=s=>esc(s).split(/\n\s*\n/).map(p=>`<p>${p.replace(/\n/g,'<br>')}</p>`).join('');
const safeImage=s=>/^(assets\/[^/]+|\/api\/media\/[a-f0-9-]+\.(jpg|png|webp))$/.test(s||'')?s:'';
const image=(w,i=0)=>w.images?.[i]?`<img src="${esc(safeImage(w.images[i]))}" alt="${esc(w.alt||w.title)}" ${i?'loading="lazy"':''}>`:'';
const card=w=>`<a class="card" href="#work/${esc(w.id)}">${image(w)}<div class="caption"><span>${esc(w.title)}</span><span class="year">${esc(w.year)}</span></div></a>`;
let content={works:[],shows:[]};
menu.onclick=()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',open);nav.classList.toggle('open',open);menu.querySelector('span').textContent=open?'−':'+'};
function gallery(item,start=0,end=item.images.length){
 return item.images.slice(start,end).map((src,index)=>{
  const i=start+index;
  const caption=item.captions?.[i]?.trim()||item.title;
  return `<figure class="exhibition-image"><button data-image="${esc(safeImage(src))}" data-caption="${esc(caption)}" aria-label="Enlarge image ${i+1}">${image(item,i)}</button><figcaption><span>${esc(caption)}</span><span>${i+1} / ${item.images.length}</span></figcaption></figure>`;
 }).join('');
}
function render(){
 const route=location.hash.slice(1)||'home',works=content.works.filter(x=>!x.deleted),shows=content.shows.filter(x=>!x.deleted);let title='';
 nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.querySelector('span').textContent='+';
 document.querySelectorAll('nav a').forEach(a=>{a.removeAttribute('aria-current');if(route.split('/')[0]===a.hash.slice(1))a.setAttribute('aria-current','page')});
 if(route==='home'||route.startsWith('shows/')){
  const show=shows.find(s=>s.id===(route==='home'?content.featuredShow:route.split('/')[1]))||(route==='home'?shows[0]:null);
  if(!show){main.innerHTML='<h1>Kiko Thomas</h1><p>No exhibition to display.</p><a href="#work">Explore selected works →</a>';return}
  title=show.title;const publication=/^(https:\/\/|\/api\/media\/|assets\/)/.test(show.publication||'')?`<a href="${esc(show.publication)}" target="_blank" rel="noopener">View exhibition publication ↗</a>`:'';
  main.innerHTML=`<section class="exhibition">${route!=='home'?'<a class="back" href="#shows">← All shows</a>':''}${route==='home'?`<div class="home-show"><h1><a href="#shows/${esc(show.id)}">${esc(show.title)}</a></h1><div class="home-venue">${paragraphs(show.venue)}</div><p class="home-dates">${[show.category,show.dates||show.year].filter(Boolean).map(esc).join(' · ')}</p></div>`:`<div class="exhibition-title"><div><p class="eyebrow">${esc(show.category)} · ${esc(show.year)}</p><h1>${esc(show.title)}</h1></div><div class="exhibition-meta">${paragraphs(show.venue)}${paragraphs(show.dates)}</div></div>`}${gallery(show,0,1)}<div class="exhibition-story"><h2>About the exhibition</h2><div>${paragraphs(show.description)}</div></div><section class="installation-views">${gallery(show,1)}</section><details class="credits"><summary>Exhibition information & credits</summary><dl>${['artists','venue','dates','curator','photography'].filter(k=>show[k]).map(k=>`<dt>${esc(k[0].toUpperCase()+k.slice(1))}</dt><dd>${paragraphs(show[k])}</dd>`).join('')}</dl>${publication}</details></section>`;
 }else if(route==='shows'){
  title='Shows';main.innerHTML=`<div class="work-head"><h1>Shows</h1></div><div class="shows-list">${shows.map(s=>`<a class="show-card" href="#shows/${esc(s.id)}">${image(s)}<div><p class="eyebrow">${esc(s.year)} · ${esc(s.category)}</p><h2>${esc(s.title)}</h2>${paragraphs(s.venue)}<span class="text-link">View show →</span></div></a>`).join('')||'<p>Exhibitions coming soon.</p>'}</div>`;
 }else if(route==='work'){
  title='Selected works';main.innerHTML=`<div class="work-head"><h1>Selected works</h1></div><div class="grid">${works.map(card).join('')||'<p>New works coming soon.</p>'}</div>`;
 }else if(route.startsWith('work/')){
  const i=works.findIndex(w=>w.id===route.split('/')[1]),w=works[i];if(!w){main.innerHTML='<h1>Work not found</h1><a href="#work">All works</a>';return}title=w.title;
  main.innerHTML=`<a class="back" href="#work">← All works</a><article class="detail"><div class="pictures">${gallery(w)}</div><aside><span class="eyebrow">Selected work</span><h1>${esc(w.title)}</h1><span class="year">${esc(w.year)}</span><div class="metadata">${paragraphs(w.medium)}${paragraphs(w.dimensions)}</div><div class="work-description"><h2>About the work</h2>${paragraphs(w.description)}</div></aside></article><div class="detail-nav"><a href="#work/${esc(works[(i+works.length-1)%works.length].id)}">← Previous work</a><a href="#work">Index</a><a href="#work/${esc(works[(i+1)%works.length].id)}">Next work →</a></div>`;
 }else if(route==='about'){
  title='About';main.innerHTML='<section class="prose"><p class="eyebrow">Artist information</p><h1>Kiko Thomas</h1><p>Kiko Thomas is an educator and multidisciplinary artist based in Los Angeles.</p><p>He holds a BFA from the University of California San Diego and an MFA from the California Institute of the Arts. He is a recipient of the Charles Gaines Fellowship.</p><a class="back" href="#work">Explore selected works →</a></section>';
 }else{location.hash='home';return}
 main.querySelectorAll('[data-image]').forEach(b=>b.onclick=()=>{viewer.querySelector('img').src=b.dataset.image;viewer.querySelector('img').alt=b.dataset.caption;viewer.querySelector('p').textContent=b.dataset.caption;viewer.showModal()});
 document.title=(title?title+' — ':'')+'Kiko Thomas';window.scrollTo(0,0);
}
document.querySelector('#close').onclick=()=>viewer.close();viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});window.addEventListener('hashchange',render);
document.querySelector('.skip').onclick=e=>{e.preventDefault();main.focus();main.scrollIntoView()};
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='kiko-preview'&&new URLSearchParams(location.search).has('preview')){content=e.data.content;render()}});
async function load(){try{let response=await fetch('/api/content',{cache:'no-store'});if(!response.ok)response=await fetch('/content.json');content=await response.json();render();if(new URLSearchParams(location.search).has('preview'))window.parent.postMessage({type:'kiko-preview-ready'},location.origin)}catch{main.innerHTML='<p>The website could not load. Please refresh to try again.</p>'}}
load();
