// @ts-check
import {get,el} from '../dom.js'
import {parseScene,writeScene,fields} from './tscn.js'
import {viewport} from './rect_math.js'
import {expand} from './scene_tree.js'
import {canvasView} from './canvas_view.js'
import {nodeList} from './node_list.js'
import {properties} from './property_panel.js'
import {bindDrag,movement} from './drag.js'
/** @typedef {import('./tscn.js').Patch} Patch */
/** @param {import('../save/workflow.js').Model} model @param {(path:string)=>void} store @param {string} [start] */
export function layoutScreen(model,store,start=''){
  const {scenes,head}=model
  const root=get('#layout'),box=get('#board'),bar=get('#layout-tools'),panel=get('#properties')
  const selected=new Set()
  let path='',source=''
  /** @type {Map<string,import('./scene_tree.js').Item>} */ let items=new Map()
  /** @type {Map<string,string[]>} */ const history=new Map()
  const size=viewport(head.project??'')
  const view=canvasView(box,size,model)
  const list=nodeList(get('#scene-list'),scenes,open,(key,shift)=>pick(key,shift||multi))
  let multi=false,snap=true,pan=false
  const picked=()=>[...items.values()].filter(n=>selected.has(n.key))
  function show(){
    list.mark(selected,items)
    view.render(items,selected)
    properties(panel,picked(),path,scenes,open,commit,reset)
    undoButton.disabled=!history.get(path)?.length
  }
  /** @param {string} key @param {boolean} [multiple] */
  function pick(key,multiple=false){
    if(!multiple) selected.clear()
    if(selected.has(key)) selected.delete(key)
    else selected.add(key)
    show()
  }
  /** @param {string} next */
  function open(next){
    if(!scenes.has(next)) return
    path=next
    source=scenes.get(path)??''
    items=expand(scenes,path,size)
    selected.clear()
    list.render(path,items)
    view.fit()
    show()
  }
  /** @param {string} text */
  function save(text){
    scenes.set(path,text)
    source=text
    items=expand(scenes,path,size)
    store(path)
    show()
    if(document.activeElement===document.body) view.root.focus({preventScroll:true})
  }
  /** @param {Patch[]} patches */
  function commit(patches){
    const text=writeScene(parseScene(source),patches)
    if(text===source){show();return}
    const stack=history.get(path)??[]
    stack.push(source)
    if(stack.length>100) stack.shift()
    history.set(path,stack)
    save(text)
  }
  function undo(){
    const text=history.get(path)?.pop()
    if(text!==undefined) save(text)
  }
  function reset(){
    const base=parseScene(head.files.get(path)??'')
    const current=parseScene(source)
    const patches=[]
    for(const key of selected){
      const before=base.nodes.get(key)?.props
      const after=current.nodes.get(key)?.props
      if(!before || !after) continue
      for(const column of fields){
        if(before.get(column)!==after.get(column)) patches.push({key,column,value:before.get(column)??''})
      }
    }
    commit(patches)
    view.root.focus({preventScroll:true})
  }
  bindDrag(view,{items:()=>items,selected,pick,finish:commit,snap:()=>snap,multi:()=>multi,pan:()=>pan,
    preview(patches,guides){
      const files=new Map(scenes)
      files.set(path,writeScene(parseScene(source),patches))
      view.render(expand(files,path,size),selected,guides)
    }})
  bar.replaceChildren()
  /** @param {string} label @param {()=>void} action @param {string} [title] */
  function button(label,action,title=label){
    const b=el('button',label)
    b.title=title
    b.setAttribute('aria-label',title)
    b.onclick=action
    bar.append(b)
    return b
  }
  /** @param {string} label @param {boolean} initial @param {(v:boolean)=>void} action */
  function toggle(label,initial,action){
    const b=button(label,()=>{
      initial=!initial
      b.setAttribute('aria-pressed',String(initial))
      action(initial)
    })
    b.setAttribute('aria-pressed',String(initial))
  }
  toggle('여러 개',multi,v=>multi=v)
  toggle('붙이기',snap,v=>snap=v)
  toggle('화면 이동',pan,v=>pan=v)
  button('−',()=>view.enlarge(.8),'축소')
  button('＋',()=>view.enlarge(1.25),'확대')
  button('맞춤',view.fit)
  const undoButton=button('되돌리기',undo)
  root.onkeydown=e=>{
    if(e.ctrlKey && e.key.toLowerCase()==='z'){e.preventDefault();undo();return}
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement) return
    const arrows=new Map([['ArrowLeft',[-1,0]],['ArrowRight',[1,0]],['ArrowUp',[0,-1]],['ArrowDown',[0,1]]])
    const shift=arrows.get(e.key)
    if(!shift) return
    e.preventDefault()
    const step=e.shiftKey?10:1
    if(pan) view.pan(shift[0]*step,shift[1]*step)
    else commit(movement(picked(),{x:shift[0]*step,y:shift[1]*step}))
  }
  const home='ui/screens/home/home_screen.tscn'
  open(scenes.has(start)?start:scenes.has(home)?home:[...scenes.keys()][0])
  return {current:()=>path,go:open,close:view.close}
}
