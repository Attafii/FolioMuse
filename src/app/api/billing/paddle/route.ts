import { processPaddleEvent,reconcilePaddleWith } from "@/lib/paddle-billing";
export async function POST(request:Request){
 // Disabled until merchant onboarding and price/subscription mappings are reviewed. Test/live credentials never inferred from payload.
 if(process.env.NODE_ENV!=="production"||process.env.MEMBER_DATABASE_READY!=="true"||!(process.env.PADDLE_ENVIRONMENT==="sandbox"||process.env.PADDLE_ENVIRONMENT==="live")||process.env.PADDLE_WEBHOOK_MODE!==process.env.PADDLE_ENVIRONMENT||process.env.PADDLE_ACCOUNT_APPROVED!=="true"||process.env.PADDLE_CHECKOUT_LANDING_VERIFIED!=="true"||process.env.PADDLE_WEBHOOK_ENABLED!=="true"||!process.env.PADDLE_WEBHOOK_SECRET||!process.env.PADDLE_PRICE_IDS||!process.env.DATABASE_URL||process.env.MEMBERSHIP_LOCAL_FIXTURE==="true")return Response.json({error:"Billing unavailable"},{status:503});
 const signature=request.headers.get("paddle-signature");if(!signature)return new Response(null,{status:400});
 const reader=request.body?.getReader();let size=0;const chunks:Uint8Array[]=[];
 if(!reader)return new Response(null,{status:400});
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();return new Response(null,{status:413});}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 try{
  const secret=process.env.PADDLE_WEBHOOK_SECRET,prices=new Set(process.env.PADDLE_PRICE_IDS.split(",").filter(x=>/^pri_[A-Za-z0-9]+$/.test(x)));
  if(!prices.size)return Response.json({error:"Billing unavailable"},{status:503});
  const result=await processPaddleEvent(new TextDecoder("utf-8",{fatal:true}).decode(bytes),signature,secret,prices,async(event,eligible)=>{
   const {prisma}=await import("@/lib/prisma");return reconcilePaddleWith(event,eligible,(parts,...params)=>prisma.$queryRaw<{result:string}[]>(parts,...params));
  });
  if(result==="unbound")return Response.json({error:"Subscription requires reconciliation"},{status:503});
  return Response.json({received:true});
 }catch(error){return new Response(null,{status:error instanceof Error&&error.message==="Invalid signature"?400:503});}
}
