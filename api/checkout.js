import {models} from "./lib/models.js"
const titles=["Elephants","Giraffe & Birds","Focus on the freedom","Butterfly I · Natural tote","Just here"];

export default async function checkout(req,res){
  res.setHeader("Cache-Control","no-store");
  const {STRIPE_SECRET_KEY:key,STRIPE_PUBLIC_KEY:pub,PRINT_SALES:mode}=process.env;
  const prices={A4:Number(process.env.PRINT_A4_CENTS),A3:Number(process.env.PRINT_A3_CENTS)};
  const enabled=["live","test"].includes(mode)&&key?.startsWith("sk_"+mode+"_")&&pub?.startsWith("pk_"+mode+"_")&&Object.values(prices).every(n=>Number.isSafeInteger(n)&&n>=100&&n<=100000);
  if(mode==="test") Object.assign(prices,{A5:100,A2:300,Tote:400,Case:500});
  if(req.method==="GET")return res.status(200).json(enabled?{prices,pub,mode}:{mode:"off"});
  if(req.method!=="POST")return res.status(405).end();
  if(!enabled)return res.status(503).end();
  const {index,size,amount}=req.body??{};
  if(!Number.isInteger(index)||!titles[index]||!(index<3?["A5","A4","A3","A2"]:[index===3?"Tote":"Case"]).includes(size)||!Number.isSafeInteger(prices[size])||amount!==prices[size])return res.status(400).end();
  if(index===4&&(mode!=="test"||!models.includes(req.body.model)))return res.status(400).end();
  const title=index===4?"Just here - "+req.body.model:titles[index];
  const body=new URLSearchParams({
    mode:"payment",ui_mode:"embedded",redirect_on_completion:"never",
    "payment_method_types[0]":"card","shipping_address_collection[allowed_countries][0]":"ES",
    "line_items[0][price_data][currency]":"eur",
    "line_items[0][price_data][unit_amount]":String(prices[size]),
    "line_items[0][price_data][product_data][name]":"Field Notes 0"+(index+1)+" - "+title+" - "+size,
    "line_items[0][quantity]":"1","metadata[print]":title,"metadata[size]":size,
    "payment_intent_data[metadata][print]":title,"payment_intent_data[metadata][size]":size,
    "payment_intent_data[description]":title+" - "+size+" - Spain shipping included"
  });
  try{
    const response=await fetch("https://api.stripe.com/v1/checkout/sessions",{
      method:"POST",headers:{Authorization:"Bearer "+key,"Stripe-Version":"2024-06-20"},body,signal:AbortSignal.timeout(10000)
    });
    const data=await response.json();
    if(response.ok&&data.client_secret)return res.status(200).json({secret:data.client_secret});
  }catch{ /* Never expose provider credentials or customer information. */ }
  return res.status(502).end();
}
