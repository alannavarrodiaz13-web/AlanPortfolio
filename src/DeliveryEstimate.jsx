import {useEffect,useState} from 'react'
export default function DeliveryEstimate({productId,variantId,country,frame}){
 const key=JSON.stringify([productId,variantId,country,frame]),[result,setResult]=useState(null)
 useEffect(()=>{
  if(!productId||!variantId||!country)return
  let alive=true
  const query=new URLSearchParams({delivery:'1',productId,variantId,country,...(frame?{frame}:{})})
  fetch('/api/checkout?'+query,{signal:AbortSignal.timeout(16000)}).then(r=>r.ok?r.json():Promise.reject()).then(r=>{if(alive)setResult({key,value:r.delivery})}).catch(()=>{if(alive)setResult({key,value:null})})
  return ()=>{alive=false}
 },[key])
 if(!country||!variantId)return null
 const estimate=result?.key===key?result.value:undefined
 return <small className="deliveryEstimate" aria-live="polite">{estimate===undefined?'Checking estimated delivery...':!estimate?'Delivery estimate confirmed after ordering':estimate.basis==='shipping'?'Estimated shipping: '+estimate.min+'–'+estimate.max+' days after production':'Estimated production & delivery: '+estimate.min+'–'+estimate.max+' days'}{estimate&&' (not guaranteed)'}</small>
}
