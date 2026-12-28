import { fixtureMailbox } from "@/lib/member-auth";
export async function GET(request:Request){const link=fixtureMailbox(new URL(request.url).searchParams.get("email")??"",request.headers.get("x-fixture-key")??"");return link?Response.json({link},{headers:{"Cache-Control":"no-store"}}):new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});}
