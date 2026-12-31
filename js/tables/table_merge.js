// @ts-check
/** @typedef {import('./csv.js').Table} Table */
/** @typedef {{key:string,column:string,mine:string,remote:string}} Conflict */
/** @param {Table} table */
export function indexed(table){
  /** @type {Map<string,string[]>} */
  const map=new Map()
  for(const row of table.rows){
    let key=row[0], n=2
    while(map.has(key)) key=row[0]+' ('+(n++)+')'
    map.set(key,row)
  }
  return map
}
const same=(/** @type {unknown} */ a,/** @type {unknown} */ b)=>JSON.stringify(a)===JSON.stringify(b)
/** @param {Table} base @param {Table} mine @param {Table} remote @param {Set<string>} [theirs] */
export function merge(base,mine,remote,theirs=new Set()){
  const [b,m,r]=[base,mine,remote].map(indexed)
  /** @type {Conflict[]} */
  const conflicts=[]
  const rows=[]
  const columns=remote.columns
  const removed=base.columns.filter(c=>!columns.includes(c))
  for(const key of new Set([...r.keys(),...m.keys()])){
    const old=b.get(key), local=m.get(key), live=r.get(key)
    /** @param {string} column @param {string} a @param {string} z */
    function choose(column,a,z){
      conflicts.push({key,column,mine:a,remote:z})
      return theirs.has(JSON.stringify([key,column]))
    }
    if(same(old,local)){ if(live) rows.push(live); continue }
    if(local && removed.some(c=>(local[mine.columns.indexOf(c)]??'')!==(old?.[base.columns.indexOf(c)]??''))){
      throw Error('수정한 열이 삭제되었습니다. 임시 저장을 확인하세요.')
    }
    /** @param {Table} t @param {string[]|undefined} row */
    const project=(t,row)=>columns.map(c=>row?.[t.columns.indexOf(c)]??'')
    const a=project(base,old), x=project(mine,local), z=project(remote,live)
    if(!local || !live){
      const conflict=old && (local || !same(a,z))
      if(conflict && choose('줄 전체',local?x.join(' · '):'삭제',live?z.join(' · '):'삭제')){
        if(live) rows.push(live)
      }else if(local) rows.push(x)
      continue
    }
    rows.push(columns.map((c,i)=>{
      if(!mine.columns.includes(c) || (old && x[i]===a[i])) return z[i]
      if(x[i]!==z[i] && (!old || z[i]!==a[i]) && choose(c,x[i],z[i])) return z[i]
      return x[i]
    }))
  }
  return {table:{...remote,rows},conflicts}
}
