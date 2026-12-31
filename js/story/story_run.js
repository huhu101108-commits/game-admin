// @ts-check
import {boundary} from './yarn.js'
import {command} from './cues.js'
/** @typedef {import('./yarn.js').Line} Line */
/** @typedef {{line:Line,children:Step[]}} Step */
/** @param {Line[]} lines @param {number} [from] @param {number} [until] @returns {Step[]} */
function block(lines,from=0,until=lines.length){
  const steps=[]
  for(let i=from;i<until;){
    const line=lines[i], end=Math.min(until,boundary(lines,i))
    if(line.kind!=='note') steps.push({line,children:block(lines,i+1,end)})
    i=end
  }
  return steps
}
/** 연출의 상태. 게임처럼 다른 노드로 이동해도 이어진다.
 * @param {string} background */
function initial(background){
  return {background,manual:false,slots:new Map(),faces:new Map(),music:'',dark:false,speaker:'',text:''}
}
/** @param {ReturnType<typeof initial>} state @param {string} text */
export function apply(state,text){
  const [op,a,b]=command(text)
  if(op==='background') state.background=a
  if(op==='face') state.faces.set(a,b||'')
  if(op==='music') state.music=a==='stop'?'':a
  if(op==='fade') state.dark=a==='out'
  if(op==='hide'||op==='show'){
    for(const [slot,id] of state.slots) if(id===a) state.slots.delete(slot)
    if(op==='show'){
      state.manual=true
      state.slots.set(b,a)
    }
  }
}
export class Run {
  /** @type {Step[]} */ queue=[]
  /** @type {Step[]} */ options=[]
  /** @param {import('./yarn.js').Yarn} doc @param {string} title @param {string} background @param {number} [index] */
  constructor(doc,title,background,index=0){
    this.doc=doc
    this.state=initial(background)
    this.enter(title)
    const lines=doc.nodes.get(title)?.lines??[]
    const target=lines.slice(index).find(l=>l.kind!=='note')
    while(target && this.queue.length){
      const step=this.queue[0]
      if(step.line.kind==='option'){
        this.collect()
        if(this.options.some(o=>o.line===target)) break
        const branch=this.options.find(o=>{
          const start=lines.indexOf(o.line)
          return start<index && boundary(lines,start)>index
        })
        this.queue=[...branch?.children??[],...this.queue]
        this.options=[]
      }else{
        if(step.line===target) break
        this.queue.shift()
        this.consume(step.line)
      }
    }
  }
  /** @param {string} title */
  enter(title){
    this.queue=block(this.doc.nodes.get(title)?.lines??[])
    this.options=[]
  }
  reset(){
    this.state=initial('')
    this.enter('')
  }
  collect(){
    while(this.queue[0]?.line.kind==='option') this.options.push(/** @type {Step} */(this.queue.shift()))
  }
  /** @param {Line} line */
  consume(line){
    if(line.kind==='speech'){
      this.state.speaker=line.speaker
      this.state.text=line.text
    }else apply(this.state,line.text)
  }
  /** @param {number} [choice] */
  advance(choice=-1){
    if(this.options.length){
      if(!this.options[choice]) return 'options'
      this.queue=[...this.options[choice].children,...this.queue]
      this.options=[]
    }
    for(let count=0;count<1000 && this.queue.length;count++){
      const {line}=this.queue[0]
      if(line.kind==='option'){ this.collect(); return 'options' }
      this.queue.shift()
      if(line.kind==='speech'){ this.consume(line);return 'speech' }
      const [op,name]=command(line.text)
      if(op==='stop') this.queue=[]
      else if(op==='jump') this.enter(name)
      else{
        this.consume(line)
        return line.text
      }
    }
    this.enter('')
    return 'end'
  }
}
