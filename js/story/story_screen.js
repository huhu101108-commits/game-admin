// @ts-check
import {el,get,notice} from '../dom.js'
import {catalog} from '../github/assets.js'
import {isStory} from '../github/repo_files.js'
import {read,write,ensure,make,boundary,move} from './yarn.js'
import {command} from './cues.js'
import {pathFor} from './story_files.js'
import {renderLines} from './line_list.js'
import {picker,select} from './cue_picker.js'
import {preview} from './preview.js'

/** @param {import('../save/workflow.js').Model} model @param {(path:string)=>void} store
 * @param {string} [start] */
export function storyScreen(model,store,start=''){
  const {stories,tables}=model
  const data=catalog(model.head.assets??new Map(),tables)
  const stages=tables.get('stages')
  const ids=stages?.rows.map(r=>r[0]).filter(id=>isStory(pathFor(id,false)))??[]
  const sidebar=get('#stages'),toolbar=get('#story-tools'),list=get('#lines')
  const menu=get('#node-menu')
  let stage=ids[0]??'', english=false, name='',index=-1
  let doc=read(''),path='',background=''
  /** @type {Map<string,{value:string|undefined,name:string,index:number}[]>} */
  const histories=new Map()
  const player=preview(get('#preview'),model,()=>switchLanguage())
  const lines=()=>doc.nodes.get(name)?.lines??[]
  const pre=()=>stage+'_pre', post=()=>stage+'_post'
  const names=()=>[...new Set([pre(),post(),...doc.nodes.keys()])]
  const options=()=>({data,tables,names:[...doc.nodes.keys()]})
  function show(){
    player.update({doc,title:name,index:Math.max(index,0),background,english})
  }
  function mark(){
    for(const row of list.querySelectorAll('[data-index]'))
      row.classList.toggle('current',row.getAttribute('data-index')===String(index))
    const line=lines()[index]
    for(const button of toolbar.querySelectorAll('button')){
      if(['위로','아래로','빼기'].includes(button.textContent||'')) button.disabled=!line
      if(button.textContent==='답 추가') button.disabled=line?.kind!=='option'
      if(button.textContent==='되돌리기') button.disabled=!histories.get(path)?.length
    }
    show()
  }
  function badges(){
    for(const button of sidebar.querySelectorAll('button')){
      const id=button.value
      button.classList.toggle('active',id===stage)
      const label=[stories.get(pathFor(id,false))?'한':'',stories.get(pathFor(id,true))?'영':''].filter(Boolean)
      if(button.lastElementChild) button.lastElementChild.textContent=label.join(' · ')||'—'
    }
  }
  /** @param {number} i */
  function selectLine(i){
    if(index===i) return
    index=i
    mark()
  }
  function persist(){
    const text=write(doc)
    stories.set(path,text)
    store(path)
    badges()
  }
  /** @param {number} i @param {()=>void} fn @param {boolean} redraw */
  function update(i,fn,redraw){
    const undo=histories.get(path)??[]
    undo.push({value:stories.get(path),name,index})
    if(undo.length>100) undo.shift()
    histories.set(path,undo)
    index=i
    fn()
    const current=lines()[index]
    if(current?.kind==='command'){
      const [op,target]=command(current.text)
      if(op==='jump' && target && !doc.nodes.has(target)) ensure(doc,target)
    }
    persist()
    if(redraw) render(true)
    else mark()
  }
  /** @param {string} kind @param {string} [text] @param {boolean} [answer] @param {string} [speaker] */
  function insert(kind,text='',answer=false,speaker=''){
    const current=lines()[index]
    const at=!current?lines().length:answer?index+1:boundary(lines(),index)
    const indent=(current?.indent??0)+(answer?4:0)
    update(at,()=>{
      ensure(doc,name).lines.splice(at,0,make(kind,indent,text,speaker))
    },true)
  }
  /** @param {number} i */
  function enter(i){
    index=i
    const line=lines()[i]
    insert('speech','',line.kind==='option',line.speaker)
  }
  function undo(){
    const previous=histories.get(path)?.pop()
    if(!previous) return
    if(previous.value===undefined) stories.delete(path)
    else stories.set(path,previous.value)
    open(previous.name,previous.index)
    store(path)
  }
  /** @param {boolean} [focus] */
  function render(focus=false){
    const nodes=select(names(),name,k=>k===pre()?'전투 전':k===post()?'전투 뒤':k)
    nodes.setAttribute('aria-label','노드')
    nodes.onchange=()=>open(nodes.value)
    const lang=select(['ko','en'],english?'en':'ko',v=>v==='ko'?'한국어':'영어')
    lang.setAttribute('aria-label','언어')
    lang.onchange=switchLanguage
    menu.replaceChildren(el('strong',stage),nodes,lang)
    const source=read(stories.get(pathFor(stage,false))??'')
    renderLines(list,lines(),english?source.nodes.get(name)?.lines??[]:undefined,options(),{select:selectLine,enter,update})
    badges()
    mark()
    const row=list.querySelector('[data-index="'+index+'"]')
    if(focus){
      const field=/** @type {HTMLElement|null} */(row?.querySelector('textarea,.line-inputs button')??null)
      field?.focus({preventScroll:true})
    }
    row?.scrollIntoView({block:'nearest'})
  }
  /** @param {string} title @param {number} [i] */
  function open(title,i=-1){
    path=pathFor(stage,english)
    background=stages?.rows.find(r=>r[0]===stage)?.[stages.columns.indexOf('background')]??''
    doc=read(stories.get(path)??stories.get(pathFor(stage,false))??'')
    name=title
    index=lines()[i] && lines()[i].kind!=='note'?i:lines().findIndex(l=>l.kind!=='note')
    render(i>=0)
  }
  function switchLanguage(){
    english=!english
    open(name,index)
  }
  /** @param {string} file @param {number} [i] @param {number} [j] */
  function go(file,i=-1,j=-1){
    stage=file.slice(6).split('.')[0]
    english=file.endsWith('.en.yarn')
    const title=[...read(stories.get(file)??'').nodes.keys()][j]??pre()
    open(title,i)
  }
  sidebar.replaceChildren(el('h3','스테이지'))
  for(const id of ids){
    const button=el('button')
    button.value=id
    button.append(el('span',id),el('b'))
    button.onclick=()=>go(pathFor(id,english))
    sidebar.append(button)
  }
  toolbar.replaceChildren()
  /** @param {string} label @param {()=>void} fn */
  function action(label,fn){
    const button=el('button',label)
    button.onclick=fn
    toolbar.append(button)
  }
  action('＋ 대사',()=>insert('speech'))
  action('고르는 말',()=>insert('option'))
  action('답 추가',()=>insert('speech','',true))
  action('연출 넣기',()=>picker('<<background>>',options(),text=>insert('command',text)))
  action('노드 이동',()=>picker('<<jump>>',options(),text=>insert('command',text)))
  action('끝내기',()=>insert('command','<<stop>>'))
  for(const [i,label] of ['위로','아래로'].entries())
    action(label,()=>update(index,()=>{index=move(lines(),index,i?1:-1)},true))
  action('빼기',()=>update(index,()=>{
    const rows=lines()
    rows.splice(index,boundary(rows,index)-index)
    if(!rows.some(l=>l.kind!=='note')){
      doc.nodes.delete(name)
      if(name!==pre() && name!==post()) name=pre()
    }
    if(![...doc.nodes.values()].some(n=>n.lines.some(l=>l.kind!=='note'))) doc=read('')
    index=Math.min(index,lines().length-1)
    while(index>=0 && lines()[index].kind==='note') index--
  },true))
  action('되돌리기',undo)
  get('#story').onkeydown=e=>{
    if(e.ctrlKey && e.key.toLowerCase()==='z'){e.preventDefault();undo()}
  }
  if(stage) go(isStory(start)?start:pathFor(stage,false))
  else{list.replaceChildren();toolbar.replaceChildren();menu.replaceChildren();notice('수치에서 스테이지 번호를 확인하세요.')}
  return {go,current:()=>path,close:player.close}
}
