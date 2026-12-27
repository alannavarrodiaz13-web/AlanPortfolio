// A saved order never hides new items or resurrects unavailable ones.
export function orderItems(items,order=[]){
 if(!Array.isArray(order)||!order.length)return items
 const rank=new Map(order.map((id,i)=>[id,i]))
 return [...items].sort((a,b)=>(rank.get(a.id)??order.length)-(rank.get(b.id)??order.length))
}
export function moveOrder(ids,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=ids.length||to>=ids.length||from===to)return ids
 const next=ids.slice();next.splice(to,0,next.splice(from,1)[0]);return next
}
// Replace just the slots occupied by the selected collection. All unrelated
// photos retain their relative order, including photos in other destinations.
export function replaceSubsetOrder(all,subset){
 const selected=new Set(subset),available=new Set(all)
 if(selected.size!==subset.length||subset.some(id=>!available.has(id)))return all
 let i=0
 return all.map(id=>selected.has(id)?subset[i++]:id)
}
export function validOrder(ids,check,max=10000){return Array.isArray(ids)&&ids.length<=max&&new Set(ids).size===ids.length&&ids.every(check)}
