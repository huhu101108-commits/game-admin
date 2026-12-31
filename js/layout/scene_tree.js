// @ts-check
import {parseScene} from './tscn.js'
import {info} from '../tables/table_info.js'
import {identity,rectangle,vector} from './rect_math.js'
/** @typedef {Map<string,string>} Files */
/** @typedef {import('./tscn.js').SceneNode & {owner:string,missing:boolean,defaults:Files}} Part */
/** @param {Files} scenes @param {string} path @param {string[]} [chain] @returns {Map<string,Part>} */
function flatten(scenes,path,chain=[]){
  /** @type {Map<string,Part>} */ const parts=new Map()
  if(chain.includes(path) || !scenes.has(path)) return parts
  const doc=parseScene(scenes.get(path)??'')
  for(const node of doc.nodes.values()){
    const {key,instance}=node
    const nested=instance?flatten(scenes,instance,[...chain,path]):new Map()
    const inherited=nested.get('.')??parts.get(key)
    const defaults=inherited?.props??new Map()
    const props=new Map(defaults)
    for(const [k,v] of node.props){
      const id=v.match(/^ExtResource\("([^"]+)"\)$/)?.[1]
      props.set(k,id?doc.resources.get(id)??v:v)
    }
    const type=node.type||inherited?.type||'Control'
    parts.set(key,{...node,type,props,defaults,owner:parts.get(key)?.owner??key,missing:!!instance&&!nested.size || !!inherited?.missing})
    for(const [child,item] of nested){
      if(child==='.') continue
      const prefix=key==='.'?'':key+'/'
      const parent=item.parent==='.'?key:prefix+item.parent
      parts.set(prefix+child,{...item,key:prefix+child,parent,owner:key})
    }
  }
  return parts
}
/** @param {string} path @param {Part} node */
function isPlacedByCode(path,node){
  return info.placedByCode.some(rule=>rule.part?node.instance===rule.part:
    path===rule.scene && new RegExp(rule.node??'^$').test(node.name))
}
/** @param {Files} scenes @param {string} path @param {import('./rect_math.js').Size} size */
export function expand(scenes,path,size){
  const parts=flatten(scenes,path)
  /** @typedef {Part & {rect:import('./rect_math.js').Rect,parentSize:import('./rect_math.js').Size,
   * world:number[],alpha:number,inheritedAlpha:number,z:number,visible:boolean,locked:string}} Item */
  /** @type {Map<string,Item>} */ const items=new Map()
  for(const [key,node] of parts){
    const parent=items.get(node.parent)
    const parentSize=parent?.rect??size, world=parent?.rect.matrix??identity
    const p=node.props
    const rect=rectangle(p,parentSize,world)
    const z=Number(p.get('z_index')??0)+(p.get('z_as_relative')==='false'?0:parent?.z??0)
    const inheritedAlpha=(parent?.inheritedAlpha??1)*(vector(p.get('modulate'))[3]??1)
    const alpha=inheritedAlpha*(vector(p.get('self_modulate'))[3]??1)
    const visible=p.get('visible')!=='false' && (parent?.visible??true)
    let locked=''
    if(/Particles|3D/.test(node.type)) locked='이 노드는 2D 화면 속성으로 옮길 수 없습니다.'
    else if(parent?.type.endsWith('Container')) locked='Container가 자리를 정합니다.'
    else if(isPlacedByCode(path,node))
      locked='게임 코드가 자리를 정합니다.'
    else if(p.get('metadata/_edit_lock_')==='true') locked='고도에서 잠근 노드입니다.'
    else if(key==='.' && path.startsWith('ui/screens/')) locked='화면의 기준 노드입니다.'
    else if(['Node','AnimationPlayer'].includes(node.type)) locked='자리 속성이 없는 노드입니다.'
    items.set(key,{...node,rect,parentSize,world,alpha,inheritedAlpha,visible,z,locked})
  }
  return items
}
/** @typedef {ReturnType<typeof expand> extends Map<string,infer T>?T:never} Item */
/** @param {Files} scenes @param {string} part */
export function usage(scenes,part){
  const used=new Set([part])
  let previous=0
  while(used.size!==previous){
    previous=used.size
    for(const [path,source] of scenes){
      if(!used.has(path) && [...used].some(p=>source.includes('"res://'+p+'"'))) used.add(path)
    }
  }
  return [...used].filter(p=>p!==part && p.startsWith('ui/screens/')).length
}
