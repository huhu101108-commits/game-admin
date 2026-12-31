// @ts-check
const slot = 'site.access'
/** @param {string} key */
export const valid = key => /^github_pat_[A-Za-z0-9_]{40,}$/.test(key)
/** @returns {string} */
export function readKey(){
  const key = localStorage.getItem(slot) || ''
  return valid(key) ? key : ''
}
/** @param {string} key */
export function remember(key){
  if(!valid(key)) throw Error('접근 키 형식을 확인하세요.')
  localStorage.setItem(slot,key)
}
/** @returns {void} */
export function forget(){ localStorage.removeItem(slot) }
