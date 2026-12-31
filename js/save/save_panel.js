// @ts-check
import {el,get} from '../dom.js'
import {label as columnLabel} from '../tables/table_info.js'
/** @typedef {import('./workflow.js').Model} Model */
const dialog=/** @type {HTMLDialogElement} */(get('dialog'))
const accept=/** @type {HTMLButtonElement} */(get('#accept'))
const details=get('#details')
/** @param {string} title @param {string} action @param {HTMLElement[]} nodes @returns {Promise<boolean>} */
function show(title,action,nodes){
  get('h2').textContent=title
  details.replaceChildren(...nodes)
  accept.textContent=action
  accept.hidden=!action
  get('#cancel').textContent=action?'취소':'닫기'
  return new Promise(resolve=>{
    dialog.onclose=()=>resolve(dialog.returnValue==='yes')
    get('#cancel').onclick=()=>dialog.close('no')
    accept.onclick=()=>dialog.close('yes')
    dialog.returnValue=''
    dialog.showModal()
    details.scrollTop=0
  })
}
/** @param {string} path @param {import('../tables/table_merge.js').Conflict[]} conflicts */
export async function choose(path,conflicts){
  /** @type {Set<string>} */
  const theirs=new Set()
  const picked=new Set()
  accept.disabled=true
  const nodes=conflicts.map(({key,column,mine,remote},i)=>{
    const block=el('fieldset')
    block.append(el('legend',key+' · '+column))
    for(const [j,title] of ['내가 고친 것','GitHub 것'].entries()){
      const label=el('label'), radio=el('input')
      radio.type='radio'
      radio.name='pick'+i
      radio.onchange=()=>{
        const id=JSON.stringify([key,column])
        if(j) theirs.add(id)
        else theirs.delete(id)
        picked.add(i)
        accept.disabled=picked.size!==conflicts.length
      }
      label.append(radio,el('b',title),el('span',(j?remote:mine)||'빈칸'))
      block.append(label)
    }
    return block
  })
  if(!await show(path+' · 겹친 칸 선택','선택 적용',nodes)) throw Error('합치기를 취소했습니다.')
  return theirs
}
/** @param {Model} model @param {(name:string,i:number,j:number)=>void} go */
export async function review(model,go){
  accept.disabled=false
  if(model.errors.length){
    const nodes=model.errors.map(({name,i,j,reason})=>{
      const column=model.tables.get(name)?.columns[j]??''
      const button=el('button',name.endsWith('.yarn')?name+' · '+reason:name+'.csv · '+(i+2)+'줄 · '+columnLabel(name,column)+' — '+reason)
      button.onclick=()=>{dialog.close('no');go(name,i,j)}
      return button
    })
    return show('확인할 칸 '+nodes.length+'개','',nodes)
  }
  const nodes=model.diff.map(({path,key,column,old,value})=>{
    const line=el('article')
    line.append(el('small',path+' · '+key+' · '+column))
    // 대사는 줄만 더하거나 뺄 수 있어 빈 쪽을 적지 않는다.
    const isStoryLine=path.endsWith('.yarn')
    const empty=path.endsWith('.tscn')?'기본값':'빈칸'
    if(old||!isStoryLine) line.append(el('del',old||empty))
    if(value||!isStoryLine) line.append(el('ins',value||empty))
    return line
  })
  return show(nodes.length?'변경 '+nodes.length+'건 확인':'이미 최신 상태입니다.',
    nodes.length?'게임에 반영':'확인',[...model.notices.map(n=>el('p',n)),...nodes])
}

/** @param {string} path @param {string} text */
export async function recover(path,text,title='GitHub에서 삭제된 표'){
  const link=el('a',path+' 임시 저장 내려받기')
  link.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}))
  link.download=path.split('/').pop()||'draft.csv'
  try{
    await show(title,'',[
      el('p','삭제된 부분은 반영에서 제외합니다. 필요한 내용은 계속하기 전에 내려받으세요.'),link
    ])
  }finally{
    URL.revokeObjectURL(link.href)
  }
}

/** @param {string[]} messages */
export async function removedNotice(messages){
  if(messages.length) await show('삭제된 노드','',messages.map(n=>el('p',n)))
}
