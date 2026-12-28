import test from 'node:test'
import assert from 'node:assert/strict'
import {publishPendingGelato,checkPendingGelato,readPendingGelato} from '../src/pendingGelato.js'
import {countryPrice} from '../src/countries.js'
const id='11111111-1111-1111-1111-111111111111',old='22222222-2222-2222-2222-222222222222'
const card={title:'New print',description:'',hidden:false,disabled:[],views:[{kind:'Print',label:'Print',src:'gelato:0',models:{}}],frameMode:'linked'}
const item={id,title:'New print',status:'active',photos:['photo'],variants:[{id:'a4',title:'A4',connectionStatus:'connected'},{id:'a3',title:'A3',connectionStatus:'connected'},{id:'small',title:'13 × 18',connectionStatus:'connected'},{id:'draft',title:'Draft',connectionStatus:'not_connected'}]}
test('Spain is published before international consultation; actual connected variants and verified rates only',async()=>{
 const events=[];let saved={cards:{[id]:card},revision:'a'}
 const result=await publishPendingGelato({id,data:{...saved,items:[item]},request:async q=>{
  if(q.action==='shopSave'){events.push('save');assert.equal(q.revision,saved.revision);saved={cards:q.cards,revision:String(events.length)};return saved}
  events.push(q.country);if(q.country==='FR')throw Error('no tariff')
  return {quotes:{a4:{base:261,shipping:689},a3:{base:1082,shipping:739},draft:{base:100,shipping:100}}}
 }})
 assert.deepEqual(events.slice(0,3),['ES','save','GB']);assert.equal(saved.cards[id].sale,true)
 assert.equal(countryPrice(saved.cards[id],'ES','a4'),1941);assert.equal(countryPrice(saved.cards[id],'ES','a3'),3015)
 assert.equal(countryPrice(saved.cards[id],'ES','small'),undefined);assert.equal(countryPrice(saved.cards[id],'ES','draft'),undefined)
 assert.equal(result.complete,false);assert.equal(result.failed,1);assert.equal(result.priced,true)
})
test('paused cards are never activated and missing prices never create a sale',async()=>{
 let saved={cards:{[id]:{...card,sale:false}},revision:'a'}
 const result=await publishPendingGelato({id,data:{...saved,items:[item]},request:async q=>q.action==='shopSave'?(saved={cards:q.cards,revision:'b'}):{quotes:{a4:{base:261,shipping:689}}}})
 assert.equal(result.sale,false);assert.equal(result.complete,true)
 const empty=await publishPendingGelato({id,data:{cards:{[id]:card},revision:'a',items:[item]},request:async q=>{assert.equal(q.action,'quote');return {quotes:{}}}})
 assert.equal(empty.complete,false);assert.equal(empty.sale,false);assert.equal(empty.priced,false)
})
test('one stalled or failed product cannot block the others; retry retains IDs',async()=>{
 assert.deepEqual(readPendingGelato(JSON.stringify([old,id,old,null])),[old,id]);assert.deepEqual(readPendingGelato(id),[id])
 const attempts=new Map(),outcomes=[]
 await checkPendingGelato({ids:[old,id],attempts,request:async()=>({state:'active'}),price:async p=>{if(p===id)throw Error('no prices');return {complete:true}},onOutcome:(p,o)=>outcomes.push([p,o.state])})
 assert.deepEqual(outcomes,[[id,'error'],[old,'priced']]);assert.equal(attempts.size,2)
})
