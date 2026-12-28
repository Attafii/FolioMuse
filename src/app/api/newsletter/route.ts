import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
/** Deferred until verified opt-in, deliverability, unsubscribing and retention are reviewed. Existing data unchanged. */
export async function POST():Promise<Response>{return NextResponse.json({error:"newsletter_not_open"},{status:503,headers:{"Cache-Control":"no-store"}});}
export async function GET():Promise<Response>{try{const count=await prisma.newsletter.count({where:{unsubscribedAt:null}});return NextResponse.json({count});}catch{return NextResponse.json({count:0});}}
