import type { GalleryItemSummary } from "@/domain/curation/types";

export type RoleTarget={label:string;labels:string[];exact:string[];matched:string;inferred:boolean};
const definitions:{label:string;labels:string[];exact?:string[];pattern:RegExp}[]=[
 {label:"QA",labels:["QA","QA Engineer","Quality Assurance","Quality Assurance Engineer","Software Tester","Test Automation Engineer","Automation Tester","Manual Tester","Test Engineer","SDET"],pattern:/\b(?:qa|quality assurance|software test(?:er|ing)|test engineer|quality engineer|software quality|test automation(?: engineer)?|automation tester|sdet|manual tester)\b/i},
 {label:"Product Designer",labels:["Product Designer","Designer"],exact:["Product Designer"],pattern:/\bproduct design(?:er)?\b/i},
 {label:"UI/UX Designer",labels:["UI/UX Designer","UI UX Designer","Designer"],exact:["UI/UX Designer","UI UX Designer"],pattern:/\bui\s*(?:[/&-]|\s)\s*ux(?: designer)?\b/i},
 {label:"UX Designer",labels:["UX Designer","Designer"],exact:["UX Designer"],pattern:/\bux designer\b/i},
 {label:"UI Designer",labels:["UI Designer","Designer"],exact:["UI Designer"],pattern:/\bui designer\b/i},
 {label:"Full Stack",labels:["Full Stack"],pattern:/\bfull[\s-]*stack\b/i},
 {label:"Frontend",labels:["Frontend"],pattern:/\bfront[\s-]*end\b/i},
 {label:"Backend",labels:["Backend"],pattern:/\bback[\s-]*end\b/i},
 {label:"Mobile",labels:["Mobile"],pattern:/\b(?:mobile(?: developer| engineer)?|ios developer|android developer|flutter developer|react native developer)\b/i},
 {label:"Designer",labels:["Designer"],pattern:/\b(?:designer|design portfolios?)\b/i},
 {label:"DevOps",labels:["DevOps"],pattern:/\b(?:devops|site reliability|sre|cloud engineer|infrastructure engineer)\b/i},
 {label:"AI/ML",labels:["AI/ML"],pattern:/\b(?:ai\s*[/&-]\s*ml|machine learning|artificial intelligence|ai engineer|ml engineer|ai developer|ml developer|ai portfolios?|ml portfolios?)\b/i},
 {label:"Data",labels:["Data"],pattern:/\b(?:data scientist|data analyst|data engineer|data analytics|analytics engineer|data portfolios?)\b/i},
 {label:"Game Dev",labels:["Game Dev"],pattern:/\b(?:game dev(?:eloper)?|game engineer|game portfolios?)\b/i},
 {label:"Security",labels:["Security"],pattern:/\b(?:security(?: engineer| analyst)?|cybersecurity|cyber security)\b/i},
 {label:"Photographer",labels:["Photographer"],pattern:/\bphotograph(?:y|er)\b/i},
 {label:"Architect",labels:["Architect"],pattern:/\barchitect\b/i},
 {label:"Embedded",labels:["Embedded"],pattern:/\bembedded(?: systems)?\b/i},
 {label:"Mechanical Engineer",labels:["Mechanical Engineer"],pattern:/\bmechanical engineer(?:ing)?\b/i},
 {label:"Finance",labels:["Finance"],pattern:/\b(?:finance|fintech)\b/i},
 {label:"Marketer",labels:["Marketer"],pattern:/\bmarket(?:ing|er)\b/i},
];
/** Explicit job language wins over unrelated technologies later in the same request. */
export function resolvePortfolioRole(text:string,allowInference=true):RoleTarget|null{
 let selected:{entry:typeof definitions[number];match:RegExpMatchArray}|null=null;
 for(const entry of definitions){const match=text.match(entry.pattern);if(match&&(!selected||(match.index??0)<(selected.match.index??0))){selected={entry,match};}}
 if(selected){
  const {entry,match}=selected;
  const labels=[...entry.labels];
  // Match uncommon concrete QA titles without exceeding the ten-role public-query contract.
  if(entry.label==="QA"&&!labels.some(label=>label.toLowerCase()===match[0].toLowerCase())&&/engineer|tester/i.test(match[0])){
   labels.splice(labels.length-1,1,match[0]); // keep generic QA and concrete title
  }
  return {label:entry.label,labels,exact:entry.exact??labels,matched:match[0],inferred:false};
 }
 if(!allowInference)return null;
 const inferred:[RegExp,string][]=[
  [/\b(?:react native|flutter|swiftui|android|ios)\b/i,"Mobile"],
  [/\b(?:react|vue|angular|svelte|next\.?js)\b/i,"Frontend"],
  [/\b(?:node\.?js|django|fastapi|spring boot)\b/i,"Backend"],
  [/\b(?:devops|kubernetes|terraform)\b/i,"DevOps"],
  [/\b(?:software developer|software engineer|developer)\b/i,"Developer"],
 ];
 for(const [pattern,label] of inferred){const match=text.match(pattern);if(match)return {label,labels:[label],exact:[label],matched:match[0],inferred:true};}
 return null;
}
function roleEquals(role:string,labels:string[]){return labels.some(label=>label.toLowerCase()===role.trim().toLowerCase());}
export function matchesPortfolioRole(role:string,target:RoleTarget|null):boolean{return !target||roleEquals(role,target.labels);}
export function roleMatchReason(role:string,target:RoleTarget):string{
 return roleEquals(role,target.exact)?`ROLE_MATCH:${role}`:`ROLE_FAMILY_MATCH:${role}`;
}
export function isExactRole(role:string,target:RoleTarget):boolean{return roleEquals(role,target.exact);}
export function relatedRoleLabels(target:RoleTarget):string[]{return target.labels.filter(label=>!roleEquals(label,target.exact));}
export function hasGallerySearchIntent(text:string):boolean{
 return /\b(?:find|show|search|recommend|suggest|look for)\b[\s\S]{0,120}\b(?:portfolios?|references?|examples?)\b/i.test(text)
 ||(/\b(?:what|which) portfolios?\b/i.test(text)&&Boolean(resolvePortfolioRole(text)));
}
export function isRoleOnlyQuery(text:string,target:RoleTarget):boolean{
 const lower=text.toLowerCase().replace(target.matched.toLowerCase(),"").replace(/\b(?:find|show|search|look|for|me|a|an|the|portfolio|portfolios|reference|references|example|examples|developer|engineer|specialist)\b/g,"").replace(/[^a-z0-9]/g,"");
 return lower.length===0;
}
export function isNaturalRoleQuery(text:string,target:RoleTarget):boolean{
 return !target.inferred&&(isRoleOnlyQuery(text,target)||/^\s*(?:find|show|search|recommend|suggest|look for)\b/i.test(text)||/\b(?:with|using|who|specializ(?:e|es|ing)|experience in)\b/i.test(text));
}
/** Defensive dedupe of safe public summaries; no quality-only or revoked/unaccepted records. */
export function uniquePublicPortfolioSummaries(items:GalleryItemSummary[]):GalleryItemSummary[]{
 const ids=new Set<string>(),sources=new Set<string>();
 return items.filter(item=>{
  if(item.status!=="ACCEPTED"||item.complianceStatus!=="PASS"||item.duplicateOfId||!["L2","L3","L4"].includes(item.qualityLevel)||!["DISPLAY","PATTERN_DERIVE","FULL"].includes(item.consentTier)||!item.attribution.creatorName.trim())return false;
  let url:URL;try{url=new URL(item.attribution.sourceUrl);}catch{return false;}
  if(!["https:","http:"].includes(url.protocol)||url.username||url.password)return false;
  url.hash="";url.pathname=url.pathname.replace(/\/+$/,"")||"/";
  const key=url.href;
  if(ids.has(item.id)||sources.has(key))return false;ids.add(item.id);sources.add(key);return true;
 });
}
export interface ResumeMatch {item:GalleryItemSummary;score:number;reasons:string[]}
const escapeRegExp=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
export function matchResumeToSummaries(resumeText:string,items:GalleryItemSummary[],limit:number):ResumeMatch[]{
 const target=resolvePortfolioRole(resumeText);const candidates=uniquePublicPortfolioSummaries(items);
 const ranked:ResumeMatch[]=[];
 for(const item of candidates){
  if(!matchesPortfolioRole(item.creatorRole,target))continue;
  const reasons:string[]=[];
  // Exact role always outranks family-only references; both outrank quality/tags.
  let score=0;
  if(target){const exact=isExactRole(item.creatorRole,target);score+=exact?100:50;reasons.push(roleMatchReason(item.creatorRole,target));}
  const tags=new Set<string>();
  for(const tag of [...item.styleTags,...item.stackTags]){
   const t=tag.trim();if(t.length<2||tags.size>=5||tags.has(t.toLowerCase()))continue;
   if(new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(t)}(?:$|[^a-z0-9])`,"i").test(resumeText)){
    tags.add(t.toLowerCase());reasons.push(`TAG_MATCH:${t}`);
   }
  }
  score+=tags.size*4;if(!score)continue;
  if(item.qualityLevel==="L4"){score+=3;reasons.push("QUALITY:L4");}else if(item.qualityLevel==="L3"){score+=2;reasons.push("QUALITY:L3");}
  ranked.push({item,score,reasons});
 }
 return ranked.sort((a,b)=>b.score-a.score||a.item.id.localeCompare(b.item.id)).slice(0,limit);
}
