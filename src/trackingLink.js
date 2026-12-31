// Only accept private confirmation URLs issued by this storefront.
export function orderTrackingPath(receipt,origin){
 try{
  const url=new URL(receipt)
  if(url.origin!==origin||!/^#cart-received=cs_(live|test)_[a-zA-Z0-9]{10,240}$/.test(url.hash))return null
  return '/?view=tracking'+url.hash
 }catch{return null}
}
