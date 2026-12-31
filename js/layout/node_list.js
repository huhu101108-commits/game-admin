// @ts-check
import {el} from '../dom.js'
import {info} from '../tables/table_info.js'
/** @param {HTMLElement} panel @param {Map<string,string>} scenes @param {(path:string)=>void} open
 * @param {(key:string,multi:boolean)=>void} pick */
export function nodeList(panel,scenes,open,pick){
  const select=el('select'),filter=el('input'),list=el('div')
  select.setAttribute('aria-label','장면')
  for(const folder of ['screens','parts']){
    const group=el('optgroup')
    group.label=folder==='screens'?'화면':'부품'
    for(const file of [...scenes.keys()].sort()){
      if(!file.startsWith('ui/'+folder+'/')) continue
      const name=file.split('/').pop()?.replace(/(_screen)?\.tscn$/,'')??file
      group.append(new Option(folder==='screens'&&Object.hasOwn(info.scenes,name)?info.scenes[name]:name,file))
    }
    select.append(group)
  }
  select.onchange=()=>open(select.value)
  filter.type='search'
  filter.placeholder='노드 찾기'
  filter.oninput=()=>{
    for(const button of list.querySelectorAll('button'))
      button.hidden=!button.value.toLowerCase().includes(filter.value.toLowerCase())
  }
  list.className='node-list'
  panel.replaceChildren(select,filter,list)
  return {
    /** @param {string} path @param {Map<string,import('./scene_tree.js').Item>} items */
    render(path,items){
      select.value=path
      filter.value=''
      list.replaceChildren()
      for(const item of items.values()){
        if(item.owner!==item.key) continue
        const button=el('button',item.name)
        button.value=item.key
        button.title=item.key
        button.className='level'+Math.min(3,item.key==='.'?0:item.key.split('/').length)
        if(item.instance) button.append(el('small','부품'))
        button.onclick=e=>pick(item.key,e.shiftKey)
        list.append(button)
      }
    },
    /** @param {Set<string>} selected @param {Map<string,import('./scene_tree.js').Item>} items */
    mark(selected,items){
      for(const button of list.querySelectorAll('button')){
        button.classList.toggle('active',selected.has(button.value))
        button.classList.toggle('invisible',!items.get(button.value)?.visible)
      }
    }}
}
