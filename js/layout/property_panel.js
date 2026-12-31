// @ts-check
import {el} from '../dom.js'
import {font,ink,numberText,decimal} from './tscn.js'
import {vector,resize,override} from './rect_math.js'
import {usage} from './scene_tree.js'
/** @typedef {import('./scene_tree.js').Item} Item */
/** @param {HTMLElement} panel @param {Item[]} nodes @param {string} path
 * @param {Map<string,string>} scenes @param {(path:string)=>void} open
 * @param {(patches:import('./tscn.js').Patch[])=>void} commit @param {()=>void} reset */
export function properties(panel,nodes,path,scenes,open,commit,reset){
  panel.replaceChildren(el('h3','속성'))
  if(path.startsWith('ui/parts/')) panel.append(el('small','사용 화면 '+usage(scenes,path)+'개'))
  const item=nodes[0]
  if(!item){panel.append(el('p','노드를 선택하세요.'));return}
  const {rect:r,props:p,locked,instance,key,defaults}=item
  panel.append(el('strong',nodes.length===1?item.name:nodes.length+'개 선택'))
  if(nodes.length>1){panel.append(el('p','끌거나 방향키로 옮기세요. 잠긴 노드는 그대로 둡니다.'));return}
  if(instance && scenes.has(instance)){
    const button=el('button','부품 열기')
    button.onclick=()=>open(instance)
    panel.append(button,el('small','사용 화면 '+usage(scenes,instance)+'개'))
  }
  if(locked) panel.append(el('small',locked))
  const grid=el('div')
  grid.className='values'
  panel.append(grid)
  /** @param {string} column @param {string} value */
  function set(column,value){commit([override(key,column,value,defaults)])}
  /** @param {string} name @param {number} value @param {(v:number)=>void} change
   * @param {boolean} [position] @param {number} [min] @param {number} [max] */
  function number(name,value,change,position=false,min=-1e7,max=1e7){
    const label=el('label',name),input=el('input')
    input.type='number'
    input.step='any'
    input.value=decimal(value)
    input.disabled=position && !!locked
    input.onchange=()=>{
      const v=input.valueAsNumber
      if(!Number.isFinite(v)||v<min||v>max) input.value=decimal(value)
      else change(v)
    }
    label.append(input)
    grid.append(label)
  }
  number('X',r.x,v=>commit(resize(item,{x:v})),true)
  number('Y',r.y,v=>commit(resize(item,{y:v})),true)
  number('너비',r.width,v=>commit(resize(item,{width:v})),true,1)
  number('높이',r.height,v=>commit(resize(item,{height:v})),true,1)
  for(const [i,label] of ['배율 X','배율 Y'].entries()){
    number(label,r.scale[i],v=>{
      const scale=r.scale.slice()
      scale[i]=v
      if(v) set('scale','Vector2('+scale.map(decimal).join(', ')+')')
    },true)
  }
  number('회전 (°)',r.rotation*180/Math.PI,v=>set('rotation',numberText('rotation',v*Math.PI/180)),true)
  number('앞뒤 순서',Number(p.get('z_index')??0),v=>set('z_index',numberText('z_index',v)),false,-4096,4096)
  const visible=el('input'),label=el('label','보이기')
  visible.type='checkbox'
  visible.checked=p.get('visible')!=='false'
  visible.onchange=()=>set('visible',String(visible.checked))
  label.append(visible)
  grid.append(label)
  const text=/Label|Button|LineEdit|TextEdit/.test(item.type)
  if(text) number('글자 크기',r.size,v=>set(font,v?numberText(font,v):''),false,0)
  if(text||item.type==='ColorRect'){
    const column=text?ink:'color'
    const channels=vector(p.get(column),[1,1,1,1])
    const picker=el('input'),wrap=el('label',text?'글자색':'색')
    picker.type='color'
    picker.value='#'+channels.slice(0,3).map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join('')
    const save=()=>set(column,'Color('+channels.map(decimal).join(', ')+')')
    picker.onchange=()=>{
      for(let i=0;i<3;i++) channels[i]=parseInt(picker.value.slice(i*2+1,i*2+3),16)/255
      save()
    }
    wrap.append(picker)
    grid.append(wrap)
    number('불투명도',channels[3]??1,v=>{channels[3]=v;save()},false,0,1)
  }
  const button=el('button','이 노드 처음대로')
  button.onclick=reset
  panel.append(button)
}
