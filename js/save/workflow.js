// @ts-check
import {useGameInfo} from '../tables/table_info.js'
import {storiesFor} from '../story/story_files.js'
import {mergeScene,sceneChanges} from '../layout/scene_merge.js'
import {load,commit,isStory,isScene} from '../github/repo_files.js'
import {parse,write} from '../tables/csv.js'
import {merge,indexed} from '../tables/table_merge.js'
import {check} from '../tables/table_checker.js'

/** @typedef {Map<string,import('../drafts/draft_store.js').Draft>} Drafts */
/** @typedef {import('../github/repo_files.js').Snapshot} Snapshot */
/** @typedef {import('../tables/csv.js').Table} Table */
/** @param {string} path */
export const stem=path=>path.slice(path.indexOf('/')+1,-4)
/** @param {Table} base @param {Table} table */
export function changes(base,table){
  const before=indexed(base), after=indexed(table)
  const result=[]
  let i=0
  for(const [key,row] of after){
    const prev=before.get(key)
    table.columns.forEach((column,j)=>{
      const old=prev?.[j]??'', value=row[j]??''
      if(old!==value || (!prev && !j)) result.push({key,i,j,column,old:prev?old:'새 줄',value})
    })
    i++
  }
  for(const [key,row] of before){
    if(!after.has(key)) result.push({key,i:-1,j:0,column:'줄 전체',old:row.join(' · '),value:'삭제'})
  }
  return result
}
/** @param {Snapshot} head @param {Drafts} drafts
 * @param {(path:string, conflicts:import('../tables/table_merge.js').Conflict[])=>Promise<Set<string>>} choose */
export async function combine(head,drafts,choose){
  if(head.info!==undefined) useGameInfo(head.info)
  /** @type {import('../tables/table_info.js').Tables} */
  const tables=new Map()
  const bases=new Map(), files=new Map(), paths=new Map()
  /** @type {Map<string,string>} */
  const scenes=new Map()
  const notices=[]
  const diff=[]
  for(const [path,draft] of drafts){
    if(!isStory(path) && !head.files.has(path) && draft.text!==draft.base)
      throw Error(path+' 파일이 삭제되었습니다. 기기의 임시 저장은 남아 있습니다.')
  }
  for(const [path,text] of head.files){
    if(isStory(path)) continue
    const draft=drafts.get(path)
    if(isScene(path)){
      let value=text
      if(draft && draft.base!==draft.text){
        const result=mergeScene(draft.base,draft.text,text)
        for(const key of result.removed) notices.push(path+' · '+key+' 노드가 삭제되어 변경을 뺐습니다.')
        value=result.conflicts.length?
          mergeScene(draft.base,draft.text,text,await choose(path,result.conflicts)).text:result.text
        if(value!==text){
          files.set(path,value)
          diff.push(...sceneChanges(text,value).map(change=>({...change,path})))
        }
      }
      scenes.set(path,value)
      continue
    }
    const name=stem(path)
    const base=parse(text)
    let table=parse(text)
    if(draft && draft.text!==draft.base){
      const mine=parse(draft.text)
      if(text===draft.base) table=mine
      else{
        const old=parse(draft.base)
        const merged=merge(old,mine,base)
        table=merged.conflicts.length?
          merge(old,mine,base,await choose(path,merged.conflicts)).table:merged.table
      }
    }
    paths.set(name,path)
    bases.set(name,base)
    tables.set(name,table)
    const edits=changes(base,table)
    if(edits.length) files.set(path,write(table))
    diff.push(...edits.map(edit=>({...edit,path})))
  }
  const story=await storiesFor(head,drafts,choose,tables)
  for(const [path,text] of story.stories){
    if(text!==(head.files.get(path)??'')) files.set(path,text)
  }
  return {head,bases,tables,files,paths,scenes,notices,stories:story.stories,diff:[...diff,...story.diff],
    errors:[...check(tables),...story.errors]}
}
/** @typedef {Awaited<ReturnType<typeof combine>>} Model */
/** @param {Drafts} drafts @param {Parameters<typeof combine>[2]} choose
 * @param {(model:Model)=>Promise<boolean>} review @param {()=>Promise<unknown>} clear
 * @param {typeof load} [read] @param {typeof commit} [send] */
export async function publish(drafts,choose,review,clear,read=load,send=commit){
  while(true){
    const model=await combine(await read(),drafts,choose)
    if(!await review(model) || model.errors.length) return
    if(await send(model.head,model.files)){
      await clear()
      return model
    }
  }
}
