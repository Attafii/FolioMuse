export const CHAT_MESSAGE_LIMIT=1500;
const MAX_COUNT=12, MAX_CHARS=8000, MAX_BYTES=32*1024;
type Message={role:"user"|"assistant";content:string;id?:string};
export function recentChatHistory(history:Message[],latest:string):{role:Message["role"];content:string}[]{
  let result: {role:Message["role"];content:string}[]=[{role:"user",content:latest}];
  for(let i=history.length-1;i>=1;i-=2){
    const assistant=history[i],user=history[i-1];
    if(assistant.role!=="assistant"||user.role!=="user")break;
    if(assistant.id?.startsWith("error-"))continue;
    if(!user.content.trim()||!assistant.content.trim()||user.content.length>CHAT_MESSAGE_LIMIT||assistant.content.length>CHAT_MESSAGE_LIMIT)break;
    const candidate=[{role:user.role,content:user.content},{role:assistant.role,content:assistant.content},...result];
    if(candidate.length>MAX_COUNT||candidate.reduce((sum,m)=>sum+m.content.length,0)>MAX_CHARS||new TextEncoder().encode(JSON.stringify({messages:candidate})).length>MAX_BYTES)break;
    result=candidate;
  }
  return result;
}
