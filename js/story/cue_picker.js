// @ts-check
import {el} from '../dom.js'
import {command,titles,words} from './cues.js'
import {title} from '../tables/table_info.js'
/** @typedef {{data:import('./cues.js').Catalog,tables:import('../tables/table_info.js').Tables,names:string[]}} Options */
/** @param {string[]} values @param {string} selected @param {(v:string)=>string} [label] */
export function select(values,selected,label=v=>v){
  const field=el('select')
  for(const v of new Set([...values,selected])) field.add(new Option(label(v),v))
  field.value=selected
  return field
}
/** @param {string} text @param {Options} options @param {(text:string)=>void} done */
export function picker(text,{data,tables,names},done){
  const dialog=el('dialog'), fields=el('div'), actions=el('div'),error=el('small')
  const [initial,a,b]=command(text)
  const available=initial==='jump'?['jump']:Object.keys(titles).filter(k=>!['jump','stop'].includes(k))
  const kind=select(available,initial,k=>titles[k]||k)
  const cancel=el('button','취소'),save=el('button','적용')
  save.className='primary'
  actions.className='line actions'
  actions.append(cancel,save)
  dialog.className='picker'
  dialog.append(el('h2',initial==='jump'?'갈 노드':'연출 넣기'),kind,fields,error,actions)
  document.body.append(dialog)
  dialog.onclose=()=>dialog.remove()
  cancel.onclick=()=>dialog.close()
  function render(){
    fields.replaceChildren()
    const op=kind.value
    /** @type {(HTMLSelectElement|HTMLInputElement)[]} */
    const args=[]
    /** @param {HTMLInputElement|HTMLSelectElement} input @param {string} label */
    function add(input,label){
      const wrap=el('label',label)
      wrap.append(input)
      fields.append(wrap)
      args.push(input)
      return input
    }
    /** @param {string[]} list @param {string} name @param {(v:string)=>string} [format] */
    function choice(list,name,format=v=>Object.hasOwn(words,v)?words[v]:v){
      const value=op===initial && [a,b][args.length]
      return add(select(list,value||list[0]||'',format),name)
    }
    if(op==='jump'){
      const target=choice([...names,''],'노드',v=>v||'새 노드 만들기')
      const name=add(el('input'),'새 노드 이름')
      const toggle=()=>{if(name.parentElement) name.parentElement.hidden=!!target.value}
      target.onchange=toggle
      toggle()
    }
    if(['show','hide','face'].includes(op)){
      const person=choice(data.people,'인물',v=>title(tables,v))
      if(op==='show') choice(['left','center','right'],'자리')
      if(op==='face'){
        function faces(){
          const prefix=person.value+'_'
          const values=data.faces.filter(v=>v.startsWith(prefix)).map(v=>v.slice(prefix.length)).filter(v=>/^\d+$/.test(v))
          choice(['',...values],'표정',v=>v||'처음 그림')
        }
        faces()
        person.onchange=()=>{args.pop()?.parentElement?.remove();faces()}
      }
    }
    if(op==='background') choice(data.background,'배경')
    if(op==='sound') choice(data.sound,'효과음')
    if(op==='music') choice([...data.music,'stop'],'음악')
    if(op==='fade') choice(['out','in'],'방향')
    if(op==='wait'||op==='fade'){
      const time=add(el('input'),'시간 (초)')
      time.type='number'
      time.min='0'
      time.step='any'
      time.value=op===initial?(op==='wait'?a:b)??'':''
    }
    save.onclick=()=>{
      const values=args.map(arg=>arg.value.trim())
      if(op==='jump'){
        const target=values[0]||values[1]
        if(!target || /[\s<>#/:]/.test(target)){error.textContent='공백이나 기호 없이 노드 이름을 넣으세요.';return}
        values.splice(0,2,target)
      }
      if(!values[0] || op==='fade' && !values[1]){error.textContent='값을 입력하세요.';return}
      done('<<'+[op,...values].filter(Boolean).join(' ')+'>>')
      dialog.close()
    }
    error.textContent=''
  }
  kind.onchange=render
  render()
  dialog.showModal()
}
