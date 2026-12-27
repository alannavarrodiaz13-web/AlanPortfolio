import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activateExistingPrint} from '../server/_private/gelato-activation.js'
import {store} from '../server/lib/field.js'
const id='9c5a6d42-8091-4860-b6e8-8903bc039260', variant={id:'81703245-7ec0-48d4-b6c5-66c831ef5003',title:'A4',productUid:'flat_poster',connectionStatus:'connected'}
const product=(status,variants=[variant])=>({id,storeId:store,title:'Matte Poster',status,variants})
const fake=(...responses)=>{
 const calls=[]
 const fetcher=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>responses.shift()}}
 return {calls,fetcher}
}
test('activates existing manual flat Gelato listing without an external listing or order',async()=>{
 const {calls,fetcher}=fake(product('created'),product('active'),product('active'))
 const result=await activateExistingPrint(id,fetcher,'test')
 assert.equal(result.status,'active')
 assert.equal(result.variants[0].id,variant.id)
 assert.equal(calls.length,3)
 assert.equal(calls[1].options.method,'POST')
 assert.equal(calls[1].url,'https://ecommerce.gelatoapis.com/v1/stores/'+store+'/products/'+id+':publish')
 assert.deepEqual(JSON.parse(calls[1].options.body),{isVisibleInTheOnlineStore:false})
})
test('does not republish active product, rejects unrelated or disconnected product',async()=>{
 const a=fake(product('active'))
 await activateExistingPrint(id,a.fetcher,'test');assert.equal(a.calls.length,1)
 for(const v of [{...variant,productUid:'phone_case'},{...variant,connectionStatus:'not_connected'}]){
  const b=fake(product('created',[v]));await assert.rejects(activateExistingPrint(id,b.fetcher,'test'));assert.equal(b.calls.length,1)
 }
 const c=fake({...product('created'),storeId:'wrong'})
 await assert.rejects(activateExistingPrint(id,c.fetcher,'test'));assert.equal(c.calls.length,1)
})
test('does not return an unconfirmed activation',async()=>{
 const a=fake(product('created'),product('publishing'),product('publishing'))
 await assert.rejects(activateExistingPrint(id,a.fetcher,'test'))
})
