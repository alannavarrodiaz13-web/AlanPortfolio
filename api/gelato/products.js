import {listStoreProducts} from "../lib/gelato.js";

function https(value){
  try{
    const url=new URL(value);
    return url.protocol==="https:" && !url.username && !url.password ? url.href : null;
  }catch{return null}
}

export default async function handler(req,res){
  if(req.method!=="GET"){
    res.setHeader("Allow","GET");
    return res.status(405).json({error:"Method not allowed"});
  }
  const store=process.env.GELATO_STORE_ID?.trim();
  if(!store)return res.status(200).json({products:[]});
  try{
    // An optional product ID list restricts the collection to selected designs.
    const selected=new Set((process.env.GELATO_PRODUCT_IDS??"").split(",").map(x=>x.trim()).filter(Boolean));
    const links=JSON.parse(process.env.SHOP_PRODUCT_LINKS||"{}");
    const products=[];
    for(const p of await listStoreProducts(store)){
      if(!p.id || !p.title || p.status!=="active" || (selected.size&&!selected.has(p.id)))continue;
      const image=https(p.externalPreviewUrl)||https(p.previewUrl)||https(p.externalThumbnailUrl);
      const options=(p.variants??[]).filter(v=>v.connectionStatus==="connected");
      if(!image || !options.length)continue;
      products.push({
        id:p.id,title:p.title,image,
        variants:options.map(v=>({id:v.id,title:v.title||p.title,link:https(links[v.id])||https(links[p.id])}))
      });
    }
    res.setHeader("Cache-Control","public, max-age=30, s-maxage=180, stale-while-revalidate=300");
    return res.status(200).json({products});
  }catch{
    return res.status(502).json({error:"Store temporarily unavailable"});
  }
}
