// @ts-check
export const font='theme_override_font_sizes/font_size', ink='theme_override_colors/font_color'
export const edges=['left','top','right','bottom']
const anchors=edges.map(e=>'anchor_'+e),offsets=edges.map(e=>'offset_'+e)
export const fields=['visible','z_index',...anchors,...offsets,'rotation','scale',ink,font,'color']
const order=['visible','modulate','self_modulate','show_behind_parent','top_level','clip_children','light_mask',
  'visibility_layer','z_index','z_as_relative','y_sort_enabled','use_parent_material','material','texture_filter','texture_repeat',
  'clip_contents','custom_minimum_size','layout_direction','layout_mode','anchors_preset',...anchors,...offsets,
  'grow_horizontal','grow_vertical','rotation','scale','pivot_offset','pivot_offset_ratio','size_flags_horizontal',
  'size_flags_vertical','auto_translate_mode','localize_numeral_system','tooltip_text','focus_neighbor','focus_mode',
  'mouse_filter','mouse_default_cursor_shape','theme','theme_type_variation','theme_override_colors',
  'theme_override_constants','theme_override_fonts','theme_override_font_sizes','theme_override_styles','color']
/** @param {string} key */
function rank(key){
  const n=order.indexOf(key.split('/')[0].replace(/^focus_neighbor_.+/,'focus_neighbor'))
  return n<0?order.length:n
}
/** @param {string} key */
export function fallback(key){
  if(key==='visible') return 'true'
  if(key==='scale') return 'Vector2(1, 1)'
  if(key==='color') return 'Color(1, 1, 1, 1)'
  if(key==='z_index') return '0'
  if(key.startsWith('theme_')) return ''
  return '0.0'
}
/** @param {number} n */
export function decimal(n){
  if(!Number.isFinite(n)) throw Error('숫자를 확인하세요.')
  return String(+n.toFixed(7))
}
/** @param {string} key @param {number} n */
export function numberText(key,n){
  if(key===font||key==='z_index') return String(Math.round(n))
  const value=decimal(n)
  return /[.e]/.test(value)?value:value+'.0'
}
/** @param {string} text */
function records(text){
  const rows=[]
  let quote=false,depth=0,start=0,comment=false
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(c==='\n') comment=false
    if(comment) continue
    if(quote && c==='\\'){i++;continue}
    if(c==='"') quote=!quote
    if(quote) continue
    if(c===';'||c==='#'){comment=true;continue}
    if('([{'.includes(c)) depth++
    if(')]}'.includes(c)) depth--
    if(c==='\n' && depth===0){rows.push(text.slice(start,i+1));start=i+1}
  }
  if(start<text.length) rows.push(text.slice(start))
  return rows
}
/** @param {string} row @param {string} name */
function attr(row,name){
  return row.match(new RegExp(' '+name+'="([^"]*)"'))?.[1]??''
}
/** @typedef {{key:string,name:string,parent:string,type:string,instance:string,start:number,
 * props:Map<string,string>,indices:Map<string,number>}} SceneNode */
/** @param {string} text */
export function parseScene(text){
  const rows=records(text),eol=text.match(/\r?\n/)?.[0]??'\n'
  /** @type {Map<string,SceneNode>} */ const nodes=new Map()
  /** @type {Map<string,string>} */ const resources=new Map()
  /** @type {SceneNode|undefined} */ let node
  rows.forEach((row,i)=>{
    const line=row.trim()
    if(line.startsWith('[')){
      node=undefined
      if(line.startsWith('[ext_resource ')) resources.set(attr(line,'id'),attr(line,'path').replace(/^res:\/\//,''))
      if(!line.startsWith('[node ')) return
      const name=attr(line,'name'),parent=attr(line,'parent')
      const key=!parent?'.':parent==='.'?name:parent+'/'+name
      const id=line.match(/ instance=ExtResource\("([^"]+)"\)/)?.[1]
      node={name,parent,key,type:attr(line,'type'),instance:id?resources.get(id)||'?':'',
        start:i,props:new Map(),indices:new Map()}
      nodes.set(key,node)
    }else if(node){
      const match=line.match(/^([\w./:-]+)\s*=\s*([\s\S]*)$/)
      if(!match) return
      const [,key,value]=match
      node.indices.set(key,i)
      node.props.set(key,fields.includes(key)?value.replace(/\s*[;#].*$/,''):value)
    }
  })
  return {rows,eol,nodes,resources}
}
/** @typedef {ReturnType<typeof parseScene>} Scene */
/** @typedef {{key:string,column:string,value:string}} Patch */
/** @param {Scene} doc @param {Patch[]} [patches] */
export function writeScene(doc,patches=[]){
  const rows=doc.rows.slice()
  /** @type {Map<number,Patch[]>} */ const insert=new Map()
  for(const patch of patches){
    const {key,column,value}=patch
    const node=doc.nodes.get(key)
    if(!node || !fields.includes(column)) throw Error('고칠 수 없는 속성입니다.')
    const index=node.indices.get(column)
    if(index!==undefined){
      const old=node.props.get(column)??''
      const row=rows[index],begin=row.indexOf(old,row.indexOf('=')+1)
      rows[index]=value?row.slice(0,begin)+value+row.slice(begin+old.length):''
    }else if(value){
      let at=node.start+1
      for(const [other,pos] of node.indices){
        if(rank(other)>rank(column)){at=pos;break}
        at=pos+1
      }
      const group=insert.get(at)??[]
      group.push(patch)
      insert.set(at,group)
    }
  }
  for(const [at,group] of [...insert].sort(([a],[b])=>b-a)){
    const end=at===rows.length && !rows[at-1].endsWith('\n')
    const lines=group.sort((a,b)=>rank(a.column)-rank(b.column)).map(p=>p.column+' = '+p.value)
    rows.splice(at,0,(end?doc.eol:'')+lines.join(doc.eol)+(end?'':doc.eol))
  }
  return rows.join('')
}
