// @ts-check
import {api} from './github_api.js'
import {config} from '../config.js'
import {infoPath} from '../tables/table_info.js'
const ref = 'heads/'+config.branch
/** @typedef {{sha:string,tree:string,project?:string,info?:string,assets?:Map<string,string>,files:Map<string,string>}} Snapshot */
/** @param {string} path */
export const isStory=path=>/^story\/stg_[A-Za-z0-9_]+(?:\.en)?\.yarn$/.test(path)
/** @param {string} path */
export const isScene=path=>/^ui\/(?:screens\/(?:[^/\\]+\/)*|parts\/)[^/\\]+\.tscn$/.test(path)
  && !path.split('/').some(part=>part==='.'||part==='..')
/** @param {string} path */
export const allowed = path => isScene(path) || isStory(path) || path==='text/texts.csv' ||
  (path!=='data/server.csv' && /^data\/[^/]+\.csv$/.test(path))

/** @param {typeof api} [request] */
export async function latest(request=api){
  const {object:{sha}} = await request('git/ref/'+ref)
  const {tree} = await request('git/commits/'+sha)
  return {sha,tree:tree.sha}
}
// 커밋과 트리는 매번 다시 읽는다. 내용 주소가 같은 파일만 이 탭에서 재사용한다.
/** @type {Map<string,string>} */
const cache=new Map()
/** @param {typeof api} [request] @returns {Promise<Snapshot>} */
export async function load(request=api){
  const head = await latest(request)
  const listing = await request('git/trees/'+head.tree+'?recursive=1')
  if(listing.truncated) throw Error('파일 목록이 일부만 도착했습니다.')
  const entries = listing.tree.filter((/** @type {{path:string,type:string,mode:string}} */ entry)=>
    (allowed(entry.path)||entry.path==='project.godot'||entry.path===infoPath) && entry.type==='blob' && entry.mode==='100644')
  /** @type {[string,string][]} */
  const texts = await Promise.all(entries.map(async(/** @type {{path:string,sha:string}} */ entry)=>{
    const cached=cache.get(entry.sha)
    if(request===api && cached!==undefined) return [entry.path,cached]
    const {content} = await request('git/blobs/'+entry.sha)
    const bytes = Uint8Array.from(atob(content), c=>c.charCodeAt(0))
    const text=new TextDecoder('utf-8',{ignoreBOM:true,fatal:true}).decode(bytes)
    if(request===api && /^[a-f0-9]{40}$/.test(entry.sha)) cache.set(entry.sha,text)
    return [entry.path,text]
  }))
  const current=new Set(entries.map((/** @type {{sha:string}} */ e)=>e.sha))
  for(const sha of cache.keys()) if(!current.has(sha)) cache.delete(sha)
  const files = new Map(texts)
  const project=files.get('project.godot')
  files.delete('project.godot')
  const info=files.get(infoPath)
  files.delete(infoPath)
  if(!files.size) throw Error('표가 없습니다.')
  const assets=new Map()
  for(const entry of listing.tree){
    if(entry.type==='blob' && entry.mode==='100644' &&
      /^(art\/|sound\/(effects|music)\/|ui\/screens\/story\/story_screen\.tscn$)/.test(entry.path))
      assets.set(entry.path,entry.sha)
  }
  return {...head,files,assets,project,info}
}
/** @param {Snapshot} head @param {Map<string,string>} files @param {typeof api} [request] */
export async function commit(head,files,request=api){
  const tree = []
  for(const [path,content] of files){
    if(!allowed(path) || isScene(path) && !content.trim() || (!isStory(path) && !head.files.has(path))) throw Error('저장할 수 없는 파일입니다.')
    if(isStory(path) && content===''){
      if(head.files.has(path)) tree.push({path,mode:'100644',type:'blob',sha:null})
      continue
    }
    const {sha} = await request('git/blobs','POST',{content,encoding:'utf-8'})
    tree.push({path,mode:'100644',type:'blob',sha})
  }
  if(!tree.length) return true
  const root = await request('git/trees','POST',{base_tree:head.tree,tree})
  const {sha} = await request('git/commits','POST',{
    message:'관리 사이트 변경 반영',tree:root.sha,parents:[head.sha]
  })
  try{
    await request('git/refs/'+ref,'PATCH',{sha,force:false})
    return true
  }catch(error){
    if(error && typeof error==='object' && 'status' in error &&
      [409,422].includes(Number(error.status)) && (await latest(request)).sha!==head.sha) return false
    throw error
  }
}
