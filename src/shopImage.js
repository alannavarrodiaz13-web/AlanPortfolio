export function hasTransparency(canvas){
 const {width,height}=canvas
 const data=canvas.getContext('2d').getImageData(0,0,width,height).data
 for(let i=3;i<data.length;i+=4)if(data[i]!==255)return true
 return false
}
export function shopImageData(canvas){
 const transparent=hasTransparency(canvas)
 if(!transparent)return canvas.toDataURL('image/jpeg',.82)
 let source=canvas
 for(let i=0;i<8;i++){
  const data=source.toDataURL('image/png')
  if(data.length<1250000)return data
  const next=document.createElement('canvas');next.width=Math.max(1,Math.round(source.width*.8));next.height=Math.max(1,Math.round(source.height*.8));next.getContext('2d').drawImage(source,0,0,next.width,next.height);source=next
 }
 throw Error('Image too large')
}
export function shopImagePayload(url){return {data:url.split(',')[1],format:url.startsWith('data:image/png;')?'png':'jpg'}}
