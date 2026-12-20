export const DATE_RE=/^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
export function dateOrNull(v){if(typeof v!=='string'||!DATE_RE.test(v))return null;const dt=new Date(v+'T12:00:00Z');return Number.isNaN(dt.valueOf())||dt.toISOString().slice(0,10)!==v?null:v;}
export function timeOrNull(v){return typeof v==='string'&&TIME_RE.test(v)?v:null;}
export function cleanText(v,max){return typeof v==='string'?v.trim().slice(0,max):'';}
export function validateExtraction(data,mode='extract'){
 if(mode==='schedule')return {date:dateOrNull(data?.date),time:timeOrNull(data?.time),no_date:data?.no_date===true};
 const arr=Array.isArray(data?.tasks)?data.tasks:[];
 return {tasks:arr.slice(0,12).map(t=>({title:cleanText(t.title,200),category:cleanText(t.category,60)||'Pessoal',kind:['task','event','idea'].includes(t.kind)?t.kind:'task',date:dateOrNull(t.date),time:timeOrNull(t.time),assignee:cleanText(t.assignee,80),shared:t.shared===true})).filter(t=>t.title)};
}
export function safePushEndpoint(endpoint){
 try{const u=new URL(endpoint);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com|[a-z0-9-]+\.push\.microsoft\.com)$/.test(u.hostname));}catch{return false;}
}
