// @ts-check
import {config} from './config.js'
import {readKey,remember,forget} from './github/key_store.js'
import {storyScreen} from './story/story_screen.js'
import {storyChanges} from './story/story_merge.js'
import {changes} from './save/workflow.js'
import {layoutScreen} from './layout/layout_screen.js'
import {sceneChanges} from './layout/scene_merge.js'
import {load,isStory,isScene} from './github/repo_files.js'
import {drafts,openStore,persist} from './drafts/draft_store.js'
import {parse,write} from './tables/csv.js'
import {editor} from './tables/tables_screen.js'
import {choose,review,recover,removedNotice} from './save/save_panel.js'
import {combine,publish} from './save/workflow.js'
import {get,el,notice} from './dom.js'

const screens=[{title:'수치',open:editor},{title:'스토리',open:storyScreen},{title:'화면 배치',open:layoutScreen}]
const layout=get('#layout')
const story=get('#story')
let active=0
const last=['characters','','']
const main=get('main'), header=get('header'), login=get('#login')
const input=/** @type {HTMLInputElement} */(get('#key'))
let state=get('#state')
/** @type {IDBDatabase} */
let db
/** @type {import('./save/workflow.js').Model|undefined} */
let model
/** @type {ReturnType<typeof editor>|ReturnType<typeof storyScreen>|ReturnType<typeof layoutScreen>|undefined} */
let screen
/** @type {import('./save/workflow.js').Drafts} */
let local=new Map()
let revision=0

/** @param {string} name */
function edit(name){
  if(!model) return
  const path=isStory(name)||isScene(name)?name:model.paths.get(name)
  const table=model.tables.get(name)
  if(!table && !isStory(path) && !isScene(path)) return
  const text=table?write(table):(isScene(path)?model.scenes:model.stories).get(path)??''
  const draft={base:model.head.files.get(path)??'',sha:model.head.sha,text}
  if(!table) total(model)
  local.set(path,draft)
  const version=++revision
  state.textContent='저장 중'
  persist(db,new Map([[path,draft]])).then(()=>{
    if(version===revision) state.textContent='기기에 저장됨'
  }).catch(()=>{state.textContent='기기 저장 실패. 창을 닫지 마세요.'})
}
/** @param {import('./save/workflow.js').Model} value */
function total(value){
  let count=0
  for(const [path,text] of value.scenes)
    count+=sceneChanges(value.head.files.get(path)??'',text).length
  for(const [path,text] of value.stories)
    count+=storyChanges(path,value.head.files.get(path)??'',text).length
  for(const [key,table] of value.tables) count+=changes(value.bases.get(key),table).length
  get('#total').textContent='수정 '+count+'건'
}
/** @param {number} index */
function navigate(index){
  if(!model) return
  if(index===2 && (!model.head.project || !model.scenes.size)){
    notice('프로젝트 크기와 장면 파일을 확인하세요.')
    return
  }
  if(screen){
    last[active]=screen.current()
    if('close' in screen) screen.close()
  }
  active=index
  main.hidden=index!==0
  story.hidden=index!==1
  layout.hidden=index!==2
  state=get(index===2?'#layout-state':index?'#story-state':'#state')
  document.title='게임 관리 · '+screens[index].title
  document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('active',i===index))
  screen=index===0?editor(model,edit,last[index],total):screens[index].open(model,edit,last[index])
  total(model)
}
/** @param {NonNullable<typeof model>} next */
function display(next){
  for(const [path] of local){
    const base=next.head.files.get(path)??(isStory(path)?'':undefined)
    if(base!==undefined) local.set(path,{base,sha:next.head.sha,text:next.files.get(path)??base})
  }
  model=next
  navigate(active)
  state.textContent=config.branch+' · '+next.head.sha.slice(0,7)
}
/** @param {()=>Promise<void>} action */
async function busy(action){
  main.inert=story.inert=layout.inert=header.inert=login.inert=true
  notice('GitHub와 연결 중')
  try{
    await action()
    notice('')
  }catch(error){
    notice(error instanceof Error && !(error instanceof DOMException)?error.message:'기기 저장 설정을 확인하세요.')
  }finally{
    main.inert=story.inert=layout.inert=header.inert=login.inert=false
  }
}
async function refresh(){
  const connected=!!readKey()
  login.hidden=connected
  header.hidden=!connected
  if(!connected) return
  if(!db){
    const opened=await openStore()
    local=await drafts(opened)
    db=opened
  }
  const head=await load()
  notice('')
  for(const [path] of local){
    if(isStory(path)||isScene(path)) continue
    const draft=local.get(path)
    if(!draft) continue
    const current=head.files.get(path)
    if(current!==undefined){
      if(current!==draft.base && draft.text!==draft.base){
        const columns=parse(current).columns
        const original=parse(draft.base)
        const keep=original.columns.map(c=>columns.includes(c))
        if(keep.includes(false)){
          await recover(path,draft.text,'GitHub에서 일부 열이 삭제된 표')
          // 삭제된 열은 복구용 사본에 남기고 현행 열만 합친다.
          const mine=parse(draft.text)
          for(const table of [original,mine]){
            table.columns=table.columns.filter((_,i)=>keep[i])
            table.rows=table.rows.map(row=>row.filter((_,i)=>keep[i]))
          }
          local.set(path,{...draft,base:write(original),text:write(mine)})
        }
      }
      continue
    }
    if(draft.text!==draft.base) await recover(path,draft.text)
    // 현재 작업에서만 분리한다. IndexedDB 원본은 다음 접속 때도 복구할 수 있다.
    local.delete(path)
  }
  const next=await combine(head,local,choose)
  await removedNotice(next.notices)
  display(next)
}
async function save(){
  if(!model) return refresh()
  const result=await publish(local,async(path,conflicts)=>{
    notice('')
    return choose(path,conflicts)
  },async next=>{
    notice('')
    const ok=await review(next,(name,i,j)=>{
      if(model?.head.sha!==next.head.sha) display(next)
      main.inert=story.inert=layout.inert=false
      const index=isStory(name)?1:0
      if(index!==active) navigate(index)
      screen?.go(name,i,j)
    })
    if(ok) notice('게임에 반영 중')
    return ok
  },async()=>{
    await persist(db,new Map([...local.keys()].map(path=>[path,null])))
    local.clear()
  })
  if(result){
    const files=new Map([...result.head.files,...result.files])
    display(await combine({...result.head,files},local,choose))
    state.textContent='게임에 반영됨'
    if(result.files.size) await refresh()
  }
}
get('#repo').textContent=config.repo
get('#newkey').setAttribute('href','https://github.com/settings/personal-access-tokens/new'
  +`?name=${config.repo}-site&target_name=${config.owner}&expires_in=90&contents=write`)
get('#enter').onclick=()=>busy(async()=>{
  const key=input.value.trim()
  input.value=''
  remember(key)
  await refresh()
})
input.onkeydown=e=>{if(e.key==='Enter') get('#enter').click()}
get('#forget').onclick=()=>{
  forget()
  location.reload()
}
get('#refresh').onclick=()=>busy(refresh)
get('#save').onclick=()=>busy(save)
for(const item of screens){
  const button=el('button',item.title)
  button.onclick=()=>{if(screens[active]!==item) navigate(screens.indexOf(item))}
  get('nav').append(button)
}
// 다른 페이지가 이 화면을 안에 넣어 대신 누르게 하지 못하게 한다.
if(window.top===window.self) busy(refresh)
else document.body.replaceChildren()
