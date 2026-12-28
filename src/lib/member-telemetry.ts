import type { Breadcrumb, Event } from "@sentry/nextjs";
const privatePath=/(?:^|\/)\b(?:account|workspace|api\/auth(?:-fixture)?|api\/billing|api\/gallery\/items\/[^/?#]+\/(?:claims|removal-request))(?:\/|\?|#|$)/i;
export function isPrivateTelemetry(value:unknown){return typeof value==="string"&&privatePath.test(value);}
function currentPrivate(){return typeof window!=="undefined"&&isPrivateTelemetry(window.location.pathname);}
export function safeBreadcrumb(b:Breadcrumb):Breadcrumb|null {
 if(currentPrivate()||isPrivateTelemetry(b.message)||Object.values(b.data??{}).some(isPrivateTelemetry))return null;
 // Public breadcrumbs retain only method/status/category; never request payload, query or token.
 const data=b.data?{method:b.data.method,status_code:b.data.status_code}:undefined;
 return {...b,data,message:undefined};
}
export function safeEvent<T extends Event>(event:T):T|null {
 if(currentPrivate()||isPrivateTelemetry(event.transaction)||isPrivateTelemetry(event.request?.url))return null;
 if(event.breadcrumbs?.some(b=>isPrivateTelemetry(b.message)||Object.values(b.data??{}).some(isPrivateTelemetry)))return null;
 if(event.spans?.some(s=>isPrivateTelemetry(s.description)||Object.values(s.data??{}).some(isPrivateTelemetry)))return null;
 if(event.exception?.values?.some(e=>isPrivateTelemetry(e.value)||isPrivateTelemetry(e.stacktrace?.frames?.map(f=>f.filename??"").join(" "))))return null;
 if(event.extra&&Object.values(event.extra).some(isPrivateTelemetry))return null;
 if(event.request){const url=event.request.url?.split(/[?#]/)[0];event.request={url,method:event.request.method};}
 event.user=undefined;event.extra=undefined;
 event.breadcrumbs=event.breadcrumbs?.flatMap(b=>{const safe=safeBreadcrumb(b);return safe?[safe]:[];});
 return event;
}
