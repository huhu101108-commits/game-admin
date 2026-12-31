// @ts-check
import {el} from '../dom.js'
import {resources,scenePath} from '../github/assets.js'
import {layout} from './scene_layout.js'
import {Run} from './story_run.js'
import {command} from './cues.js'
import {view} from './stage_view.js'

/** @typedef {{doc:import('./yarn.js').Yarn,title:string,index:number,background:string,english:boolean}} Start */
/** @param {HTMLElement} panel @param {import('../save/workflow.js').Model} model @param {()=>void} language */
export function preview(panel,model,language){
  const assets=resources(model.head.assets??new Map())
  const bar=el('div'),box=el('div'),choices=el('div'),status=el('small','장면 읽는 중')
  const first=el('button','처음부터'),selected=el('button','고른 줄부터')
  const full=el('button','전체 화면'),lang=el('button')
  bar.className='playbar'
  box.className='stage'
  choices.className='answers'
  bar.append(first,selected,lang,full)
  panel.replaceChildren(el('h3','미리보기'),box,bar,choices,status)
  let version=0,closed=false,waiting=false
  /** 기다리는 연출을 바로 끝낸다. */
  let hurry=()=>{}
  /** @type {Start} */ let start
  /** @type {Run} */ let run
  /** @type {ReturnType<typeof view>} */ let draw
  /** @type {HTMLAudioElement|undefined} */ let music
  let track=''
  /** @type {FontFace|undefined} */ let bodyFont
  /** @type {Set<HTMLAudioElement>} */ const sounds=new Set()
  /** @param {string} id */
  function translate(id){
    const t=model.tables.get('texts')
    const row=t?.rows.find(r=>r[0]===id)
    return row && t && (row[t.columns.indexOf(start.english?'en':'ko')]||row[t.columns.indexOf('ko')])||id
  }
  function silence(){
    track=''
    music?.pause()
    music=undefined
    for(const sound of sounds) sound.pause()
    sounds.clear()
  }
  /** @param {string} id @param {boolean} loop */
  async function play(id,loop){
    const token=version
    const path=assets.find('sound/'+(loop?'music':'effects')+'/'+id,/^\.(wav|mp3|ogg)$/i)
    if(!path) return
    try{
      const url=await assets.url(path)
      if(token!==version || loop && track!==id) return
      const audio=new Audio(url)
      audio.loop=loop
      if(loop) music=audio
      else{
        sounds.add(audio)
        audio.onended=()=>sounds.delete(audio)
      }
      await audio.play()
    }catch{if(token===version) status.textContent='소리를 재생할 수 없습니다.'}
  }
  function stop(){
    version++
    hurry()
    waiting=false
    silence()
    choices.replaceChildren()
    status.textContent='재생 끝'
    run?.reset()
    if(draw && run) draw(run,translate)
  }
  /** @param {number} choice @param {boolean} [silent] */
  async function next(choice,silent=false){
    if(waiting) return hurry()
    if(!draw || !run || run.options.length && choice<0) return
    const token=version
    waiting=true
    choices.replaceChildren()
    for(let n=0;n<1000;n++){
      const event=run.advance(choice)
      choice=-1
      if(event==='end'){
        if(silent && n>0){ waiting=false;status.textContent='마지막 연출';return }
        stop()
        return
      }
      draw(run,translate)
      if(!silent && track!==run.state.music){
        music?.pause()
        track=run.state.music
        if(track) play(track,true)
      }
      if(event==='speech'||event==='options'){
        waiting=false
        run.options.forEach(({line},i)=>{
          const button=el('button',line.text)
          button.onclick=()=>next(i)
          choices.append(button)
        })
        status.textContent=event==='options'?'답을 고르세요.':'화면을 누르면 다음 줄로 넘어갑니다.'
        return
      }
      if(silent) continue
      const [op,a,b]=command(event)
      if(op==='sound') play(a,false)
      if(op==='fade'||op==='wait'){
        const duration=Number(op==='fade'?b:a)*1000
        if(!Number.isFinite(duration) || duration<0) continue
        status.textContent=op==='wait'?'기다리는 중':'화면 전환 중'
        const fade=op==='fade'?draw.fade(duration):undefined
        await new Promise(resolve=>{
          const timer=setTimeout(resolve,duration)
          hurry=()=>{clearTimeout(timer);resolve(undefined)}
        })
        fade?.finish()
        hurry=()=>{}
        if(token!==version) return
      }
    }
    stop()
  }
  /** @param {number} index @param {boolean} [silent] */
  function begin(index,silent=false){
    if(!draw || !start) return
    stop()
    run=new Run(start.doc,start.title,start.background,index)
    next(-1,silent)
  }
  first.onclick=()=>begin(0)
  selected.onclick=()=>begin(start.index)
  lang.onclick=language
  full.onclick=async()=>{
    if(document.fullscreenElement) await document.exitFullscreen()
    else await panel.requestFullscreen().catch(()=>{status.textContent='전체 화면을 열 수 없습니다.'})
  }
  const sourceText=model.scenes.get(scenePath)
  const scene=sourceText?Promise.resolve(sourceText):assets.scene()
  scene.then(source=>{
    if(closed) return
    draw=view(box,layout(source,model.head.project,model.scenes),assets,next,stop)
    if(start) begin(start.index,true)
  }).catch(()=>{status.textContent='대사 장면을 읽지 못했습니다.'})
  if(assets.font) assets.url(assets.font).then(async url=>{
    if(!url) return
    const font=await new FontFace('StoryBody','url('+url+')').load()
    if(!closed){ bodyFont=font;document.fonts.add(font) }
  }).catch(()=>{})
  return {
    /** @param {Start} value */
    update(value){
      start=value
      lang.textContent=start.english?'한국어 보기':'영어 보기'
      begin(value.index,true)
    },
    close(){closed=true;stop();assets.close();if(bodyFont) document.fonts.delete(bodyFont)}
  }
}
