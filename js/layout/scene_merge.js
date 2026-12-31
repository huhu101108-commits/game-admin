// @ts-check
import {parseScene,writeScene,fields} from './tscn.js'
/** @param {string} base @param {string} mine */
export function sceneChanges(base,mine){
  if(base===mine) return []
  const a=parseScene(base),b=parseScene(mine)
  const diff=[]
  for(const [key,node] of a.nodes){
    const local=b.nodes.get(key)
    if(!local) continue
    for(const column of fields){
      const old=node.props.get(column)??'',value=local.props.get(column)??''
      if(old!==value) diff.push({key,column,old,value,i:0,j:0})
    }
  }
  return diff
}
/** @param {string} base @param {string} mine @param {string} remote @param {Set<string>} [theirs] */
export function mergeScene(base,mine,remote,theirs=new Set()){
  const live=parseScene(remote)
  const conflicts=[],patches=[]
  const removed=new Set()
  for(const patch of sceneChanges(base,mine)){
    const {key,column,old,value}=patch
    const node=live.nodes.get(key)
    if(!node){removed.add(key);continue}
    const current=node.props.get(column)??''
    if(current===value) continue
    if(current!==old){
      conflicts.push({key,column,mine:value||'기본값',remote:current||'기본값'})
      if(theirs.has(JSON.stringify([key,column]))) continue
    }
    patches.push(patch)
  }
  return {text:writeScene(live,patches),conflicts,removed}
}
