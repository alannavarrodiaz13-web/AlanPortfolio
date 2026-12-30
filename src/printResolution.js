export const printSizes={A5:[210,148],"13 × 18 cm":[180,130],A4:[297,210],"20 × 30 cm":[300,200],"30 × 40 cm":[400,300],"30 × 45 cm":[450,300],A3:[420,297],"40 × 50 cm":[500,400],"40 × 60 cm":[600,400],A2:[594,420],"50 × 70 cm":[700,500],"60 × 90 cm":[900,600],Tote:[240,260],Case:[100,205.33]}
export const validCustomFormat=c=>!!c&&[c.width,c.height].every(n=>Number.isFinite(n)&&n>=10&&n<=1500)&&typeof c.paper==='boolean'
export const isPaperFormat=(format,custom)=>format==='Custom'?!!custom?.paper:Object.hasOwn(printSizes,format)&&!['Case','Tote'].includes(format)

// Exact supplier areas already include the dimensions of the placeholder: do
// not add a second bleed or rotate them. The original photograph is rendered
// independently at each area, preserving the actual crop detail.
export function printMetrics(format,vertical,pixelsWide,pixelsHigh,zoom=100,quality="300",options={}){
 const paper=options.paper??isPaperFormat(format,options.custom),bag=format==="Tote",phone=format==="Case"
 const exact=options.area
 let [w,h]=exact?[exact.width,exact.height]:format==='Custom'&&validCustomFormat(options.custom)?[options.custom.width,options.custom.height]:printSizes[format]
 const isVertical=exact?h>w:format==='Custom'?h>w:vertical
 if(!exact&&paper&&format!=='Custom'&&vertical)[w,h]=[h,w]
 const bleed=exact?0:paper?4:0
 const layout=options.layout,full=paper&&options.fullBleed
 const a=full?-bleed:layout?w*layout.side/100:paper?w*(isVertical?.081:.076):0
 const b=full?-bleed:layout?h*layout.top/100:paper?h*(isVertical?.04:.066):0
 const W=w-2*a,H=full?h+2*bleed:layout?h-b-h*layout.bottom/100:h*(phone?1:bag?.90:paper?isVertical?.889:.80:1)
 const scale=Math.max(W/pixelsWide,H/pixelsHigh)*zoom/100
 const sourceDpi=25.4/scale
 const factor=Math.max(phone?15:300/25.4,quality==="native"?1/scale:0)
 return {w,h,bleed,a,b,W,H,scale,sourceDpi,factor,outputDpi:factor*25.4,effectiveDpi:Math.min(sourceDpi,factor*25.4),width:Math.round((w+2*bleed)*factor),height:Math.round((h+2*bleed)*factor)}
}

// Canvas PNGs can advertise 96 DPI regardless of their actual pixel size.
// Set the standard pHYs chunk without resizing or re-encoding image pixels.
function crc32(bytes){
 let crc=0xffffffff
 for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 return (crc^0xffffffff)>>>0
}
export async function pngWithDensity(blob,pixelsPerMm){
 if(!blob||!Number.isFinite(pixelsPerMm)||pixelsPerMm<=0||pixelsPerMm*1000>0xffffffff)throw Error("PNG density invalid")
 const signature=new Uint8Array(await blob.slice(0,8).arrayBuffer())
 if(signature.length!==8||signature.some((n,i)=>n!==[137,80,78,71,13,10,26,10][i]))throw Error("PNG invalid")
 const chunk=new Uint8Array(21),v=new DataView(chunk.buffer),ppm=Math.round(pixelsPerMm*1000)
 v.setUint32(0,9);chunk.set([112,72,89,115],4);v.setUint32(8,ppm);v.setUint32(12,ppm);chunk[16]=1;v.setUint32(17,crc32(chunk.slice(4,17)))
 let pos=8,insertAt=0
 while(pos+12<=blob.size){
  const head=new DataView(await blob.slice(pos,pos+8).arrayBuffer()),length=head.getUint32(0),type=head.getUint32(4),end=pos+12+length
  if(end>blob.size)throw Error("PNG chunk invalid")
  if(pos===8){if(type!==0x49484452||length!==13)throw Error("PNG header invalid");insertAt=end}
  if(type===0x70485973)return new Blob([blob.slice(0,pos),chunk,blob.slice(end)],{type:"image/png"})
  if(type===0x49444154)return new Blob([blob.slice(0,insertAt),chunk,blob.slice(insertAt)],{type:"image/png"})
  pos=end
 }
 throw Error("PNG image missing")
}
