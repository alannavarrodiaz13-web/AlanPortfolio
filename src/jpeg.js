// JPEG dimensions and selected EXIF fields only. Never copy GPS or other EXIF to the public preview.
const SOF=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf])
export function jpegInfo(input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input),v=new DataView(b.buffer,b.byteOffset,b.byteLength)
 if(b[0]!==255||b[1]!==216)throw Error("El archivo no es un JPEG.")
 let width=0,height=0,exif={},hasExif=false,hasPrivateMetadata=false
 for(let i=2;i+4<=b.length;){
  if(b[i++]!==255)break
  while(b[i]===255)i++
  const marker=b[i++]
  if(marker===0xda||marker===0xd9)break
  if(i+2>b.length)break
  const n=v.getUint16(i);if(n<2||i+n>b.length)break
  if(SOF.has(marker)&&n>=8){height=v.getUint16(i+3);width=v.getUint16(i+5)}
  if(marker===0xe1&&n>=8){
   hasPrivateMetadata=true
   if(String.fromCharCode(...b.slice(i+2,i+8))==="Exif\0\0"){hasExif=true;try{exif=readExif(b.subarray(i+8,i+n))}catch{}}
  }
  if(marker===0xed||marker===0xfe)hasPrivateMetadata=true
  i+=n
 }
 if(!width||!height)throw Error("No se pudieron leer las dimensiones JPEG.")
 return {width,height,hasExif,hasPrivateMetadata,...exif}
}
function readExif(b){
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),little=b[0]===73&&b[1]===73
 if(!little&&!(b[0]===77&&b[1]===77))return {}
 const u16=i=>v.getUint16(i,little),u32=i=>v.getUint32(i,little),str=(i,n)=>new TextDecoder().decode(b.subarray(i,i+n)).replace(/\0.*$/s,"").trim().slice(0,120)
 if(u16(2)!==42)return {}
 function readIFD(start){
  const found={};if(!start||start+2>b.length)return found
  const n=u16(start);if(n>512||start+2+n*12>b.length)return found
  for(let k=0;k<n;k++){
   const i=start+2+k*12,t=u16(i),type=u16(i+2),count=u32(i+4),size={1:1,2:1,3:2,4:4,5:8}[type]
   if(!size||!count||count>4096)continue
   const off=count*size>4?u32(i+8):i+8
   if(off+count*size>b.length)continue
   if(type===2)found[t]=str(off,count)
   else if(type===3)found[t]=u16(off)
   else if(type===4)found[t]=u32(off)
   else if(type===5){const den=u32(off+4);if(den)found[t]=u32(off)/den}
  }
  return found
 }
 const root=readIFD(u32(4)),x=readIFD(root[0x8769]),settings={}
 if(x[0x829d]>0)settings.aperture="f/"+Number(x[0x829d].toFixed(2))
 if(x[0x829a]>0){const t=x[0x829a];settings.shutter=t<1?"1/"+Math.round(1/t):Number(t.toFixed(3))+" s"}
 if(x[0x8827]>0)settings.iso=String(x[0x8827])
 const raw=x[0x9003]||root[0x0132],date=typeof raw==="string"&&/^\d{4}:\d{2}:\d{2}/.test(raw)?raw.slice(0,10).replaceAll(":","-"):""
 return {date,camera:root[0x0110]||"",lens:x[0xa434]||"",settings}
}
