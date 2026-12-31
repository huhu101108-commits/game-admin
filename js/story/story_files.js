// @ts-check
import {read} from './yarn.js'
import {mergeStory,storyChanges} from './story_merge.js'
import {problem} from './cues.js'
import {isStory} from '../github/repo_files.js'
import {catalog} from '../github/assets.js'

/** @param {string} stage @param {boolean} english */
export const pathFor=(stage,english)=>'story/'+stage+(english?'.en':'')+'.yarn'
/** @param {string} path @param {string} text @param {import('./cues.js').Catalog} data */
export function inspect(path,text,data){
  const doc=read(text), errors=[]
  const names=[...doc.nodes.keys()]
  for(const [j,title] of names.entries()){
    const node=doc.nodes.get(title)
    if(!node) continue
    if(!node.end || !node.lines.some(l=>l.kind!=='note'))
      errors.push({name:path,i:0,j,reason:title+' · 노드 내용과 끝을 확인하세요.'})
    node.lines.forEach((line,i)=>{
      let reason=''
      if(line.kind==='command') reason=problem(line.text,data,names)
      else if(line.kind!=='note' && !line.text) reason='빈 줄을 채우거나 빼세요.'
      else if(line.pending) reason='글이 명령이나 주석으로 읽힙니다. 기호를 확인하세요.'
      else if(line.speaker && !data.people.includes(line.speaker)) reason='없는 인물 번호입니다.'
      if(reason) errors.push({name:path,i,j,reason:title+' · '+(node.number+i+1)+'줄 · '+reason})
    })
  }
  return errors
}
/** @param {import('../github/repo_files.js').Snapshot} head
 * @param {import('../save/workflow.js').Drafts} drafts
 * @param {(path:string, conflicts:import('../tables/table_merge.js').Conflict[])=>Promise<Set<string>>} choose
 * @param {import('../tables/table_info.js').Tables} tables */
export async function storiesFor(head,drafts,choose,tables){
  const data=catalog(head.assets??new Map(),tables)
  /** @type {Map<string,string>} */
  const stories=new Map()
  const diff=[],errors=[]
  for(const path of new Set([...head.files.keys(),...drafts.keys()])){
    if(!isStory(path)) continue
    const remote=head.files.get(path)??'', draft=drafts.get(path)
    let text=remote
    if(draft && draft.text!==draft.base){
      const merged=mergeStory(draft.base,draft.text,remote)
      text=merged.conflicts.length?
        mergeStory(draft.base,draft.text,remote,await choose(path,merged.conflicts)).text:merged.text
    }
    stories.set(path,text)
    if(text!==remote){
      diff.push(...storyChanges(path,remote,text))
      errors.push(...inspect(path,text,data))
    }
  }
  return {stories,diff,errors}
}
