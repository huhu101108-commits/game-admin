// @ts-check
/** @type {Record<string,string>} */
export const titles={background:'배경',show:'등장',hide:'퇴장',face:'표정',fade:'화면 전환',wait:'기다리기',music:'음악',sound:'효과음',jump:'이동',stop:'끝내기'}
/** @type {Record<string,string>} */
export const words={left:'왼쪽',center:'가운데',right:'오른쪽',in:'밝게',out:'어둡게',stop:'끄기'}
/** @param {string} text */
export function command(text){
  return text.replace(/^<</,'').replace(/>>$/,'').trim().split(/ +/)
}
/** @param {string} text */
export function summary(text){
  const [op,...args]=command(text)
  if(!Object.hasOwn(titles,op)) return text
  return [titles[op],...args.map(a=>Object.hasOwn(words,a)?words[a]:a)].join(' ')+
    (['wait','fade'].includes(op)?'초':'')
}
/** @typedef {{people:string[],background:string[],music:string[],sound:string[],faces:string[]}} Catalog */
/** @param {string} text @param {Catalog} catalog @param {string[]} names */
export function problem(text,catalog,names){
  const [op,a,b,...more]=command(text)
  const wrong='명령 형식을 확인하세요.'
  if(!/^<<[^<>\r\n]+>>$/.test(text)||more.length) return wrong
  const n=command(text).length-1
  if(['show','hide','face'].includes(op) && !catalog.people.includes(a)) return '없는 인물 번호입니다.'
  switch(op){
    case 'jump': return n===1 && names.includes(a)?'':'갈 노드가 없습니다.'
    case 'stop': return n===0?'':wrong
    case 'show': return n===2 && ['left','center','right'].includes(b)?'':wrong
    case 'hide': return n===1?'':wrong
    case 'face': return n===1 || /^\d+$/.test(b) && catalog.faces.includes(a+'_'+b)?'':'없는 표정 번호입니다.'
    case 'background': return n===1 && catalog.background.includes(a)?'':'없는 배경 번호입니다.'
    case 'music': case 'sound':
      return n===1 && (catalog[op].includes(a)||op==='music' && a==='stop')?'':'없는 소리입니다.'
    case 'fade': if(n!==2 || !['out','in'].includes(a)) return wrong
      break
    case 'wait': if(n!==1) return wrong
      break
    default: return '알 수 없는 명령입니다.'
  }
  const seconds=op==='fade'?b:a
  return /^(?:\d+\.?\d*|\.\d+)$/.test(seconds) && Number.isFinite(+seconds)?'':'초는 0 이상이어야 합니다.'
}
