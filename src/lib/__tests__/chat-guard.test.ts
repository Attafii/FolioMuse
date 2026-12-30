import { describe,it,expect,vi } from "vitest";
import { ChatRequest, parseDailyCap, readBoundedJSON, BodyLimitError, providerReply, isFreeChatModel, containsSensitiveChatText } from "../chat-guard";
describe("chat boundaries",()=>{
  it("rejects oversized, extra fields and assistant-ended history",()=>{
    expect(ChatRequest.safeParse({messages:[{role:"user",content:"a".repeat(1501)}]}).success).toBe(false);
    expect(ChatRequest.safeParse({messages:[{role:"assistant",content:"hello"}]}).success).toBe(false);
    expect(ChatRequest.safeParse({messages:[{role:"user",content:"hello",tool:"bad"}]}).success).toBe(false);
    expect(ChatRequest.safeParse({messages:Array.from({length:13},()=>({role:"user",content:"hello"}))}).success).toBe(false);
    expect(ChatRequest.safeParse({messages:Array.from({length:6},()=>({role:"user",content:"a".repeat(1500)}))}).success).toBe(false);
    expect(ChatRequest.safeParse({messages:[{role:"user",content:"hello"}]}).success).toBe(true);
  });
  it("bounds actual streamed bytes independently of content-length",async()=>{
    await expect(readBoundedJSON(new Response('{"x":"abcdef"}'),5)).rejects.toBeInstanceOf(BodyLimitError);
    await expect(readBoundedJSON(new Response('{"x":1}',{headers:{"content-length":"1000"}}),10)).rejects.toBeInstanceOf(BodyLimitError);
    await expect(readBoundedJSON(new Response('{"x":1}'),20)).resolves.toEqual({x:1});
  });
  const messages=[{role:"user" as const,content:"portfolio advice"}];
  it("fails closed without explicit model, durable quota, or budget",async()=>{
    const fetcher=vi.fn<typeof fetch>(),reserve=vi.fn(async()=>false);
    expect(await providerReply({allowProvider:false,apiKey:"fixture",model:"fixture/model:free",dailyCap:20,reserve,messages,fetcher})).toBeNull();
    expect(parseDailyCap("501")).toBeNull();expect(parseDailyCap("20")).toBe(20);
    expect(await providerReply({allowProvider:true,apiKey:"fixture",dailyCap:20,reserve,messages,fetcher})).toBeNull();
    expect(await providerReply({allowProvider:true,apiKey:"fixture",model:"fixture/model:free",dailyCap:20,reserve,messages,fetcher})).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await providerReply({allowProvider:true,apiKey:"fixture",model:"fixture/model:free",dailyCap:20,reserve:async()=>{throw Error("offline")},messages,fetcher})).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects paid model IDs, credentials and contact details before reservation",async()=>{
    const fetcher=vi.fn<typeof fetch>(),reserve=vi.fn(async()=>true);
    for(const model of ["fixture/paid","openrouter/auto","fixture:paid"]){
      expect(isFreeChatModel(model)).toBe(false);
      expect(await providerReply({allowProvider:true,apiKey:"fixture",model,dailyCap:20,reserve,messages,fetcher})).toBeNull();
    }
    expect(isFreeChatModel("openrouter/free")).toBe(true);
    expect(isFreeChatModel("fixture/model:free")).toBe(true);
    for(const content of ["Contact person@example.test","Phone +1 202 555 0100","password=abcd1234","Bearer synthetic12345"]){
      expect(containsSensitiveChatText(content)).toBe(true);
      expect(await providerReply({allowProvider:true,apiKey:"fixture",model:"openrouter/free",dailyCap:20,reserve,messages:[{role:"user",content}],fetcher})).toBeNull();
    }
    expect(reserve).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
  });
  it("sends the newest submitted question alone, never prior history",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({choices:[{message:{content:"Helpful advice"}}]})));
    const history=[{role:"user" as const,content:"person@example.test"},{role:"assistant" as const,content:"previous answer"},{role:"user" as const,content:"How should I structure a case study?"}];
    expect(await providerReply({allowProvider:true,apiKey:"fixture",model:"openrouter/free",dailyCap:20,reserve:async()=>true,messages:history,fetcher})).toBe("Helpful advice");
    const request=JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(request.messages).toHaveLength(2);expect(request.messages[1]).toEqual(history[2]);
    expect(JSON.stringify(request)).not.toContain("person@example.test");
  });
  it("passes max tokens and timeout; validates provider response",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({choices:[{message:{content:"Helpful advice"}}]})))
      .mockResolvedValueOnce(new Response(JSON.stringify({choices:[{message:{content:{unexpected:true}}}]})));
    const options={allowProvider:true,apiKey:"fixture",model:"fixture/model:free",dailyCap:20,reserve:async()=>true,messages,fetcher};
    expect(await providerReply(options)).toBe("Helpful advice");
    const init=fetcher.mock.calls[0][1];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init?.body)).max_tokens).toBe(512);
    expect(JSON.parse(String(init?.body)).provider).toEqual({allow_fallbacks:false,data_collection:"deny",zdr:true,max_price:{prompt:0,completion:0,request:0}});
    expect(await providerReply(options)).toBeNull();
  });
});
