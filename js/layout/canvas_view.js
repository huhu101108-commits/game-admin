// @ts-check
import {vector,inverse} from './rect_math.js'
import {ink} from './tscn.js'
import {info} from '../tables/table_info.js'
import {resources} from '../github/assets.js'
/** @typedef {import('./scene_tree.js').Item} Item */
/** @typedef {import('./rect_math.js').Point} Point */
/** @typedef {import('./rect_math.js').Size} Size */
/** @template {keyof SVGElementTagNameMap} K @param {K} tag @param {Record<string,string|number>} attrs */
function svg(tag,attrs){
  const element=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs)) element.setAttribute(k,String(v))
  return element
}
/** @param {string|undefined} value @param {string} defaultColor */
function color(value,defaultColor){
  if(!value) return defaultColor
  const [r,g,b,a=1]=vector(value)
  return 'rgba('+[255*r,255*g,255*b,a].join(',')+')'
}
/** @param {string} raw */
function unquote(raw){
  try{return String(JSON.parse(raw))}catch{return raw.slice(1,-1)}
}
/** 그 노드의 코드가 목록에 있는 파일인지. @param {Item} item @param {string[]} files */
function hasScript(item,files){
  return files.some(file=>item.props.get('script')?.endsWith('/'+file))
}
/** @param {HTMLElement} box @param {Size} size @param {import('../save/workflow.js').Model} model */
export function canvasView(box,size,model){
  const assets=resources(model.head.assets??new Map())
  const text=model.tables.get('texts')
  const names=new Map(text?.rows.map(r=>[r[0],r[text.columns.indexOf('ko')]]))
  const root=svg('svg',{'aria-label':'화면 배치 편집',tabindex:0})
  const surface=svg('g',{}),overlay=svg('g',{})
  root.append(surface,overlay)
  box.replaceChildren(root)
  let zoom=1,x=0,y=0
  /** @type {Item[]} */ let ordered=[]
  /** @type {Item[]} */ let picked=[]
  /** @type {Point[]} */ let handles=[]
  /** @type {Map<string,string>} */ const urls=new Map()
  /** @param {SVGGElement} group @param {Item} item */
  function draw(group,item){
    const {props:p,rect:r,type,name}=item
    const generated=item.missing || /Particles|3D/.test(type) || p.has('material') ||
      hasScript(item,info.shownByCode)
    const w=r.width|| (generated?150:0),h=r.height|| (generated?48:0)
    if(w<=0||h<=0) return
    const button=type.endsWith('Button')
    // 글과 아이콘이 함께 있는 버튼은 아이콘을 왼쪽에 두고 글을 그 옆에 쓴다.
    const image=p.get('texture')||p.get('icon')||p.get('texture_normal')
    const background=generated?'':type==='ColorRect'?color(p.get('color'),'white'):
      button && p.get('flat')!=='true'?'#343b48':type==='Panel'?'#252a32e0':''
    const raw=unquote(p.get('text')??'""')
    const words=names.get(raw)||raw
    const iconSpace=words && p.has('icon')?Math.min(w,h)*.8:0
    const placeholder=generated || (!words && !image && !background &&
      (type!=='Control'||hasScript(item,info.drawnByCode)))
    if(background||placeholder){
      group.append(svg('rect',{width:w,height:h,fill:background||'#a2b4cd30',rx:button?6:0,
        stroke:button||placeholder?'#a1acb969':'none'}))
    }
    if(image?.startsWith('art/')){
      const icon=p.has('icon')
      const side=Math.min(w,h)*(words?.7:1)
      const img=svg('image',{width:icon?side:w,height:icon?side:h,x:icon&&!words?(w-side)/2:iconSpace/8,
        y:icon?(h-side)/2:0,preserveAspectRatio:icon?'xMidYMid meet':
          p.get('stretch_mode')==='6'?'xMidYMid slice':p.get('stretch_mode')==='5'?'xMidYMid meet':'none'})
      group.append(img)
      const known=urls.get(image)
      if(known) img.setAttribute('href',known)
      else assets.url(image).then(url=>{
        if(url){urls.set(image,url);img.setAttribute('href',url)}
      }).catch(()=>{img.replaceWith(svg('rect',{width:w,height:h,fill:'#a2b4cd30'}))})
    }
    if(!words && !placeholder) return
    const align=Number(p.get('horizontal_alignment')??p.get('alignment')??(button||placeholder?1:0))
    const vertical=Number(p.get('vertical_alignment')??(button||placeholder?1:0))
    const lines=(words||name).split('\n')
    const pixels=r.size||Math.min(28,h)
    const frame=svg('svg',{width:w,height:h,overflow:'hidden'})
    lines.forEach((line,i)=>{
      const label=svg('text',{x:[iconSpace,(w+iconSpace)/2,w][align]??0,y:([0,(h-lines.length*pixels)/2,h-lines.length*pixels][vertical]??0)+(i+.82)*pixels,
        'font-size':pixels,'text-anchor':['start','middle','end'][align]??'start',fill:color(p.get(ink),'#ebeff5')})
      label.textContent=line
      frame.append(label)
    })
    group.append(frame)
  }
  /** @param {{x?:number,y?:number}} [guides] */
  function highlight(guides={}){
    overlay.replaceChildren()
    handles=[]
    for(const item of picked){
      const corners=item.rect.corners
      overlay.append(svg('polygon',{points:corners.map(p=>p.x+','+p.y).join(' '),class:'outline'}))
      if(picked.length===1 && !item.locked){
        handles=corners
        for(const p of corners) overlay.append(svg('circle',{cx:p.x,cy:p.y,r:6/zoom,class:'grip'}))
      }
    }
    if(guides.x!==undefined) overlay.append(svg('line',{x1:guides.x,x2:guides.x,y1:0,y2:size.height}))
    if(guides.y!==undefined) overlay.append(svg('line',{y1:guides.y,y2:guides.y,x1:0,x2:size.width}))
  }
  function transform(){
    for(const g of [surface,overlay]) g.setAttribute('transform','translate('+x+' '+y+') scale('+zoom+')')
    highlight()
  }
  function fit(){
    zoom=Math.max(.01,Math.min((box.clientWidth-24)/size.width,(box.clientHeight-24)/size.height))
    x=(box.clientWidth-size.width*zoom)/2
    y=(box.clientHeight-size.height*zoom)/2
    transform()
  }
  const observer=new ResizeObserver(fit)
  observer.observe(box)
  fit()
  return {root,size,fit,get zoom(){return zoom},
    /** @param {Map<string,Item>} items @param {Set<string>} selected @param {{x?:number,y?:number}} [guides] */
    render(items,selected,guides={}){
      surface.replaceChildren(svg('rect',{...size,fill:'#20242b'}))
      picked=[...items.values()].filter(i=>selected.has(i.key))
      // 게임에서 연출 중에만 켜는 판은 겹쳐 칠하지 않고 부품 자리만 표시한다.
      const overlays=new Set([...items.values()].filter(n=>hasScript(n,info.shownByCode)).map(n=>n.key))
      ordered=[...items.values()].filter(i=>i.visible && ![...overlays].some(k=>
        k!==i.key && (k==='.' || i.key.startsWith(k+'/')))).sort((a,b)=>a.z-b.z)
      for(const item of ordered){
        const group=svg('g',{transform:'matrix('+item.rect.matrix.join(' ')+')','data-node':item.key,
          opacity:item.alpha})
        draw(group,item)
        surface.append(group)
      }
      highlight(guides)
    },
    /** @param {Point} p */
    hit(p){
      const keys=new Set()
      for(const item of [...ordered].reverse()){
        const {width,height,matrix}=item.rect
        const b=(item.owner===item.key?item:ordered.find(n=>n.key===item.owner)??item).rect.bounds
        if(b.left<=0 && b.top<=0 && b.right>=size.width && b.bottom>=size.height) continue
        const q=inverse(matrix,p)
        if(q.x>=0&&q.y>=0&&q.x<=width&&q.y<=height) keys.add(item.owner)
      }
      return [...keys]
    },
    /** @param {Point} p */
    handle(p){
      const distances=handles.map(c=>Math.hypot(c.x-p.x,c.y-p.y)*zoom)
      const nearest=Math.min(...distances)
      return nearest<=22?distances.indexOf(nearest):-1
    },
    /** @param {Point} p */
    local(p){return {x:(p.x-x)/zoom,y:(p.y-y)/zoom}},
    /** @param {number} dx @param {number} dy */
    pan(dx,dy){x+=dx;y+=dy;transform()},
    /** @param {number} factor @param {Point} [p] */
    enlarge(factor,p={x:box.clientWidth/2,y:box.clientHeight/2}){
      const next=Math.max(.025,Math.min(8,zoom*factor))
      x=p.x-(p.x-x)*next/zoom
      y=p.y-(p.y-y)*next/zoom
      zoom=next
      transform()
    },
    close(){observer.disconnect();assets.close()}
  }
}
