// @ts-check
import {known,options,ids,info} from './table_info.js'
/** @param {import('./table_info.js').Tables} tables */
export function check(tables){
  const {lists,numbers,numberTables,rewardLists}=info
  const errors=[]
  for(const [name,table] of tables){
    table.columns.forEach((column,j)=>{
      const allowed=options(tables,name,column)
      const sources=known(name) && Object.hasOwn(lists,column) ? lists[column] : null
      const pool=sources && ids(tables,sources)
      table.rows.forEach((row,i)=>{
        const value=row[j]??''
        let reason=''
        if(!j && !value.trim()) reason='번호를 입력하세요.'
        else if(value && known(name)){
          if((numbers.includes(column) || numberTables.includes(name) && j) && !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value))
            reason='숫자를 입력하세요.'
          if(allowed && !allowed.includes(value)) reason='목록에 없는 번호 또는 값입니다.'
          if(pool){
            const reward=rewardLists.includes(column)
            const parts=(reward?value.replace(/;$/,''):value).split(';')
            if(parts.some(p=>!(reward?/^[^\s:;]+:[1-9]\d*$/:/^[^\s:;]+$/).test(p)))
              reason=reward?'번호:개수 형식을 ;로 나누세요.':'번호를 ;로 나누세요.'
            else if(parts.some(p=>!pool.includes(p.split(':')[0]))) reason='목록에 없는 번호입니다.'
          }
        }
        if(reason) errors.push({name,i,j,reason})
      })
    })
  }
  return errors
}
