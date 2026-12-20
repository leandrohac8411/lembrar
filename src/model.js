export const pad=n=>String(n).padStart(2,'0');
export const dateKey=(y,m,d)=>y+'-'+pad(m+1)+'-'+pad(d);
export const localDate=(d=new Date())=>dateKey(d.getFullYear(),d.getMonth(),d.getDate());
export const localTime=(d=new Date())=>pad(d.getHours())+':'+pad(d.getMinutes());
export const formatDate=(d,opts)=>new Intl.DateTimeFormat('pt-BR',opts).format(d);
export const cap=s=>s?String(s)[0].toUpperCase()+String(s).slice(1):'';
export const initials=s=>String(s||'').trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'U';
export const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function parts(iso){if(!iso)return {date:'',time:''};const d=new Date(iso);if(!Number.isFinite(d.valueOf()))return {date:'',time:''};return {date:localDate(d),time:localTime(d)};}
export function toIso(date,time){
 if(!date&&!time)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Informe o dia e o horário, ou guarde sem data.');
 const d=new Date(date+'T'+time+':00');if(!Number.isFinite(d.valueOf())||localDate(d)!==date||localTime(d)!==time)throw Error('Data ou horário inválido.');
 return d.toISOString();
}
export function dateLabel(k,today=localDate()){
 if(!k)return 'Sem data';
 const d=new Date(k+'T12:00:00'),next=new Date(today+'T12:00:00');next.setDate(next.getDate()+1);
 const day=formatDate(d,{day:'numeric',month:'short'});
 if(k===today)return 'Hoje, '+day;
 if(k===localDate(next))return 'Amanhã, '+day;
 return cap(formatDate(d,{weekday:'short',day:'numeric',month:'short'}));
}
export function groupTasks(tasks){const g=new Map();[...tasks].sort((a,b)=>(a.scheduled_at||'9999').localeCompare(b.scheduled_at||'9999')).forEach(t=>{const k=parts(t.scheduled_at).date;if(!g.has(k))g.set(k,[]);g.get(k).push(t);});return g;}
