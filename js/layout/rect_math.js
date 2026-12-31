// @ts-check
import {edges,numberText,font,fallback} from './tscn.js'
/** @typedef {{width:number,height:number}} Size */
/** @typedef {{x:number,y:number}} Point */
/** @typedef {Map<string,string>} Props */
/** @param {string} project */
export function viewport(project){
  const width=Number(project.match(/^window\/size\/viewport_width\s*=\s*(\d+)/m)?.[1])
  const height=Number(project.match(/^window\/size\/viewport_height\s*=\s*(\d+)/m)?.[1])
  if(!width||!height) throw Error('프로젝트 화면 크기를 읽지 못했습니다.')
  return {width,height}
}
/** @param {string|undefined} text @param {number[]} [defaults] */
export function vector(text,defaults=[0,0]){
  return text?.match(/\(([^()]*)\)/)?.[1].split(',').map(Number)??defaults
}
export const identity=[1,0,0,1,0,0]
/** @param {number[]} m @param {number} x @param {number} y */
export function point([a,b,c,d,e,f],x,y){return {x:a*x+c*y+e,y:b*x+d*y+f}}
/** @param {number[]} m @param {Point} p */
export function inverse([a,b,c,d,e,f],p){
  const det=a*d-b*c
  if(!det) return {x:Infinity,y:Infinity}
  const x=p.x-e,y=p.y-f
  return {x:(d*x-c*y)/det,y:(a*y-b*x)/det}
}
/** @param {number[]} m @param {number[]} local */
function compose([a,b,c,d,e,f],[g,h,i,j,k,l]){
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f]
}
/** @param {Props} props @param {Size} parent @param {number[]} [world] */
export function rectangle(props,parent,world=identity){
  const [x,y,right,bottom]=edges.map((edge,i)=>
    Number(props.get('anchor_'+edge)??0)*(i%2?parent.height:parent.width)+Number(props.get('offset_'+edge)??0))
  const width=right-x,height=bottom-y
  const scale=vector(props.get('scale'),[1,1])
  const rotation=Number(props.get('rotation')??0)
  const [px,py]=vector(props.get('pivot_offset')), [rx,ry]=vector(props.get('pivot_offset_ratio'))
  const u=px+rx*width,v=py+ry*height
  const cos=Math.cos(rotation),sin=Math.sin(rotation)
  const a=cos*scale[0],b=sin*scale[0],c=-sin*scale[1],d=cos*scale[1]
  const matrix=compose(world,[a,b,c,d,x+u-a*u-c*v,y+v-b*u-d*v])
  const corners=[[0,0],[width,0],[width,height],[0,height]].map(([i,j])=>point(matrix,i,j))
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y)
  const bounds={left:Math.min(...xs),top:Math.min(...ys),right:Math.max(...xs),bottom:Math.max(...ys)}
  return {x,y,width,height,matrix,corners,bounds,rotation,scale,size:Number(props.get(font)??0)}
}
/** @param {string} key @param {string} column @param {string} value @param {Props} defaults */
export function override(key,column,value,defaults){
  return {key,column,value:value===(defaults.get(column)??fallback(column))?'':value}
}
/** @typedef {ReturnType<typeof rectangle>} Rect */
/** @param {{key:string,props:Props,defaults:Props,rect:Rect,parentSize:Size}} node
 * @param {Partial<Size & Point>} next */
export function resize(node,next){
  const {rect,props,defaults,parentSize,key}=node
  const target={...rect,...next}
  const anchorOnly=!edges.some(e=>props.has('offset_'+e)) && edges.some(e=>props.has('anchor_'+e))
  const before=[rect.x,rect.y,rect.x+rect.width,rect.y+rect.height]
  const after=[target.x,target.y,target.x+target.width,target.y+target.height]
  const patches=[]
  for(const [i,edge] of edges.entries()){
    if(Math.abs(before[i]-after[i])<1e-7) continue
    const length=i%2?parentSize.height:parentSize.width
    const anchor=anchorOnly && length!==0
    const column=(anchor?'anchor_':'offset_')+edge
    const n=anchor?+(after[i]/length).toFixed(4):
      Math.round(after[i]-Number(props.get('anchor_'+edge)??0)*length)
    const text=numberText(column,n)
    // 고도는 anchors_preset을 읽을 때 앵커를 다시 정하므로, 기본값이라도 적어 둔다.
    const hasPreset=anchor && (props.get('anchors_preset')??'-1')!=='-1'
    patches.push(hasPreset?{key,column,value:text}:override(key,column,text,defaults))
  }
  return patches
}
