// @ts-check
import {config} from '../config.js'
import {readKey} from './key_store.js'

/** @type {Record<number,string>} */
const messages = {
  401:'키가 만료되었거나 올바르지 않습니다.',
  403:'저장소의 Contents 읽기와 쓰기 권한을 확인하세요.',
  404:'저장소나 파일을 찾을 수 없습니다. 키의 접근 범위를 확인하세요.',
  409:'저장소가 변경되었습니다.',
  422:'GitHub가 변경을 거절했습니다. 값과 브랜치 보호 설정을 확인하세요.'
}
/** @param {string} path @param {string} [method] @param {unknown} [body] */
export async function api(path,method='GET',body=undefined){
  const key = readKey()
  if(!key) throw Error('접근 키를 다시 넣으세요.')
  const response = await fetch(`https://api.github.com/repos/${config.owner}/${config.repo}/${path}`,{
    method, redirect:'error', cache:'no-store', credentials:'omit',
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify(body), signal:AbortSignal.timeout(30000)
  }).catch(()=>{throw Error('연결이 끊겼습니다. 인터넷 연결을 확인하세요.')})
  if(response.ok) return response.json()
  const status = response.status
  if(status===429 || response.headers.get('x-ratelimit-remaining')==='0' || response.headers.has('retry-after'))
    throw Error('요청 한도에 도달했습니다. 잠시 뒤 다시 시도하세요.')
  throw Object.assign(Error(messages[status] || 'GitHub 요청에 실패했습니다.'),{status})
}
