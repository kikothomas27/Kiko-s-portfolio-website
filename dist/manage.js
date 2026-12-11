const management=document.querySelector('#admin-dialog');let adminDirty=false;
document.querySelector('#manage').onclick=()=>{if(!management.querySelector('iframe').src.endsWith('/admin/'))management.querySelector('iframe').src='/admin/';management.showModal()};
function closeManagement(){if(adminDirty&&!confirm('You have unsaved changes. Close this window? Your edits will remain here until you reload the page.'))return;management.close()}
document.querySelector('#admin-close').onclick=closeManagement;management.addEventListener('cancel',e=>{e.preventDefault();closeManagement()});
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==management.querySelector('iframe').contentWindow)return;if(e.data?.type==='kiko-dirty')adminDirty=e.data.dirty;if(e.data?.type==='kiko-published')load()});
window.addEventListener('beforeunload',e=>{if(adminDirty){e.preventDefault();e.returnValue=''}});
if(new URLSearchParams(location.search).has('preview'))document.querySelector('#manage').hidden=true;
