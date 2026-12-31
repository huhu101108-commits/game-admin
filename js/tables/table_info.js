// @ts-check
/** 이 게임에만 있는 이름과 값. 페이지 코드는 누구나 볼 수 있어서 여기에 적지 않고,
 * 게임 저장소의 tools/site/game.json에서 접근 키로 읽어 온다. 파일이 없으면 적힌 번호 그대로 보인다.
 * @typedef {{groups:Record<string,Record<string,string>>,labels:Record<string,string>,numbers:string[],
 * numberTables:string[],choices:Record<string,string[]>,titles:Record<string,string>,refs:Record<string,string[]>,
 * lists:Record<string,string[]>,rewardLists:string[],scenes:Record<string,string>,
 * placedByCode:{part?:string,scene?:string,node?:string}[],shownByCode:string[],drawnByCode:string[]}} GameInfo */
/** @type {GameInfo} */
const empty={groups:{},labels:{},numbers:[],numberTables:[],choices:{},titles:{},refs:{},lists:{},rewardLists:[],
  scenes:{},placedByCode:[],shownByCode:[],drawnByCode:[]}
export const infoPath='tools/site/game.json'
export let info=empty
/** @param {string} text */
export function useGameInfo(text){
  try{info={...empty,...JSON.parse(text)}}
  catch{throw Error(infoPath+' 파일의 모양을 확인하세요.')}
}
/** @typedef {Map<string,import('./csv.js').Table>} Tables */
/** 고르는 칸에 보일 글. 정해진 값은 한국어로, 번호에는 문구 표의 이름을 붙인다. 저장되는 값은 바뀌지 않는다.
 * @param {Tables} tables @param {string} value */
export function title(tables,value){
  if(Object.hasOwn(info.titles,value)) return info.titles[value]
  const texts=tables.get('texts')
  const name=texts?.rows.find(row=>row[0]===value)?.[texts.columns.indexOf('ko')]
  return name && name!==value ? `${value} ${name}` : value
}
/** @param {Tables} tables @param {string[]} names */
export function ids(tables,names){
  return [...new Set(names.flatMap(name=>tables.get(name)?.rows.map(row=>row[0])||[]).filter(Boolean))]
}
/** @param {string} name */
export const known=name=>Object.values(info.groups).some(g=>Object.hasOwn(g,name))
/** @param {string} name @param {string} column */
export const label=(name,column)=>known(name)&&Object.hasOwn(info.labels,column)?info.labels[column]:column
/** @param {Tables} tables @param {string} name @param {string} column */
export function options(tables,name,column){
  if(!known(name)) return
  const key=name+'.'+column
  const sources=info.refs[key] || (Object.hasOwn(info.refs,column)?info.refs[column]:undefined)
  return sources?ids(tables,sources):info.choices[key]
}
