import Link from "next/link";
import { memberRuntimeConfig } from "@/lib/member-auth";
import AuthForm from "./auth-form";
export const dynamic="force-dynamic";
export const metadata={title:"Your account - FolioMuse",robots:{index:false,follow:false}};
export default function Account(){const config=memberRuntimeConfig();return <main className="mx-auto max-w-lg space-y-6 px-5 py-14"><Link href="/pricing" className="text-primary text-sm">Membership plans</Link><h1 className="font-display text-4xl font-semibold">Your private research space.</h1><p className="text-muted-foreground">{config?"Create a free account to keep your research notes and boards synchronized. The gallery stays free without signing in.":"Free private accounts are planned. The gallery remains available without signing in."}</p>{config?<>{config.fixture&&<p className="rounded-lg bg-muted p-3 text-sm">Local synthetic test only. Use a .invalid email. No email leaves this computer.</p>}<AuthForm fixture={config.fixture}/></>:<p className="rounded-lg border border-border p-4 text-sm">Account registration is not configured yet. <Link href="/browse" className="text-primary">Browse for free.</Link></p>}</main>}
