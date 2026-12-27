export const printSizes={A5:[210,148],A4:[297,210],A3:[420,297],A2:[594,420],Tote:[240,260],Case:[100,205.33]}

// Match the Field Notes layout. DPI of the actual photograph depends on
// its cropped footprint, not just the dimensions of the exported canvas.
export function printMetrics(format,vertical,pixelsWide,pixelsHigh,zoom=100,quality="300"){
 const paper=format.startsWith("A"),bag=format==="Tote",phone=format==="Case"
 let [w,h]=printSizes[format];if(paper&&vertical)[w,h]=[h,w]
 const bleed=paper?4:0
 const a=paper?w*(vertical?.081:.076):0,b=paper?h*(vertical?.04:.066):0,W=w-2*a,H=h*(phone?1:bag?.90:vertical?.889:.80)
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
