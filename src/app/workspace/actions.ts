"use server";
import { getPrivateMemberService,getMemberAuth,memberRuntimeConfig } from "@/lib/member-auth";
import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { demoAvailable, demoCookie, demoReset, demoService, demoSimulatePlan, hasDemo, startDemo } from "@/lib/membership-demo";

export async function startPreview() {
  if (!demoAvailable()) redirect("/workspace?notice=unavailable");
  const jar=await cookies();
  if (!hasDemo(jar.get(demoCookie)?.value)) {
    try { jar.set(demoCookie,startDemo(),{httpOnly:true,sameSite:"strict",path:"/workspace",maxAge:3600}); }
    catch { redirect("/workspace?notice=unavailable"); }
  }
  redirect("/workspace");
}
export async function updatePreview(data:FormData) {
  if (!demoAvailable()) redirect("/workspace?notice=unavailable");
  const jar=await cookies(), token=jar.get(demoCookie)?.value;
  if (!hasDemo(token)) redirect("/workspace?notice=unavailable");
  const service=demoService(token), op=data.get("operation");
  let notice="saved";
  try {
    switch(op) {
      case "create": await service.createBoard({title:data.get("title")});break;
      case "save": await service.putEntry({boardId:data.get("boardId"),itemId:data.get("itemId"),note:data.get("note")});break;
      case "remove": await service.removeEntry({boardId:data.get("boardId"),itemId:data.get("itemId")});break;
      case "delete": if(data.get("confirm")!=="yes"){notice="invalid";break;} await service.deleteBoard({boardId:data.get("boardId")});break;
      case "simulate-free": demoSimulatePlan(token,"FREE");break;
      case "simulate-pro": demoSimulatePlan(token,"PRO");break;
      case "reset": if(data.get("confirm")!=="yes"){notice="invalid";break;} demoReset(token);jar.set(demoCookie,"",{path:"/workspace",maxAge:0,httpOnly:true,sameSite:"strict"});break;
      default: notice="invalid";
    }
  } catch { notice="limit"; }
  redirect(`/workspace?notice=${notice}`);
}


export async function updateMember(data:FormData){
 let notice="saved";
 try{const service=await getPrivateMemberService();if(!service)redirect("/account");
 switch(data.get("operation")){
 case "create":await service.createBoard({title:data.get("title")});break;
 case "save":await service.putEntry({boardId:data.get("boardId"),itemId:data.get("itemId"),note:data.get("note")});break;
 case "remove":await service.removeEntry({boardId:data.get("boardId"),itemId:data.get("itemId")});break;
 case "delete":if(data.get("confirm")!=="yes"){notice="invalid";break;}await service.deleteBoard({boardId:data.get("boardId")});break;
 default:notice="invalid";
 }}catch{notice="limit";}
 redirect(`/workspace?notice=${notice}`);
}
export async function signOutMember(){
 if(memberRuntimeConfig()){
   const {auth}=await getMemberAuth();await auth.api.signOut({headers:new Headers(await headers())});
 }
 redirect("/account");
}
