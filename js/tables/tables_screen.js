// @ts-check
import {el,get} from '../dom.js'
import {info,label as columnLabel,options,known,title as optionTitle} from './table_info.js'
import {parse} from './csv.js'
import {check} from './table_checker.js'
import {changes} from '../save/workflow.js'

/** @typedef {import('../save/workflow.js').Model} Model */
/** @param {Model} model @param {(name:string)=>void} store @param {string} [start] @param {(value:Model)=>void} [onCount] */
export function editor(model,store,start='characters',onCount=undefined){
  const {tables,paths,bases}=model
  const grid=get('#grid'), list=get('#list')
  const search=/** @type {HTMLInputElement} */(get('aside input'))
  const counts=new Map(), buttons=new Map()
  /** @type {Map<string,string[][][]>} */
  const history=new Map()
  let name='', selected=0
  /** @type {import('./csv.js').Table} */
  let table
  /** @type {HTMLTableElement} */
  let sheet
  /** 지금 이어서 적고 있는 칸.
   * @type {HTMLElement|null} */
  let typing=null
  const stack=()=>history.get(name)??[]
  /** @param {number} i @param {number} j */
  function focus(i,j){
    const cell=sheet.rows[i+1]?.cells[j]
    if(i<0 || !cell) return
    const input=/** @type {HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement} */(cell.firstElementChild)
    input.focus({preventScroll:true})
    if('select' in input) input.select()
    cell.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  /** @param {number} i */
  function select(i){
    sheet.rows[selected+1]?.classList.remove('selected')
    selected=i
    sheet.rows[i+1]?.classList.add('selected')
    get('#position').textContent=paths.get(name)+'   ·   '+(table.rows.length?i+1:0)+' / '+table.rows.length+'줄'
  }
  function mark(){
    const edits=changes(bases.get(name),table)
    counts.set(name,edits.length)
    for(const [key,button] of buttons){
      button.lastChild.textContent=counts.get(key)||''
      button.classList.toggle('active',name===key)
    }
    if(onCount) onCount(model)
    else get('#total').textContent='수정 '+[...counts.values()].reduce((a,b)=>a+b,0)+'건'
    for(const cell of sheet.querySelectorAll('td.changed,td.invalid')){
      cell.className=''
      cell.lastElementChild?.replaceChildren()
    }
    for(const {i,j,old} of edits){
      if(i<0) continue
      const cell=sheet.rows[i+1].cells[j]
      cell.classList.add('changed')
      cell.lastElementChild?.append(el('small','이전  '+(old||'빈칸')))
    }
    for(const error of check(tables)){
      if(error.name!==name) continue
      const cell=sheet.rows[error.i+1].cells[error.j]
      cell.classList.add('invalid')
      cell.lastElementChild?.append(el('small',error.reason))
    }
    for(const id of ['copy','remove','undo']){
      const button=/** @type {HTMLButtonElement} */(get('#'+id))
      button.disabled=id==='undo'?!stack().length:!table.rows.length
    }
  }
  function snapshot(){
    typing=null
    const undo=stack()
    undo.push(table.rows.map(row=>row.slice()))
    if(undo.length>100) undo.shift()
    history.set(name,undo)
  }
  /** @param {number} i @param {number} j */
  function field(i,j){
    const column=table.columns[j], row=table.rows[i]
    const values=options(tables,name,column)
    const value=row[j]??''
    const input=values?el('select'):el('textarea')
    if(input instanceof HTMLSelectElement){
      for(const option of new Set(['',...values||[],value])) input.add(new Option(optionTitle(tables,option),option))
    }else input.rows=1
    input.value=value
    input.setAttribute('aria-label',(i+2)+'줄 '+column)
    input.spellcheck=false
    input.onfocus=()=>{
      if(typing!==input) typing=null
      select(i)
    }
    input.oninput=()=>{
      // 한 칸에 이어 적은 글은 되돌리기 한 번으로 돌아간다.
      if(typing!==input) snapshot()
      typing=input
      while(row.length<=j) row.push('')
      row[j]=input.value
      mark()
      store(name)
    }
    input.onkeydown=event=>{
      if(event.isComposing || event.altKey || event.shiftKey || event.ctrlKey) return
      const moves=new Map([['ArrowLeft',[0,-1]],['ArrowRight',[0,1]],['ArrowUp',[-1,0]],
        ['ArrowDown',[1,0]],['Enter',[1,0]]])
      const move=moves.get(event.key)
      if(move){
        event.preventDefault()
        focus(i+move[0],j+move[1])
      }
    }
    input.onpaste=event=>{
      const text=event.clipboardData?.getData('text/plain')
      if(!text || !/[\t\n\r]/.test(text) && !values) return
      event.preventDefault()
      const parsed=parse(text,'\t')
      snapshot()
      ;[parsed.columns,...parsed.rows].forEach((cells,k)=>{
        const dest=table.rows[i+k]??=table.columns.map(()=>'')
        cells.slice(0,table.columns.length-j).forEach((v,l)=>dest[j+l]=v)
      })
      redraw(i,j)
    }
    return input
  }
  function render(){
    sheet=el('table')
    const header=sheet.createTHead().insertRow()
    for(const col of table.columns){
      const title=columnLabel(name,col)
      const th=el('th',title)
      if(title!==col) th.append(el('small',col))
      if(['ko','en','note'].includes(col)) th.className='wide'
      header.append(th)
    }
    const body=sheet.createTBody()
    table.rows.forEach((_,i)=>{
      const tr=body.insertRow()
      table.columns.forEach((_,j)=>tr.insertCell().append(field(i,j),el('div')))
    })
    grid.replaceChildren(sheet)
    mark()
    select(0)
  }
  /** @param {number} i @param {number} [j] */
  function redraw(i,j=0){
    render()
    focus(Math.min(i,table.rows.length-1),j)
    store(name)
  }
  /** @param {string} key @param {number} [i] @param {number} [j] */
  function go(key,i,j=0){
    const next=tables.get(key)
    if(!next) return
    table=next
    name=key
    get('#title').textContent=buttons.get(name).firstChild.textContent
    render()
    grid.scrollTo(0,0)
    if(i!==undefined) focus(i,j)
  }
  list.replaceChildren()
  /** @type {Record<string,string>} */
  const others=Object.fromEntries([...tables.keys()].filter(k=>!known(k)).map(k=>[k,k+'.csv']))
  for(const [group,entries] of Object.entries({...info.groups,'그 밖의 표':others})){
    const block=el('section')
    block.append(el('h3',group))
    for(const key of Object.keys(entries)){
      const t=tables.get(key)
      if(!t) continue
      const button=el('button')
      button.append(el('span',entries[key]),el('b'))
      button.onclick=()=>go(key)
      block.append(button)
      buttons.set(key,button)
      counts.set(key,changes(bases.get(key),t).length)
    }
    if(block.children.length>1) list.append(block)
  }
  search.oninput=()=>{
    for(const [key,button] of buttons)
      button.hidden=!(key+'.csv '+button.firstChild.textContent).toLowerCase().includes(search.value.toLowerCase())
  }
  search.value=''
  get('#add').onclick=()=>{
    snapshot()
    table.rows.push(table.columns.map(()=>''))
    redraw(table.rows.length-1)
  }
  get('#copy').onclick=()=>{
    snapshot()
    table.rows.splice(selected+1,0,table.rows[selected].slice())
    redraw(selected+1)
  }
  get('#remove').onclick=()=>{
    snapshot()
    table.rows.splice(selected,1)
    redraw(selected)
  }
  function undo(){
    typing=null
    const rows=stack().pop()
    if(!rows) return
    table.rows=rows
    redraw(selected)
  }
  get('#undo').onclick=undo
  get('#editor').onkeydown=event=>{
    if(event.ctrlKey && event.key.toLowerCase()==='z'){
      event.preventDefault()
      undo()
    }
  }
  go(tables.has(start)?start:[...tables.keys()][0])
  return {go,current:()=>name}
}
