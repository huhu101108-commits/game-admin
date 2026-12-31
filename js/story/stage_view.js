// @ts-check
import {el} from '../dom.js'
/** @typedef {ReturnType<import('../github/assets.js').resources>} Resources */
/** @param {HTMLElement} box @param {ReturnType<import('./scene_layout.js').layout>} scene
 * @param {Resources} assets @param {(index:number)=>void} next @param {()=>void} stop */
export function view(box,scene,assets,next,stop){
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 '+scene.width+' '+scene.height)
  svg.onclick=()=>next(-1)
  box.replaceChildren(svg)
  /** 배경과 캐릭터를 덮는 판. 글상자는 덮지 않는다. */
  let cover=el('div'), before='0'
  /** 한 번 읽은 그림. 줄을 넘길 때 깜빡이지 않게 다시 쓴다. @type {Map<string,HTMLImageElement>} */
  const loaded=new Map()
  /** @param {string} name @param {string} cls @param {string} [text] @param {()=>void} [click] */
  function place(name,cls,text='',click=undefined){
    const rect=scene.rects.get(name)
    const node=click?el('button',text):el('div',text)
    if(!rect) return node
    const frame=document.createElementNS(ns,'foreignObject')
    for(const [key,v] of Object.entries(rect)){
      if(key!=='size') frame.setAttribute(key,String(v))
    }
    if(rect.size) frame.setAttribute('font-size',String(rect.size))
    node.className=cls
    if(click) node.onclick=e=>{e.stopPropagation();click()}
    frame.append(node)
    svg.append(frame)
    return node
  }
  /** @param {string} name @param {string} id @param {string} dir @param {boolean} [dim] */
  function image(name,id,dir,dim=false){
    const node=place(name,'picture '+dir+(dim?' dim':''),id)
    const prefix='art/'+dir+'/'+id
    const path=assets.find(prefix,/^\.(jpg|png|webp)$/i)
    if(!path || dir==='backgrounds' && assets.find(prefix,/^\.tscn$/)) return
    const known=loaded.get(path)
    if(known){node.replaceChildren(known);return}
    assets.url(path).then(url=>{
      if(!node.isConnected || !url) return
      const img=el('img')
      img.alt=id
      img.onload=()=>{loaded.set(path,img);node.replaceChildren(img)}
      img.src=url
    }).catch(()=>{})
  }
  /** @param {import('./story_run.js').Run} run @param {(id:string)=>string} translate */
  function draw(run,translate){
    before=cover.style.opacity||'0'
    svg.replaceChildren()
    const s=run.state
    image('Background',s.background,'backgrounds')
    const people=s.manual?s.slots:new Map([['center',s.speaker]])
    for(const slot of ['left','right','center']){
      const id=people.get(slot)
      if(!id) continue
      const face=s.faces.get(id)
      image(slot==='left'?'PortraitLeft':slot==='right'?'PortraitRight':'Portrait',
        id+(face?'_'+face:''),'portraits',s.manual && !!s.speaker && id!==s.speaker)
    }
    cover=place('Cover','cover')
    cover.style.opacity=s.dark?'1':'0'
    place('TextFrame','dialogue')
    place('SpeakerLabel','speaker',translate(s.speaker))
    place('TextLabel','speech',s.text)
    run.options.forEach((step,i)=>place('OptionButton'+(i+1),'choice',step.line.text,()=>next(i)))
    place('SkipButton','skip',translate('story.skip'),stop)
  }
  /** 바로 앞 장면의 밝기에서 지금 밝기로 바꾼다. @param {number} duration */
  draw.fade=duration=>cover.animate({opacity:[before,cover.style.opacity]},duration)
  return draw
}
