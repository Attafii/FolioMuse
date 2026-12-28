import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { TOOLS, type ToolDef } from "./tools";
export const SERVER_INFO={name:"foliomuse-mcp",version:"0.1.0"} as const;
export function createServer(tools:readonly ToolDef[]=TOOLS):McpServer{
  const server=new McpServer(SERVER_INFO,{instructions:"Read-only attributed portfolio references. Search and inspect safe metadata, aggregate only eligible patterns (respect r2FloorMet), and personalize metadata references. Never reproduce creator copy, code or assets."});
  for(const tool of tools)server.registerTool(tool.name,{description:tool.description,inputSchema:tool.inputSchema},async args=>{
    try{return await tool.handler(args)}catch{return {isError:true,content:[{type:"text",text:"Tool temporarily unavailable or input invalid."}]}}
  });
  return server;
}
