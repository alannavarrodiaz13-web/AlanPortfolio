import test from 'node:test'
import assert from 'node:assert/strict'
import {printedFooter,projectIdentity} from '../src/designs.js'

test('Printed title can be empty, while independent product name is never printed',()=>{
 const footer=printedFooter({format:'Tote',title:'',productName:'My tote',place:'Garraf',year:'2026'})
 assert.equal(footer.title,'')
 assert.equal(footer.caption,'GARRAF / 2026   ·   A L A N   N A V A R R O')
 assert.ok(!JSON.stringify(footer).includes('My tote'))
})
test('Disable all lower text on paper and tote, including the signature',()=>{
 for(const format of ['A5','A4','A3','A2','Tote','Case'])assert.equal(printedFooter({format,title:'Photo',place:'Garraf',year:'2026',showFooter:false}),null)
 assert.equal(printedFooter({format:'Case',title:'Name',showFooter:true}),null)
 assert.equal(printedFooter({format:'A4',title:'Elephants',place:'Serengeti',year:'2026',caps:true}).title,'ELEPHANTS')
})
test('New Field Notes projects can restore hidden text and a separate name; legacy projects still work',()=>{
 assert.deepEqual(projectIdentity({title:'Elephants'}),{productName:'Elephants',showFooter:true})
 assert.deepEqual(projectIdentity({title:'',productName:'Elephant tote',showFooter:false}),{productName:'Elephant tote',showFooter:false})
 assert.throws(()=>projectIdentity({title:'',showFooter:'false'}))
})
