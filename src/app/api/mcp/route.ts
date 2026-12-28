import { createServer } from "@/mcp/server-factory";
import { allowedMcpRequest, handleMcpHttp, mcpOrigins } from "@/mcp/http";
import { publicMcpAccess } from "@/lib/public-mcp-quota";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request):Promise<Response>{
 const origins=mcpOrigins();
 if(allowedMcpRequest(request,origins)){
 const access=await publicMcpAccess(request);
 if(access==="unavailable")return Response.json({jsonrpc:"2.0",error:{code:-32000,message:"MCP launch pending secure public quota configuration"},id:null},{status:503,headers:{"Retry-After":"60","Cache-Control":"no-store"}});
 if(access==="limited")return Response.json({jsonrpc:"2.0",error:{code:-32000,message:"Rate limit exceeded"},id:null},{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}});
 const rate=checkRateLimit(`mcp:${getClientIp(request).slice(0,128)}`,RATE_LIMITS.mcp);
 if(!rate.success)return Response.json({jsonrpc:"2.0",error:{code:-32000,message:"Rate limit exceeded"},id:null},{status:429,headers:{"Retry-After":String(Math.max(1,Math.ceil((rate.resetAt-Date.now())/1000)))}});
 }
 return handleMcpHttp(request,createServer,origins);
}
export async function GET(request:Request){return handleMcpHttp(request,createServer,mcpOrigins())}
export async function DELETE(request:Request){return handleMcpHttp(request,createServer,mcpOrigins())}
