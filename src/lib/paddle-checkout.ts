import { z } from "zod";
export const checkoutInterval=z.enum(["monthly","yearly"]);
const responseSchema=z.object({data:z.object({id:z.string().regex(/^txn_[A-Za-z0-9]+$/),checkout:z.object({url:z.url()})})});
export function paddleCheckoutConfig(env=process.env){
 if(env.PADDLE_CHECKOUT_ENABLED!=="true"||env.PADDLE_ACCOUNT_APPROVED!=="true"||env.PADDLE_CHECKOUT_LANDING_VERIFIED!=="true"||env.MEMBERSHIP_LOCAL_FIXTURE==="true"||!env.PADDLE_API_KEY||!env.PADDLE_CHECKOUT_URL||!env.PADDLE_PRICE_MONTHLY||!env.PADDLE_PRICE_YEARLY||env.PADDLE_WEBHOOK_ENABLED!=="true"||!env.PADDLE_WEBHOOK_SECRET)return null;
 const mode=env.PADDLE_ENVIRONMENT;if((mode!=="sandbox"&&mode!=="live")||env.PADDLE_WEBHOOK_MODE!==mode)return null;
 if((mode==="sandbox")!==env.PADDLE_API_KEY.includes("_sdbx"))return null;
 if(![env.PADDLE_PRICE_MONTHLY,env.PADDLE_PRICE_YEARLY].every(x=>/^pri_[A-Za-z0-9]+$/.test(x)&&env.PADDLE_PRICE_IDS?.split(",").includes(x)))return null;
 try{const url=new URL(env.PADDLE_CHECKOUT_URL);if(url.protocol!=="https:"||url.username||url.password||url.hash||url.search||!env.BETTER_AUTH_URL)return null;const canonical=new URL(env.BETTER_AUTH_URL);if(url.origin!==canonical.origin&&url.origin!==env.PADDLE_EXTERNAL_CHECKOUT_ORIGIN)return null;return {apiKey:env.PADDLE_API_KEY,origin:mode==="sandbox"?"https://sandbox-api.paddle.com":"https://api.paddle.com",checkoutUrl:url.href,prices:{monthly:env.PADDLE_PRICE_MONTHLY,yearly:env.PADDLE_PRICE_YEARLY}};}catch{return null;}
}
export async function createPaddleTransaction(cfg:NonNullable<ReturnType<typeof paddleCheckoutConfig>>,priceId:string,checkoutId:string,send=fetch,customerId?:string){
 if(!Object.values(cfg.prices).includes(priceId))throw new Error("Price unavailable");
 const response=await send(`${cfg.origin}/transactions`,{method:"POST",headers:{Authorization:`Bearer ${cfg.apiKey}`,"Content-Type":"application/json"},body:JSON.stringify({items:[{price_id:priceId,quantity:1}],collection_mode:"automatic",...(customerId?{customer_id:customerId}:{}),checkout:{url:cfg.checkoutUrl},custom_data:{checkout_id:checkoutId}}),signal:AbortSignal.timeout(8000),redirect:"error"});
 if(!response.ok)throw new Error("Checkout unavailable");
 const {data}=responseSchema.parse(await response.json()),url=new URL(data.checkout.url),expected=new URL(cfg.checkoutUrl);
 if(url.origin!==expected.origin||url.pathname!==expected.pathname||url.searchParams.get("_ptxn")!==data.id||url.username||url.password)throw new Error("Checkout unavailable");
 return {transactionId:data.id,checkoutUrl:url.href};
}


const transactionState=z.object({data:z.object({id:z.string().regex(/^txn_[A-Za-z0-9]+$/), status:z.enum(["draft","ready","billed","paid","completed","past_due","canceled"]),custom_data:z.object({checkout_id:z.string()}).nullable()})});
export async function reconcilePaddleTransaction(cfg:NonNullable<ReturnType<typeof paddleCheckoutConfig>>,transactionId:string,checkoutId:string,retire:boolean,send=fetch){
 const endpoint=`${cfg.origin}/transactions/${encodeURIComponent(transactionId)}`,headers={Authorization:`Bearer ${cfg.apiKey}`,"Content-Type":"application/json"};
 const request=async(method:"GET"|"PATCH")=>{const response=await send(endpoint,{method,headers,...(method==="PATCH"?{body:JSON.stringify({status:"canceled"})}:{}),signal:AbortSignal.timeout(8000),redirect:"error"});if(!response.ok)throw new Error("Reconciliation unavailable");const {data}=transactionState.parse(await response.json());if(data.id!==transactionId||data.custom_data?.checkout_id!==checkoutId)throw new Error("Reconciliation unavailable");return data.status;};
 let status=await request("GET");
 if(retire&&(status==="draft"||status==="ready"))status=await request("PATCH");
 if(status==="canceled")return "canceled" as const;
 if(status==="draft"||status==="ready")return "ready" as const;
 return "review" as const;
}

const portalResponse=z.object({data:z.object({customer_id:z.string(),urls:z.object({general:z.object({overview:z.url()})})})});
export async function createPaddlePortalSession(cfg:NonNullable<ReturnType<typeof paddleCheckoutConfig>>,customerId:string,send=fetch){
 if(!/^ctm_[A-Za-z0-9]+$/.test(customerId))throw new Error("Portal unavailable");
 const response=await send(`${cfg.origin}/customers/${encodeURIComponent(customerId)}/portal-sessions`,{method:"POST",headers:{Authorization:`Bearer ${cfg.apiKey}`,"Content-Type":"application/json"},signal:AbortSignal.timeout(8000),redirect:"error"});if(!response.ok)throw new Error("Portal unavailable");
 const {data}=portalResponse.parse(await response.json()),url=new URL(data.urls.general.overview),host=cfg.origin==="https://sandbox-api.paddle.com"?"sandbox-customer-portal.paddle.com":"customer-portal.paddle.com";
 if(data.customer_id!==customerId||url.protocol!=="https:"||url.hostname!==host||url.username||url.password)throw new Error("Portal unavailable");return url.href;
}
