"use client";

import Script from "next/script";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

const SITE_KEY = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_RIGHTS_INTAKE_READY === "true" ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY : undefined;
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_RIGHTS_CONTACT_EMAIL;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type WidgetApi = {
  render: (container: HTMLElement, options: {
    sitekey: string; action: string; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
    "unsupported-callback": () => void; "response-field": false;
  }) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
function widgetApi(): WidgetApi | undefined {
  return (window as Window & { turnstile?: WidgetApi }).turnstile;
}

function ContactFallback() {
  return CONTACT_EMAIL && /^[a-z\d._+-]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(CONTACT_EMAIL)
    ? <a className="underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>Contact the FolioMuse rights team</a>
    : <span>If this persists, please try again later. A direct contact is not configured. <a href="/privacy#creator-rights" className="underline underline-offset-4">Creator-rights information</a></span>;
}

type Kind = "claim" | "removal";
type Outcome = { message: string; success: boolean };

function RightsForm({ itemId, kind, widgetReady, widgetFailed }: {
  itemId: string; kind: Kind; widgetReady: boolean; widgetFailed: boolean;
}) {
  const claim = kind === "claim";
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const inFlight = useRef(false);
  const [token, setToken] = useState("");
  const [pending, setPending] = useState(false);
  const [challengeError, setChallengeError] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    const api = widgetApi();
    if (!SITE_KEY || !widgetReady || !api || !container.current) return;
    const fail = () => { setToken(""); setChallengeError(true); };
    let failedRender: ReturnType<typeof setTimeout> | undefined;
    try {
      widget.current = api.render(container.current, {
        sitekey: SITE_KEY,
        action: claim ? "owner-claim" : "removal-request",
        callback: (value) => { setToken(value); setChallengeError(false); },
        "expired-callback": fail,
        "error-callback": fail,
        "unsupported-callback": fail,
        "response-field": false,
      });
    } catch {
      failedRender = setTimeout(fail, 0);
    }
    return () => {
      clearTimeout(failedRender);
      if (widget.current !== null) api.remove(widget.current);
      widget.current = null;
    };
  }, [claim, widgetReady]);

  function resetChallenge() {
    setToken("");
    if (widget.current !== null) {
      try {
        widgetApi()?.reset(widget.current);
        setChallengeError(false);
      } catch {
        setChallengeError(true);
      }
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || inFlight.current) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const body = claim
      ? { itemId, claimantName: String(data.get("claimantName") ?? ""), claimantContact: String(data.get("claimantContact") ?? "") }
      : { itemId, requestedBy: String(data.get("requestedBy") ?? ""), reason: String(data.get("reason") ?? "") };
    inFlight.current = true;
    setPending(true);
    setOutcome(null);
    try {
      const res = await fetch(`/api/gallery/items/${encodeURIComponent(itemId)}/${claim ? "claims" : "removal-request"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-turnstile-token": token },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 202) {
        form.reset();
        setOutcome({ success: true, message: "Thanks. Your request has been submitted privately for human review." });
      } else {
        const message = res.status === 429 ? "Too many requests. Try again later or contact us below."
          : res.status === 403 ? "Verification failed. Complete the new check before retrying."
          : res.status === 503 ? "Online submissions are temporarily unavailable. Your entries are still here. Try again later or contact us below."
          : "Your request could not be submitted. Review your entries and try again.";
        setOutcome({ success: false, message });
      }
    } catch {
      setOutcome({ success: false, message: "Could not confirm submission. Your entries are still here. Try again or contact us below." });
    } finally {
      inFlight.current = false;
      setPending(false);
      resetChallenge();
    }
  }

  const inputStyle = "rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none";
  const unavailable = !SITE_KEY || widgetFailed;
  return (
    <form data-testid={claim ? "owner-claim-form" : "removal-request-form"} onSubmit={submit} className="flex flex-col gap-3">
      <h3 className="font-display text-base font-semibold tracking-tight">{claim ? "Own this portfolio?" : "Request removal"}</h3>
      <label className="flex flex-col gap-1 text-sm text-foreground">
        {claim ? "Your name" : "Your name or role"}
        <input className={inputStyle} name={claim ? "claimantName" : "requestedBy"} required maxLength={200} disabled={pending} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-foreground">
        {claim ? "Contact email or handle" : "Reason"}
        {claim
          ? <input className={inputStyle} name="claimantContact" required maxLength={500} disabled={pending} />
          : <textarea className={inputStyle} name="reason" required maxLength={2000} rows={3} disabled={pending} />}
      </label>
      <div ref={container} />
      {unavailable && <p role="status" className="text-sm">Online verification is unavailable. Please try again later.</p>}
      {!unavailable && challengeError && (
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={resetChallenge}>
          Retry verification
        </Button>
      )}
      {outcome && (
        <p role={outcome.success ? "status" : "alert"} data-testid={claim ? "claim-status" : "removal-status"}
           className={outcome.success ? "text-sm text-success-foreground" : "text-sm text-destructive-foreground"}>
          {outcome.message}
        </p>
      )}
      <Button type="submit" variant="outline" size="sm" className="self-start" disabled={pending || unavailable || !token}>
        {pending ? "Submitting…" : claim ? "Submit owner claim" : "Request removal"}
      </Button>
      {(unavailable || challengeError || outcome?.success === false) && <p className="text-sm"><ContactFallback /></p>}
    </form>
  );
}

export function ClaimRemovalControls({ itemId }: { itemId: string }) {
  const [verify, setVerify] = useState(false);
  const [widgetReady, setWidgetReady] = useState(false);
  const [widgetFailed, setWidgetFailed] = useState(false);
  return (
    <section aria-labelledby={`controls-heading-${itemId}`} data-testid="claim-removal-controls"
             className="grid grid-cols-1 gap-8 border-t border-border pt-6 md:grid-cols-2">
      <h2 id={`controls-heading-${itemId}`} className="sr-only">Owner claim and removal</h2>
      {SITE_KEY && !verify && (
        <div className="space-y-2 md:col-span-2">
          <p className="text-sm">Start Cloudflare verification to submit a private ownership claim or request removal. Only provide information necessary for review; never include passwords or sensitive documents.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setVerify(true)}>Start verification</Button>
        </div>
      )}
      {SITE_KEY && verify && (
        <Script src={SCRIPT_URL} strategy="afterInteractive" onReady={() => setWidgetReady(true)}
                onError={() => setWidgetFailed(true)} />
      )}
      <RightsForm itemId={itemId} kind="claim" widgetReady={widgetReady} widgetFailed={widgetFailed} />
      <RightsForm itemId={itemId} kind="removal" widgetReady={widgetReady} widgetFailed={widgetFailed} />
    </section>
  );
}
