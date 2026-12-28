import {it,expect} from "vitest";
import {recentChatHistory} from "../chat-history";
it("keeps only latest complete turns with newest user message",()=>{
 const history=Array.from({length:8},(_,i)=>[{role:"user" as const,content:"question "+i},{role:"assistant" as const,content:"answer "+i}]).flat();
 const result=recentChatHistory(history,"new");
 expect(result.length).toBe(11);
 expect(result[0].content).toBe("question 3");
 expect(result.at(-1)).toEqual({role:"user",content:"new"});
});
it("skips failed pairs and respects character and encoded byte limits",()=>{
 const history=[{role:"user" as const,content:"old"},{role:"assistant" as const,content:"error",id:"error-1"},{role:"user" as const,content:"previous"},{role:"assistant" as const,content:"answer"}];
 expect(recentChatHistory(history,"latest").map(m=>m.content)).toEqual(["previous","answer","latest"]);
 const bulky=Array.from({length:5},()=>[{role:"user" as const,content:"\u0001".repeat(1500)},{role:"assistant" as const,content:"a".repeat(1500)}]).flat();
 expect(new TextEncoder().encode(JSON.stringify({messages:recentChatHistory(bulky,"latest")})).length).toBeLessThanOrEqual(32768);
});
