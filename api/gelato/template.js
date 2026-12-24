import owner from "../../server/lib/owner.js"
import {createHash} from "node:crypto"
import {getGelatoTemplate} from "../../server/lib/gelato.js"

export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store")
 const key=req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
 if(!key||createHash("sha256").update(key).digest("hex")!==owner)return res.status(401).end()
 if(req.method!=="GET"||!/^[-a-f0-9]{36}$/.test(req.query.templateId))return res.status(400).end()
 try{return res.json(await getGelatoTemplate(req.query.templateId))}
 catch{return res.status(502).end()}
}
