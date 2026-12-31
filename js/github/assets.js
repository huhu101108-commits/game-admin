// @ts-check
import {api} from './github_api.js'
import {ids} from '../tables/table_info.js'
export const scenePath='ui/screens/story/story_screen.tscn'
/** @typedef {Map<string,string>} Assets */
/** @param {Assets} assets @param {import('../tables/table_info.js').Tables} tables */
export function catalog(assets,tables){
  /** @param {string} dir @param {RegExp} ext */
  const names=(dir,ext)=>[...assets.keys()].filter(p=>p.startsWith(dir) && ext.test(p) &&
    !p.slice(dir.length).includes('/')).map(p=>p.slice(dir.length).replace(ext,''))
  const audio=/\.(wav|ogg|mp3)$/i
  return {people:ids(tables,['characters','enemies']),background:names('art/backgrounds/',/\.(jpg|png|webp|tscn)$/i),
    faces:names('art/portraits/',/\.(jpg|png|webp)$/i),music:names('sound/music/',audio),sound:names('sound/effects/',audio)}
}
/** @param {Assets} assets */
export function resources(assets){
  /** @type {Map<string,Promise<string>>} */
  const urls=new Map()
  let closed=false
  /** @param {string} path */
  async function blob(path){
    const sha=assets.get(path)
    if(!sha) throw Error('파일을 찾지 못했습니다.')
    const {content}=await api('git/blobs/'+sha)
    return new Blob([Uint8Array.from(atob(content),c=>c.charCodeAt(0))])
  }
  /** @param {string} path */
  function url(path){
    const old=urls.get(path)
    if(old) return old
    const promise=blob(path).then(data=>closed?'':URL.createObjectURL(data))
    urls.set(path,promise)
    return promise
  }
  /** @param {string} prefix @param {RegExp} ext */
  function find(prefix,ext){
    return [...assets.keys()].find(p=>p.startsWith(prefix+'.') && ext.test(p.slice(prefix.length)))
  }
  return {scene:async()=> (await blob(scenePath)).text(),url,find,
    font:[...assets.keys()].find(p=>/^art\/fonts\/.*SemiBold\.(woff2|ttf|otf)$/i.test(p)),
    close(){
      closed=true
      for(const p of urls.values()) p.then(u=>URL.revokeObjectURL(u)).catch(()=>{})
    }}
}
