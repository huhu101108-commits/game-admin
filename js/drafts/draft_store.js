// @ts-check
/** @typedef {{base:string,sha:string,text:string}} Draft */
/** @returns {Promise<IDBDatabase>} */
export function openStore(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('site.tables',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('drafts')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(Error('기기 저장소를 열 수 없습니다.'))
  })
}
/** @param {IDBDatabase} db @returns {Promise<Map<string,Draft>>} */
export function drafts(db){
  return new Promise((resolve,reject)=>{
    const store=db.transaction('drafts').objectStore('drafts')
    const keys=store.getAllKeys(), values=store.getAll()
    store.transaction.oncomplete=()=>resolve(new Map(keys.result.map((k,i)=>[String(k),values.result[i]])))
    store.transaction.onabort=()=>reject(Error('임시 저장을 읽지 못했습니다.'))
  })
}
/** @param {IDBDatabase} db @param {Map<string,Draft|null>} updates */
export function persist(db,updates){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('drafts','readwrite')
    const store=tx.objectStore('drafts')
    for(const [path,value] of updates){
      if(value) store.put(value,path)
      else store.delete(path)
    }
    tx.oncomplete=()=>resolve(true)
    tx.onabort=()=>reject(Error('기기에 저장하지 못했습니다. 저장 공간을 확인하세요.'))
  })
}
