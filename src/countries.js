export const countries={ES:"Spain",GB:"United Kingdom",FR:"France",DE:"Germany",IT:"Italy",PT:"Portugal",NL:"Netherlands",BE:"Belgium",IE:"Ireland",AT:"Austria",US:"United States",CA:"Canada"}
export const validCountry=c=>typeof c==="string"&&Object.hasOwn(countries,c)
export function countryPrice(card,country,id,frame){
 const key=frame?id+"-"+frame:id
 if(country==="ES")return (frame?card.frameES:card.prices)?.[key]
 if(country==="GB")return (frame?card.frameUK:card.uk)?.[key]
 return (frame?card.frameInternational:card.international)?.[country]?.[key]
}
export function deliveryPrices(card,id,frame){
 return Object.keys(countries).flatMap(country=>{const amount=countryPrice(card,country,id,frame);return Number.isSafeInteger(amount)&&amount>=100&&amount<=100000?[{country,amount}]:[]})
}
