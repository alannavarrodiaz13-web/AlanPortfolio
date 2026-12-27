export const designs=[
 ["Elephants","Serengeti","elephants/1","A4"],
 ["Giraffe & Birds","Serengeti","giraffe/birds","A4"],
 ["Focus on the freedom","Garraf","artyy","A4"],
 ["Butterfly I","Garraf","btrfly","Tote"],
 ["Just here","Roses","boatyy","Case"]
]

// Product identity is metadata: it must never be rendered into the artwork.
export function projectIdentity(meta){
 if(typeof meta.title!=="string"||meta.productName!==undefined&&typeof meta.productName!=="string"||meta.showFooter!==undefined&&typeof meta.showFooter!=="boolean")throw Error("Invalid project identity")
 return {productName:(meta.productName??meta.title).slice(0,100),showFooter:meta.showFooter??true}
}
export function printedFooter({format,title="",place="",year="",showFooter=true,caps=false}){
 if(format==="Case"||!showFooter)return null
 const details=[place.trim().toUpperCase(),year.trim()].filter(Boolean).join(" / ")
 return {title:caps?title.toUpperCase():title,caption:(details?details+"   ·   ":"")+"A L A N   N A V A R R O"}
}
