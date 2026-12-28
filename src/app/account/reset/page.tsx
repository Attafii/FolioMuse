import Link from "next/link";
import { memberRuntimeConfig } from "@/lib/member-auth";
import ResetForm from "./reset-form";
export const metadata={title:"Reset password - FolioMuse",robots:{index:false,follow:false}};
export default async function ResetPage({searchParams}:{searchParams:Promise<{token?:string}>}){const {token}=await searchParams;return <main className="mx-auto max-w-lg space-y-6 p-6 py-14"><h1 className="font-display text-3xl font-semibold">Reset password</h1>{memberRuntimeConfig()&&typeof token==="string"&&token.length<2048?<ResetForm token={token}/>:<p>Reset link unavailable or invalid.</p>}<Link href="/account" className="text-primary">Return to sign in</Link></main>}
