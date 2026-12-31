import test from 'node:test'
import assert from 'node:assert/strict'
import {galleryDestinations,newCollection,mergePhotos,collectionRemovalPlan} from '../src/galleryCollections.js'
import {parseRoute,routeHash,collectionBack} from '../src/routes.js'
import {productCollection,matchesShopFilters} from '../src/shopPresentation.js'
import {inFolder} from '../src/data.js'
import {orderTrackingPath} from '../src/trackingLink.js'

test('Spain retains legacy collections and bookmarks without moving photos',()=>{
 const data={collections:[{parent:'Catalunya',name:'Madrid'}]}
 const destinations=galleryDestinations(data)
 const spain=destinations.find(d=>d.name==='Spain')
 assert.deepEqual(spain.folders,['Barcelona','Garraf','Costa Brava','Madrid'])
 assert.equal(spain.lat,41.38)
 assert.equal(spain.lon,2.17)
 assert.deepEqual(newCollection(data,'Catalunya','Sevilla'),{parent:'Spain',name:'Sevilla'})
 assert.equal(parseRoute('#works=CATALUNYA').category,'SPAIN')
 assert.equal(routeHash(parseRoute('#works=CATALUNYA')),'#works=SPAIN')
 assert.equal(parseRoute('#photo=1&from=works%3DCATALUNYA').category,'SPAIN')
 assert.equal(collectionBack(destinations,'GARRAF'),'Spain')
 assert.ok(!galleryDestinations({...data,removedBuiltIn:['CATALUNYA']}).some(d=>d.name==='Spain'))
 const old={id:1,title:'Photograph',location:'Catalunya',albums:['Catalunya'],image:'/photos/photo.jpg',path:'/photos/photo.jpg'}
 const [p]=mergePhotos([old])
 assert.deepEqual(p,{...old,location:'Spain',albums:['Spain']})
 assert.ok(inFolder(old,'Spain'))
 const plan=collectionRemovalPlan(data,[old],'Spain','destination')
 assert.equal(plan.affected[0].id,1)
 assert.equal(plan.next.collections.length,0)
})
test('Shop recognises Spain for old and current collection metadata',()=>{
 const destinations=galleryDestinations()
 assert.equal(productCollection({}, {shopCollection:'Catalunya'}, {destinations}),'Spain')
 assert.equal(productCollection({}, {title:'Example'}, {destinations,projects:[{title:'Example',location:'Garraf'}]}),'Spain')
 assert.equal(productCollection({}, {title:'Example',description:'Catalunya'}, {destinations}),'Spain')
 assert.ok(matchesShopFilters({collection:'Catalunya',types:['prints']},'Spain','prints'))
})
test('tracking accepts only a private same-origin order link',()=>{
 const origin='https://portfolio.example',hash='#cart-received=cs_live_0123456789ABCDEF'
 assert.equal(orderTrackingPath(origin+'/'+hash,origin),'/?view=tracking'+hash)
 assert.equal(orderTrackingPath(origin+'/?view=tracking'+hash,origin),'/?view=tracking'+hash)
 for(const invalid of ['',origin+'/#shop','https://other.example/'+hash,'javascript:alert(1)',origin+'/#cart-received=cs_live_short',origin+'/'+hash+'&extra=1'])assert.equal(orderTrackingPath(invalid,origin),null)
})
