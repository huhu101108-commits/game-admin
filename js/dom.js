// @ts-check
/** @template {keyof HTMLElementTagNameMap} K @param {K} tag @param {string} [text] */
export function el(tag,text=''){
  const node=document.createElement(tag)
  node.textContent=text
  return node
}
/** @param {string} selector @returns {HTMLElement} */
export function get(selector){
  const node=document.querySelector(selector)
  if(!(node instanceof HTMLElement)) throw Error('화면을 열지 못했습니다.')
  return node
}
/** @param {string} message */
export function notice(message){
  const out=get('output')
  out.hidden=!message
  out.textContent=message
  out.onclick=()=>out.hidden=true
}
