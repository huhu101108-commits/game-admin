// @ts-check
import {read,write,section} from './yarn.js'
/** @param {string} base @param {string} mine @param {string} remote @param {Set<string>} [theirs] */
export function mergeStory(base,mine,remote,theirs=new Set()){
  const [b,m,r]=[base,mine,remote].map(read)
  const conflicts=[]
  const keys=new Set([...r.nodes.keys(),...m.nodes.keys(),...b.nodes.keys()])
  for(const key of keys){
    const [old,local,live]=[b,m,r].map(doc=>{
      const n=doc.nodes.get(key)
      return n?section(n,doc.eol):''
    })
    if(old===local || local===live) continue
    const column='노드'
    if(live!==old){
      conflicts.push({key,column,mine:local||'삭제',remote:live||'삭제'})
      if(theirs.has(JSON.stringify([key,column]))) continue
    }
    const node=m.nodes.get(key)
    if(node) r.nodes.set(key,node)
    else r.nodes.delete(key)
  }
  return {text:!r.nodes.size?'':base===remote?mine:write(r),conflicts}
}
/** 앞뒤의 같은 줄을 빼고 바뀐 부분만 남긴다. @param {string} old @param {string} value */
function changedPart(old,value){
  const a=old.split(/\r?\n/), b=value.split(/\r?\n/)
  while(a.length && b.length && a[0]===b[0]){a.shift();b.shift()}
  while(a.length && b.length && a.at(-1)===b.at(-1)){a.pop();b.pop()}
  return [a.join('\n'),b.join('\n')]
}
/** @param {string} path @param {string} base @param {string} text */
export function storyChanges(path,base,text){
  const a=read(base), b=read(text)
  const result=[]
  for(const key of new Set([...a.nodes.keys(),...b.nodes.keys()])){
    const x=a.nodes.get(key),y=b.nodes.get(key)
    const old=x?section(x,a.eol):'', value=y?section(y,b.eol):''
    if(old===value) continue
    const [before,after]=x && y?changedPart(old,value):[old||'새 노드',value||'삭제']
    result.push({path,key,column:'대사',old:before,value:after,i:0,j:0})
  }
  return result
}
