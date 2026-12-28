import {selectedTemplateVariants,validTemplateId} from './gelatoTemplates.js'

export const modelSlots=['Print','PrintVertical','Frame','FrameVertical','Tote','Case']
export function modelSlot(variant,vertical){
 if(!variant)return ''
 if(['Frame','Print'].includes(variant.finish))return variant.finish+(vertical?'Vertical':'')
 const name=variant.uid+' '+variant.title
 if(/tote/i.test(name))return 'Tote'
 if(/iphone|phone.?case|tough.?case/i.test(name))return 'Case'
 return ''
}
export function makeModel(slot,plan,ids){
 if(!modelSlots.includes(slot)||!validTemplateId(plan.id))throw Error('Modelo desconocido.')
 const selected=selectedTemplateVariants(plan,ids)
 const vertical=slot.endsWith('Vertical')
 if(selected.some(v=>modelSlot(v,vertical)!==slot||v.finish!=='Other'&&(vertical?v.width>v.height:v.width<v.height)))throw Error('Elige variantes de un solo tipo y orientación.')
 return {id:plan.id,name:plan.name,variants:selected.map(({id,uid,width,height,area})=>({id,uid,width,height,area}))}
}
export function restoreModel(model,plan){
 if(!model||model.id!==plan.id)return null
 const variants=model.variants.map(saved=>plan.variants.find(v=>v.compatible&&v.id===saved.id&&v.uid===saved.uid&&v.width===saved.width&&v.height===saved.height&&v.area===saved.area))
 if(!variants.length||variants.some(v=>!v))return []
 return variants
}
export function standardSizes(variants,vertical){
 return variants.filter(v=>v.compatible&&(vertical?v.height>=v.width:v.width>=v.height)&&/^(?:13\s*[x×]\s*18\b|21\s*[x×]\s*29[.,]7\b|A[234]\b)/i.test(v.title.trim()))
}
