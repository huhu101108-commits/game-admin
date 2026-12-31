// @ts-check
import {inverse,resize,rectangle} from './rect_math.js'
/** @typedef {import('./scene_tree.js').Item} Item */
/** @typedef {import('./rect_math.js').Point} Point */
/** @typedef {ReturnType<import('./canvas_view.js').canvasView>} View */
/** @param {number[]} matrix @param {Point} d */
function delta(matrix,d){
  return inverse([...matrix.slice(0,4),0,0],d)
}
/** @param {Item[]} nodes @param {Point} d @param {number} [grip] */
export function movement(nodes,d,grip=-1){
  return nodes.flatMap(node=>{
    if(node.locked || nodes.some(n=>n!==node && !n.locked && node.key.startsWith(n.key+'/'))) return []
    const r=node.rect
    const shift=delta(node.world,d)
    if(grip<0) return resize(node,{x:r.x+shift.x,y:r.y+shift.y})
    const change=delta(r.matrix,d)
    const left=grip===0||grip===3,top=grip<2
    const width=Math.max(1,r.width+(left?-1:1)*change.x)
    const height=Math.max(1,r.height+(top?-1:1)*change.y)
    // 회전축이 크기에 비례하는 경우에도 반대쪽 모서리는 제자리에 둔다.
    const p=new Map(node.props)
    for(const patch of resize(node,{width,height})) p.set(patch.column,patch.value||'0')
    const next=rectangle(p,node.parentSize,node.world)
    const anchor=(grip+2)%4
    const a=r.corners[anchor],b=next.corners[anchor]
    const correction=delta(node.world,{x:a.x-b.x,y:a.y-b.y})
    return resize(node,{x:r.x+correction.x,y:r.y+correction.y,width,height})
  })
}
/** @param {number[]} points @param {number[]} targets @param {number} shift @param {number} radius */
function near(points,targets,shift,radius){
  let best=radius,guide,adjusted=shift
  for(const p of points) for(const t of targets){
    const distance=Math.abs(t-p-shift)
    if(distance<best){best=distance;guide=t;adjusted=t-p}
  }
  return {guide,adjusted}
}
/** @param {number} a @param {number} b */
const edges=(a,b)=>[a,(a+b)/2,b]
/** @param {View} view @param {Item[]} items @param {Item[]} picked @param {Point} d @param {number} grip */
function snap(view,items,picked,d,grip){
  const x=edges(0,view.size.width),y=edges(0,view.size.height)
  for(const node of items){
    if(!node.visible || picked.some(n=>node.key===n.key||node.key.startsWith(n.key+'/'))) continue
    const b=node.rect.bounds
    x.push(...edges(b.left,b.right))
    y.push(...edges(b.top,b.bottom))
  }
  const xs=[],ys=[]
  for(const node of picked){
    const b=node.rect.bounds
    xs.push(...(grip<0?edges(b.left,b.right):[node.rect.corners[grip].x]))
    ys.push(...(grip<0?edges(b.top,b.bottom):[node.rect.corners[grip].y]))
  }
  const a=near(xs,x,d.x,6/view.zoom),b=near(ys,y,d.y,6/view.zoom)
  return {dx:a.adjusted,dy:b.adjusted,guides:{x:a.guide,y:b.guide}}
}
/** @typedef {import('./tscn.js').Patch} Patch */
/** @param {View} view @param {{items:()=>Map<string,Item>,selected:Set<string>,pick:(key:string,multi:boolean)=>void,
 * preview:(changes:Patch[],guides:{x?:number,y?:number})=>void,finish:(changes:Patch[])=>void,
 * snap:()=>boolean,multi:()=>boolean,pan:()=>boolean}} actions */
export function bindDrag(view,actions){
  const {root}=view
  /** @type {Map<number,Point>} */ const pointers=new Map()
  /** @type {Item[]} */ let picked=[],all=[]
  /** @type {Patch[]} */ let changes=[]
  let start={x:0,y:0},grip=-1,dragging=false,panning=false,pinch=false,cycle=''
  /** @param {MouseEvent} e */
  function position(e){
    const rect=root.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  /** @param {Point[]} pair */
  function pairInfo([a,b]){
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:Math.hypot(b.x-a.x,b.y-a.y)}
  }
  root.onpointerdown=e=>{
    root.focus({preventScroll:true})
    root.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,position(e))
    if(pointers.size>1){
      pinch=true
      if(changes.length) actions.preview([],{})
      changes=[]
      return
    }
    start=position(e)
    const pt=view.local(start)
    grip=view.handle(pt)
    dragging=false
    cycle=''
    const hits=view.hit(pt)
    panning=actions.pan()||e.button===1||grip<0&&!hits.length
    if(panning) return
    if(grip<0){
      const current=hits.find(k=>actions.selected.has(k))
      if(e.shiftKey||actions.multi()) actions.pick(hits[0],true)
      else if(!current) actions.pick(hits[0],false)
      else cycle=hits[(hits.indexOf(current)+1)%hits.length]
    }
    all=[...actions.items().values()]
    picked=all.filter(n=>actions.selected.has(n.key))
  }
  root.onpointermove=e=>{
    const old=pointers.get(e.pointerId)
    if(!old) return
    const before=[...pointers.values()]
    const p=position(e)
    pointers.set(e.pointerId,p)
    if(pinch){
      if(before.length===2){
        const a=pairInfo(before),b=pairInfo([...pointers.values()])
        if(a.length>0) view.enlarge(b.length/a.length,a)
        view.pan(b.x-a.x,b.y-a.y)
      }
      return
    }
    if(panning){view.pan(p.x-old.x,p.y-old.y);return}
    if(!dragging && Math.hypot(p.x-start.x,p.y-start.y)<4) return
    dragging=true
    const d={x:(p.x-start.x)/view.zoom,y:(p.y-start.y)/view.zoom}
    const {dx,dy,guides}=actions.snap()?snap(view,all,picked,d,grip):{dx:d.x,dy:d.y,guides:{}}
    changes=movement(picked,{x:dx,y:dy},grip)
    actions.preview(changes,guides)
  }
  root.onpointerup=e=>{
    pointers.delete(e.pointerId)
    if(!pinch&&!panning){
      if(dragging) actions.finish(changes)
      else if(cycle) actions.pick(cycle,false)
    }
    if(!pointers.size) pinch=false
    changes=[]
  }
  root.onpointercancel=e=>{
    pointers.delete(e.pointerId)
    if(!pointers.size) pinch=false
    changes=[]
    actions.preview([],{})
  }
  root.onwheel=e=>{
    e.preventDefault()
    if(e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY)) view.pan(-e.deltaX,-e.deltaY)
    else view.enlarge(Math.exp(-e.deltaY*.0015),position(e))
  }
}
