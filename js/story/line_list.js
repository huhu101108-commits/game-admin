// @ts-check
import {el} from '../dom.js'
import {title} from '../tables/table_info.js'
import {change} from './yarn.js'
import {picker,select} from './cue_picker.js'
import {summary,command} from './cues.js'
/** @typedef {import('./yarn.js').Line} Line */
/** @param {HTMLElement} list @param {Line[]} lines @param {Line[]|undefined} originals
 * @param {import('./cue_picker.js').Options} options
 * @param {{select:(i:number)=>void,enter:(i:number)=>void,update:(i:number,fn:()=>void,redraw:boolean)=>void}} actions */
export function renderLines(list,lines,originals,options,actions){
  list.replaceChildren()
  const source=originals?.filter(l=>l.kind!=='note')
  let position=0
  for(const [i,line] of lines.entries()){
    if(line.kind==='note') continue
    const row=el('div'), content=el('div')
    row.dataset.index=String(i)
    row.className='story-row'
    if(line.indent) row.classList.add(line.indent>4?'nested':'reply')
    const number=el('button',String(i+1))
    number.title='줄 선택'
    row.append(number,content)
    const original=source?.[position]
    position++
    if(source){
      content.className='parallel'
      const korean=original?.kind==='command'?summary(original.text):original?.text||'—'
      content.append(el('small',(original?.speaker?original.speaker+' · ':'')+korean))
    }
    const inputs=el('div')
    inputs.className='line-inputs'
    content.append(inputs)
    row.onfocusin=()=>actions.select(i)
    row.onclick=()=>actions.select(i)
    if(line.kind==='command'){
      const button=el('button',summary(line.text))
      if(command(line.text)[0]!=='stop') button.onclick=()=>picker(line.text,options,text=>
        actions.update(i,()=>change(line,text),true))
      inputs.append(button)
    }else{
      if(line.kind==='speech'){
        const who=select(['',...options.data.people],line.speaker,v=>v?title(options.tables,v):'설명글')
        who.setAttribute('aria-label','말하는 사람')
        who.onchange=()=>actions.update(i,()=>change(line,line.text,who.value),false)
        inputs.append(who)
      }else inputs.append(el('b','고르는 말'))
      const field=el('textarea')
      field.rows=1
      field.placeholder=line.kind==='option'?'고르는 말':'글 입력'
      field.value=line.text
      field.oninput=()=>actions.update(i,()=>change(line,field.value),false)
      field.onkeydown=e=>{
        if(e.key==='Enter' && !e.isComposing){
          e.preventDefault()
          actions.enter(i)
        }
      }
      inputs.append(field)
    }
    list.append(row)
  }
  if(!position) list.append(el('p','대사나 고르는 말을 추가하세요.'))
}
