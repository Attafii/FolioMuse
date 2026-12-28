import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readBoundedJSON, BodyLimitError } from "@/lib/chat-guard";
import { SITE_URL } from "@/lib/public-site";
const MAX_MCP_BODY=64*1024;
const rpcError=(status:number,code:number,message:string,headers?:HeadersInit)=>Response.json({jsonrpc:"2.0",error:{code,message},id:null},{status,headers});
export function allowedMcpRequest(request:Request,allowedOrigins:readonly string[]):boolean{
  let url:URL;try{url=new URL(request.url)}catch{return false}
  const host=request.headers.get("host");
  if(!allowedOrigins.includes(url.origin)||(host&&host.toLowerCase()!==url.host.toLowerCase()))return false;
  const origin=request.headers.get("origin");
  return origin===null||origin===url.origin;
}
export function mcpOrigins():string[]{
  const origins=[SITE_URL];
  if(process.env.NODE_ENV!=="production")origins.push("http://localhost:3000","http://127.0.0.1:3000");
  const configured=process.env.MCP_ALLOWED_ORIGIN;
  if(configured){try{const u=new URL(configured);if(u.protocol==="https:"&&u.origin===configured)origins.push(configured)}catch{/* invalid config ignored */}}
  return origins;
}
export async function handleMcpHttp(request:Request,create:()=>McpServer,origins:readonly string[]):Promise<Response>{
  if(!allowedMcpRequest(request,origins))return rpcError(403,-32000,"Forbidden origin or host");
  if(request.method!=="POST")return rpcError(405,-32000,"Stateless endpoint supports POST only",{"Allow":"POST"});
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return rpcError(415,-32600,"Expected application/json");
  let body:unknown;
  try{body=await readBoundedJSON(request,MAX_MCP_BODY)}catch(e){return rpcError(e instanceof BodyLimitError?413:400,e instanceof BodyLimitError?-32600:-32700,e instanceof BodyLimitError?"Request too large":"Parse error")}
  // No batches: bound tool invocations to one per HTTP request and keep reservations predictable.
  if(Array.isArray(body))return rpcError(400,-32600,"Batch requests are not supported");
  const server=create();
  const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  try{
    await server.connect(transport);
    const response=await transport.handleRequest(request,{parsedBody:body});
    response.headers.set("Cache-Control","no-store");
    return response;
  }catch{return rpcError(500,-32603,"Internal error")}
  finally{await server.close().catch(()=>{})}
}
