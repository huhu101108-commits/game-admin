// @ts-check
/** @typedef {{columns:string[],rows:string[][],bom:string,eol:string,end:boolean,raw:Map<string,string[]>}} Table */
/** @param {string} text @param {string} [delimiter] @returns {Table} */
export function parse(text,delimiter=','){
  const bom = text.startsWith('\uFEFF')?'\uFEFF':''
  const raw = new Map()
  const records = []
  let start=bom.length, quoted=false, value='', row=[], eol='', end=false
  for(let i=start;i<=text.length;i++){
    const ch=text[i]
    if(ch==='"' && (quoted || !value)){
      if(quoted && text[i+1]==='"'){ value+='"'; i++ }
      else quoted=!quoted
    }else if(quoted && ch===undefined) throw Error('닫히지 않은 큰따옴표입니다.')
    else if(!quoted && (ch===delimiter || ch==='\r' || ch==='\n' || ch===undefined)){
      if(i===start && !ch) break
      row.push(value)
      value=''
      if(ch===delimiter) continue
      const sep=ch==='\r' && text[i+1]==='\n'?'\r\n':ch||''
      eol ||= sep
      end=!!sep
      const key=JSON.stringify(row)
      if(!raw.has(key)) raw.set(key,[])
      raw.get(key).push(text.slice(start,i),sep)
      records.push(row)
      row=[]
      if(sep.length===2) i++
      start=i+1
    }else value+=ch
  }
  const [columns=[],...rows]=records
  return {columns,rows,bom,eol:eol||'\n',end,raw}
}
/** @param {Table} table */
export function write({columns,rows,bom,eol,end,raw}){
  const counts=new Map()
  return bom+[columns,...rows].map((row,index)=>{
    const key=JSON.stringify(row)
    const n=counts.get(key)||0
    counts.set(key,n+2)
    const original=raw.get(key)
    const line=original?.[n] ?? row.map(v=>/[",\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v).join(',')
    if(line==='' && index>0 && !original) return '""'+(index<rows.length || end?eol:'')
    return line+(index<rows.length || end ? original?.[n+1] || eol : '')
  }).join('')
}
