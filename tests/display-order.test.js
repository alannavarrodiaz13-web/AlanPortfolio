import test from 'node:test'
import assert from 'node:assert/strict'
import {orderItems,moveOrder,replaceSubsetOrder} from '../src/displayOrder.js'
import {editShop,validShopOrder} from '../server/lib/showcase.js'

test('collection reordering preserves unrelated slots; new items append and unavailable items disappear',()=>{
 const ids=[1,2,3,4,5], moved=moveOrder([1,3,5],2,0)
 assert.deepEqual(moved,[5,1,3])
 const ordered=replaceSubsetOrder(ids,moved)
 assert.deepEqual(ordered,[5,2,1,4,3])
 assert.deepEqual(orderItems([1,2,3,4,6].map(id=>({id})),ordered).map(p=>p.id),[2,1,4,3,6])
 assert.equal(moveOrder(ids,0,-1),ids)
 assert.equal(replaceSubsetOrder(ids,[1,1]),ids)
 assert.deepEqual(orderItems(ids.map(id=>({id})),[]).map(p=>p.id),ids)
})
test('shop order persists separately from card edits, and stale or invalid orders cannot overwrite it',async()=>{
 const id='product-a',other='product-b'
 const cards={[id]:{title:'Print',description:'Original',hidden:false,disabled:[],sale:false,views:[{kind:'Print',label:'Print',src:'gelato:0',models:{}}],prices:{size:2400}}}
 let state={revision:'first',cards,order:[]},version=1
 const deps={latestVersion:async()=>version,loadVersion:async()=>structuredClone(state),storeVersion:async(path,bytes,opts)=>{assert.equal(path,'showcase/versions/'+(version+1)+'.json');assert.equal(opts.allowOverwrite,false);state=JSON.parse(bytes.toString());version++}}
 const req=async body=>{const res={code:200,status(code){this.code=code;return this},json(data){this.data=data;return this}};await editShop(body,res,deps);return res}
 assert.equal(validShopOrder([id,id]),false)
 assert.equal(validShopOrder(['__proto__']),false)
 assert.equal((await req({action:'shopOrder',order:[id,id],revision:'first'})).code,400)
 const saved=await req({action:'shopOrder',order:[other,id],revision:'first'})
 assert.equal(saved.code,200);assert.deepEqual(state.cards,cards);assert.deepEqual(state.order,[other,id])
 assert.equal((await req({action:'shopOrder',order:[id,other],revision:'first'})).code,409)
 assert.equal(version,2)
 const edited={...cards,[id]:{...cards[id],description:'Changed'}}
 const modified=await req({action:'shopSave',cards:edited,revision:state.revision})
 assert.equal(modified.code,200);assert.deepEqual(state.cards,edited);assert.deepEqual(state.order,[other,id])
})
