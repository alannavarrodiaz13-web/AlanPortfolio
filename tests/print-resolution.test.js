import test from 'node:test'
import assert from 'node:assert/strict'
import {printMetrics,pngWithDensity} from '../src/printResolution.js'

test('print size uses actual crop detail, correct paper orientation and target pixels',()=>{
 const a3=printMetrics('A3',false,6000,4000,100),a2=printMetrics('A2',false,6000,4000,100)
 assert.ok(a3.sourceDpi>a2.sourceDpi)
 assert.equal(Math.round(a3.outputDpi),300)
 assert.deepEqual([a3.width,a3.height],[5055,3602])
 assert.deepEqual([a2.width,a2.height],[7110,5055])
 assert.ok(a3.effectiveDpi<=300+1e-8)
 const zoomed=printMetrics('A3',false,6000,4000,200)
 assert.equal(zoomed.sourceDpi,a3.sourceDpi/2)
 const portrait=printMetrics('A3',true,4000,6000)
 assert.deepEqual([portrait.width,portrait.height],[a3.height,a3.width])
 const small=printMetrics('A5',false,6000,4000,100,'native')
 assert.ok(small.outputDpi>300);assert.ok(Math.abs(small.effectiveDpi-small.sourceDpi)<1e-8)
})

function chunks(bytes){
 const found=[];let offset=8
 while(offset+12<=bytes.length){const length=bytes.readUInt32BE(offset),type=bytes.toString('ascii',offset+4,offset+8);found.push({type,data:bytes.subarray(offset+8,offset+8+length)});offset+=12+length}
 return found
}
test('PNG metadata preserves the image, inserts the intended density and replaces the old density',async()=>{
 const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3iQAAAAASUVORK5CYII=','base64')
 const first=await pngWithDensity(new Blob([image]),300/25.4)
 const actual=chunks(Buffer.from(await first.arrayBuffer())),original=chunks(image)
 assert.equal(actual.filter(x=>x.type==='pHYs').length,1)
 const phys=actual.find(x=>x.type==='pHYs').data
 assert.equal(phys.readUInt32BE(0),11811);assert.equal(phys.readUInt32BE(4),11811);assert.equal(phys[8],1)
 assert.deepEqual(actual.filter(x=>x.type!=='pHYs'),original)
 const updated=chunks(Buffer.from(await (await pngWithDensity(first,400/25.4)).arrayBuffer()))
 assert.equal(updated.filter(x=>x.type==='pHYs').length,1)
 assert.equal(updated.find(x=>x.type==='pHYs').data.readUInt32BE(0),15748)
 assert.deepEqual(updated.filter(x=>x.type!=='pHYs'),original)
})
