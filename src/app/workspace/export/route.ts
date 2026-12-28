import { getPrivateMemberService,memberRuntimeConfig } from "@/lib/member-auth";
import { cookies } from "next/headers";
import { demoCookie, demoService, hasDemo } from "@/lib/membership-demo";
export async function GET(request:Request) {
  const token=(await cookies()).get(demoCookie)?.value;
  const member=memberRuntimeConfig()?await getPrivateMemberService():null;
  if(!member&&(memberRuntimeConfig()||!hasDemo(token)))return new Response("Unavailable",{status:404,headers:{"Cache-Control":"no-store"}});
  try {
    const notes=await (member??demoService(token)).exportOwnedNotes({boardId:new URL(request.url).searchParams.get("boardId")});
    return new Response(JSON.stringify(notes,null,2),{headers:{"Content-Type":"application/json; charset=utf-8","Content-Disposition":"attachment; filename=folio-notes.json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  } catch { return new Response("Unavailable",{status:404,headers:{"Cache-Control":"no-store"}}); }
}
