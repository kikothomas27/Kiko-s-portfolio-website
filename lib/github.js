const REPO='kikothomas27/Kiko-s-portfolio-website';
const error=(message,status=502)=>{throw Object.assign(new Error(message),{status})};
// Only publish to this portfolio's main branch. Never accept a client-supplied repository or path.
export async function publishToGitHub(env,content,files,fetcher=fetch){
 if(!env.GITHUB_TOKEN)error('GitHub publishing has not been connected yet.',503);
 const request=async(path,method='GET',body)=>{
  let response;
  try{response=await fetcher(`https://api.github.com/repos/${REPO}/git/${path}`,{method,headers:{Authorization:`Bearer ${env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','User-Agent':'Kiko-Portfolio','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)})}catch{error('GitHub could not be reached. Your draft is still saved.')}
  if(!response.ok){if(response.status===409||response.status===422)error('GitHub changed during publishing. Your draft is safe; please try publishing again.',409);error('GitHub could not save this publication. Check the website publishing permission; your draft is safe.')}
  return response.json();
 };
 const ref=await request('ref/heads/main');
 const parent=await request(`commits/${ref.object.sha}`);
 const tree=[];
 for(const file of files){
  if(!/^[a-f0-9-]+\.(jpg|png|webp|pdf)$/.test(file.id))error('Invalid upload path.',400);
  const sha=file.sha||(await request('blobs','POST',{encoding:'base64',content:file.base64})).sha;
  tree.push({path:`dist/assets/${file.id}`,mode:'100644',type:'blob',sha});
 }
 const backup=structuredClone(content);
 for(const item of [...backup.works,...backup.shows]){
  item.images=item.images.map(path=>path.replace(/^\/api\/media\//,'assets/'));
  item.publication=item.publication?.replace(/^\/api\/media\//,'assets/')||'';
 }
 tree.push({path:'dist/content.json',mode:'100644',type:'blob',content:JSON.stringify(backup,null,2)+'\n'});
 const nextTree=await request('trees','POST',{base_tree:parent.tree.sha,tree});
 const commit=await request('commits','POST',{message:'Publish portfolio content from website manager',tree:nextTree.sha,parents:[ref.object.sha]});
 await request('refs/heads/main','PATCH',{sha:commit.sha,force:false});
 return {commit:commit.sha,files:tree.filter(x=>x.path.startsWith('dist/assets/')).map(x=>({id:x.path.slice(12),sha:x.sha}))};
}
