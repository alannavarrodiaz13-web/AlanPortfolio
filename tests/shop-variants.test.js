import test from 'node:test'
import assert from 'node:assert/strict'
import {preferredVariant} from '../src/catalog.js'

test('phone case opens a purchasable model, not an unpriced older option',()=>{
 const variants=[{id:'xs',title:'iPhone XS'},{id:'15',title:'iPhone 15'},{id:'16pm',title:'Apple - iPhone 16 Pro Max'}]
 const p={phone:true,title:'Field Notes - Focus on the freedom - iPhone 16 Pro Max'}
 const card={sale:true,prices:{'15':3184,'16pm':3110}}
 assert.equal(preferredVariant(p,card,variants,'').id,'16pm')
 assert.equal(preferredVariant(p,card,variants,'xs').id,'xs')
 assert.equal(preferredVariant(p,card,variants,'',true).id,'xs')
 assert.equal(preferredVariant({...p,title:'Phone case'},card,variants,'').id,'15')
 assert.equal(preferredVariant(p,{sale:false,prices:{}},variants,'').id,'xs')
})
