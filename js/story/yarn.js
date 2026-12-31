// @ts-check
/** @param {string} raw */
export function clean(raw){
  let text=raw.trim()
  if(text.startsWith('//')) return ''
  text=text.split(' //')[0].trim()
  while(text.lastIndexOf(' #')>=0){
    const i=text.lastIndexOf(' #')
    if(text.slice(i+2).includes(' ')) break
    text=text.slice(0,i).trim()
  }
  return text
}
// 빈 설명글은 초안에서만 표시하고 반영 검사가 막는다.
const pending='// @site:draft '
/** @param {string} raw */
export function entry(raw){
  const prefix=raw.match(/^[ \t]*/)?.[0]??''
  const indent=prefix.replaceAll('\t','    ').length
  const content=clean(raw)
  const tail=raw.slice(prefix.length+content.length)
  let kind='speech',speaker='',text=content
  if(raw.trimStart().startsWith(pending)){
    try{
      const values=JSON.parse(raw.trimStart().slice(pending.length))
      if(Array.isArray(values) && values.length===4 && values.every(v=>typeof v==='string') &&
        ['speech','option'].includes(values[0])){
        const [kind,speaker,text,tail]=values
        return {raw,prefix,indent,kind,speaker,text,tail,pending:true,eol:''}
      }
    }catch{ /* 일반 주석으로 보존한다. */ }
  }
  if(!content) kind='note'
  else if(content.startsWith('->')){
    kind='option'
    text=content.slice(2).trim()
  }else if(content.startsWith('<<')) kind='command'
  else{
    const i=text.indexOf(':')
    if(i>0 && text[i-1]!=='\\' && !text.slice(0,i).includes(' ')){
      speaker=text.slice(0,i)
      text=text.slice(i+1).trim()
    }
    text=text.replaceAll('\\:',':')
  }
  return {raw,prefix,indent,kind,speaker,text,tail,pending:false,eol:''}
}
/** @typedef {ReturnType<typeof entry>} Line */
/** @param {Line} line @param {string} text @param {string} [speaker] */
export function change(line,text,speaker=line.speaker){
  text=text.replace(/[\r\n]+/g,' ').trim()
  const body=line.kind==='option'?'-> '+text:line.kind==='command'?text:
    speaker?speaker+': '+text:text.replaceAll(':','\\:')
  line.text=text
  line.speaker=speaker
  line.raw=line.prefix+body+line.tail
  const parsed=entry(line.raw)
  line.pending=line.kind!=='command' && (!text || parsed.kind!==line.kind ||
    parsed.text!==text || parsed.speaker!==speaker || clean(line.raw)==='===')
  if(line.pending) line.raw=line.prefix+pending+JSON.stringify([line.kind,speaker,text,line.tail])
}
/** @param {string} kind @param {number} indent @param {string} [text] @param {string} [speaker] */
export function make(kind,indent,text='',speaker=''){
  const line=entry(' '.repeat(indent))
  line.kind=kind
  change(line,text,speaker)
  return line
}
/** @typedef {{header:string,end:string,lines:Line[],number:number}} YarnNode */
/** @param {string} source */
export function read(source){
  const bom=source.startsWith('\uFEFF')?'\uFEFF':''
  const eol=source.match(/\r?\n/)?.[0]??'\n'
  /** @type {Map<string,YarnNode>} */
  const nodes=new Map()
  let title='',header='',number=0
  /** @type {YarnNode|undefined} */
  let node
  for(const raw of source.slice(bom.length).match(/[^\n]*\n|[^\n]+$/g)??[]){
    number++
    const value=clean(raw)
    if(node){
      if(value==='==='){node.end=raw;node=undefined;title=''}
      else{
        const line=entry(raw.replace(/\r?\n$/,''))
        line.eol=raw.slice(line.raw.length)
        node.lines.push(line)
      }
    }else{
      header+=raw
      if(value.startsWith('title:')) title=value.slice(6).trim()
      if(value==='---'){
        if(!title || nodes.has(title)) throw Error(number+'줄 · 노드 이름이 없거나 겹칩니다.')
        node={header,end:'',lines:[],number}
        nodes.set(title,node)
        header=''
      }
    }
  }
  return {bom,eol,nodes,tail:header}
}
/** @typedef {ReturnType<typeof read>} Yarn */
/** @param {Yarn} doc @param {string} name */
export function ensure(doc,name){
  const e=doc.eol
  const node=doc.nodes.get(name)??{header:'title: '+name+e+'---'+e,end:'==='+e,lines:[],number:0}
  doc.nodes.set(name,node)
  return node
}
/** @param {YarnNode} node @param {string} eol */
export function section(node,eol){
  return node.header+node.lines.map(l=>l.raw+(l.eol||eol)).join('')+node.end
}
/** @param {Yarn} doc */
export function write(doc){
  let body=''
  for(const node of doc.nodes.values()){
    if(body && !body.endsWith('\n')) body+=doc.eol
    body+=section(node,doc.eol)
  }
  return doc.bom+body+doc.tail
}
/** @param {Line[]} lines @param {number} i */
export function boundary(lines,i){
  let end=i+1
  if(lines[i]?.kind==='option'){
    while(end<lines.length && (lines[end].kind==='note'||lines[end].indent>lines[i].indent)) end++
  }
  return end
}
/** @param {Line[]} lines @param {number} i @param {number} direction */
export function move(lines,i,direction){
  const end=boundary(lines,i)
  let other=direction<0?i-1:end
  if(direction<0) while(other>=0 && lines[other].indent>lines[i].indent) other--
  if(lines[other]?.indent!==lines[i].indent) return i
  const target=direction<0?other:i+boundary(lines,other)-other
  lines.splice(target,0,...lines.splice(i,end-i))
  return target
}
