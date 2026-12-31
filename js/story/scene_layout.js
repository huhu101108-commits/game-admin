// @ts-check
import {expand} from '../layout/scene_tree.js'
import {parseScene} from '../layout/tscn.js'
import {rectangle,viewport} from '../layout/rect_math.js'
import {scenePath} from '../github/assets.js'
/** @param {string} source @param {string} [project] @param {Map<string,string>} [scenes] */
export function layout(source,project='',scenes=new Map()){
  const area=parseScene(source).nodes.get('NextArea')
  const {width,height}=project?viewport(project):rectangle(area?.props??new Map(),{width:0,height:0})
  if(!width||!height) throw Error('장면 크기를 읽지 못했습니다.')
  const files=new Map(scenes)
  files.set(scenePath,source)
  const rects=new Map()
  for(const {name,rect} of expand(files,scenePath,{width,height}).values()){
    const {matrix,size,width,height}=rect
    rects.set(name,{x:matrix[4],y:matrix[5],width,height,size,
      transform:'matrix('+[...matrix.slice(0,4),0,0].join(' ')+')'})
    if(matrix.slice(0,4).join()!=='1,0,0,1'){
      rects.set(name,{x:0,y:0,width,height,size,transform:'matrix('+matrix.join(' ')+')'})
    }
  }
  const center=rects.get('Portrait')
  if(center) for(const side of ['Left','Right']){
    const key='Portrait'+side
    if(!rects.has(key)) rects.set(key,{...center,x:center.x+(side==='Left'?-1:1)*width/4})
  }
  return {width,height,rects}
}
