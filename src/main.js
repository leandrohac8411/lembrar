import './style.css';
import {createClient} from '@supabase/supabase-js';
import {createIcons, ArrowRight, ArrowUpRight, AudioLines, Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Eye, House, ListChecks, LockKeyhole, LogOut, Menu, Mic, Pencil, Plus, Search, Settings, ShieldCheck, Sparkles, Square, Users, UsersRound, Volume2, X} from 'lucide';
const icons={ArrowRight,ArrowUpRight,AudioLines,Bell,CalendarDays,Check,ChevronLeft,ChevronRight,Eye,House,ListChecks,LockKeyhole,LogOut,Menu,Mic,Pencil,Plus,Search,Settings,ShieldCheck,Sparkles,Square,Users,UsersRound,Volume2,X};
import {localDate,localTime,dateKey,formatDate,cap,initials,normalize,parts,toIso,dateLabel,groupTasks} from './model.js';

const root=document.getElementById('lembrar-reveal');
const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)];
const iconsRefresh=()=>createIcons({icons,attrs:{width:19,height:19,'aria-hidden':'true'}});
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const configured=Boolean(url&&key&&!url.includes('YOUR_PROJECT'));
const db=configured?createClient(url,key):null;
let user=null,profile=null,family=null,members=[],tasks=[],screen='login',filter='all',person='all',selectedDate=localDate(),month=new Date().getMonth(),year=new Date().getFullYear(),queue=[],qi=0,familyCapture=false,editId=null,openingTimer=null,recorder=null,media=null,captureMode=null,recordTimer=null,busy=false,noticeTimer=null,loadSerial=0;
let sound=localStorage.getItem('lembrar-sound')!=='off';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=(s,v)=>{$(s).textContent=v};
const name=()=>profile?.name||user?.user_metadata?.name||user?.email?.split('@')[0]||'';
const first=()=>name().split(/\s+/)[0];
const nameOf=id=>id===user?.id?name():(members.find(x=>x.id===id)?.name||'Família');
function notify(msg,type='error',persist=false){const n=$('#lem-global-notice');n.className='notice global-notice '+type;n.textContent=msg;n.hidden=false;clearTimeout(noticeTimer);if(!persist)noticeTimer=setTimeout(()=>n.hidden=true,6500);}
function loginNotice(msg){const n=$('#lem-login-notice');n.textContent=msg;n.hidden=false;}
function ensureDb(){if(!configured)throw Error('Configure o Supabase seguindo o README.');}
function fail(e){notify(e?.message||'Não foi possível concluir. Tente novamente.');}
function check(result){if(result.error)throw result.error;return result.data;}
async function api(mode,payload){
 ensureDb();const session=(await db.auth.getSession()).data.session;if(!session)throw Error('Sessão expirada. Entre novamente.');
 const r=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({mode,...payload,today:localDate(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'America/Sao_Paulo'})});
 const body=await r.json().catch(()=>({}));if(!r.ok)throw Error(body.error||'Não foi possível acessar o serviço de IA.');return body;
}
function speak(msg){if(sound&&'speechSynthesis'in window){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(msg);u.lang='pt-BR';u.rate=1.05;speechSynthesis.speak(u);}catch{}}}
function setAuth(open){const login=$('[data-screen="login"]'),intro=$('#lem-auth-intro'),form=$('#lem-login');login.classList.toggle('auth-open',open);$('.mobile').classList.toggle('auth-transition',open);intro.inert=open;intro.setAttribute('aria-hidden',String(open));form.inert=!open;form.setAttribute('aria-hidden',String(!open));}
function stopOpening(){clearTimeout(openingTimer);$('#lem-opening').hidden=true;$('.mobile').classList.remove('opening-playing');}
function playOpening(){stopOpening();if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const splash=$('#lem-opening');splash.hidden=false;void splash.offsetWidth;$('.mobile').classList.add('opening-playing');openingTimer=setTimeout(stopOpening,3650);}
function go(v,scroll=true){
 if(v!=='login'&&!user)v='login';
 if(screen==='voice'&&v!=='voice')stopCapture(true);
 screen=v;$$('[data-screen]').forEach(e=>e.hidden=e.dataset.screen!==v);
 $('.appbar').hidden=v==='login';const dock=$('#lem-dock');dock.hidden=['login','voice'].includes(v);$('.header-voice').hidden=v==='voice'||v==='home';
 $('.mobile').classList.toggle('has-dock',!dock.hidden);
 const tabs=$$('.dock-tab');const active=tabs.findIndex(e=>e.dataset.go===v);
 if(active>=0)dock.style.setProperty('--selected',active);
 tabs.forEach((e,i)=>{if(i===active)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current');});
 if(v==='voice')resetVoice();
 if(v==='login'){setAuth(true);playOpening();}
 else{stopOpening();$('.mobile').classList.remove('auth-transition');renderAll();}
 if(scroll)window.scrollTo({top:0,behavior:'instant'});
 iconsRefresh();
}
function ownerOptions(select,chosen=user?.id,shared=true){
 const list=shared&&family?[{id:user.id,name:name()||'Eu'},...members.filter(m=>m.id!==user.id)]:[{id:user?.id||'',name:name()||'Eu'}];
 select.innerHTML=list.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.id===user?.id?'Eu — '+m.name:m.name)+'</option>').join('');
 if(list.some(m=>m.id===chosen))select.value=chosen;
}
function updateNames(){
 if(!user)return;
 text('#lem-greeting','Olá, '+first()+'.');text('#lem-voice-greeting','Fale, '+first()+'.');text('#lem-today-label',cap(formatDate(new Date(),{weekday:'long',day:'numeric',month:'long'})));
 text('#lem-profile-name',name());text('#lem-profile-email',user.email||'');$('#lem-name').value=name();
 const profileAvatar=$('[data-screen="profile"] .avatar');if(profileAvatar)profileAvatar.textContent=initials(name());
 const people=$('[data-screen="family"] .people');people.innerHTML=[{id:user.id,name:name()},...members.filter(x=>x.id!==user.id)].map((m,i)=>'<span class="avatar '+(i?'st':'')+'">'+esc(initials(m.name))+'</span>').join('');
 text('#lem-family-name',family?members.map(x=>x.name.split(' ')[0]).join(' & ')||name():'Seu espaço familiar');
 $('#lem-family-create').hidden=Boolean(family);$('#lem-invite-input').parentElement.hidden=Boolean(family);$('#lem-invite-box').hidden=!family;
 if(family)text('#lem-invite-code',family.invite_code);
 const f=$('#lem-family-filter');f.innerHTML=[{id:'all',name:'Todos'},...members].map(m=>'<button class="chip cursor-interaction '+(person===m.id?'on':'')+'" data-person="'+esc(m.id)+'">'+esc(m.id==='all'?'Todos':m.name.split(' ')[0])+'</button>').join('');
 $('#lem-family-add').disabled=!family;
}
function item(t){
 const p=parts(t.scheduled_at);const color=({'Funny Bee':'orange','IPEDF':'blue','BJJ Core':'purple'})[t.category]||'';
 const kind=t.kind==='event'?'Compromisso':t.kind==='idea'?'Ideia':'';
 return '<div class="task '+(t.done?'complete':'')+'"><button class="check cursor-interaction" data-check="'+esc(t.id)+'" aria-label="'+(t.done?'Reabrir':'Concluir')+' tarefa" aria-pressed="'+t.done+'">'+(t.done?'<i data-lucide="check"></i>':'')+'</button><div class="task-info"><button class="task-title cursor-interaction" data-edit="'+esc(t.id)+'">'+esc(t.title)+'</button><div class="task-meta"><span class="dot '+color+'"></span>'+esc(t.category)+(kind?' · '+kind:'')+(t.family_id?' · '+esc(nameOf(t.assigned_to)):'')+(itemsOf(t).length?'<span class="item-count"><i data-lucide="list-checks"></i>'+itemsOf(t).filter(i=>i.done).length+'/'+itemsOf(t).length+'</span>':'')+'</div></div><span class="time">'+esc(p.time||'Sem data')+'</span></div>';
}
function list(id,arr){$(id).innerHTML=arr.length?arr.map(item).join(''):'<div class="empty">Nenhuma tarefa por aqui.</div>';}
function grouped(arr){const g=groupTasks(arr);$('#lem-all-tasks').innerHTML=arr.length?[...g].map(([d,rows])=>'<div class="group-title"><span>'+esc(dateLabel(d))+'</span><span>'+rows.length+'</span></div>'+rows.map(item).join('')).join(''):'<div class="empty">Nenhuma tarefa por aqui.</div>';}
function renderCalendar(){
 const d=new Date(year,month,1),offset=d.getDay(),length=new Date(year,month+1,0).getDate();
 text('#lem-month',cap(formatDate(d,{month:'long',year:'numeric'})));
 const eventDates=new Set(tasks.filter(t=>!t.done&&t.scheduled_at).map(t=>parts(t.scheduled_at).date));
 let h=['D','S','T','Q','Q','S','S'].map(x=>'<span>'+x+'</span>').join('')+'<span></span>'.repeat(offset);
 for(let i=1;i<=length;i++){const k=dateKey(year,month,i);h+='<button class="cursor-interaction '+(k===selectedDate?'selected ':'')+(eventDates.has(k)?'event':'')+'" data-day="'+k+'" aria-label="'+k+'">'+i+'</button>'}
 $('#lem-days').innerHTML=h;const arr=tasks.filter(t=>parts(t.scheduled_at).date===selectedDate).sort((a,b)=>a.scheduled_at.localeCompare(b.scheduled_at));
 text('#lem-agenda-day',cap(formatDate(new Date(selectedDate+'T12:00:00'),{weekday:'long',day:'numeric'})));text('#lem-agenda-count',arr.length+' tarefas');list('#lem-agenda-tasks',arr);
}
function renderAll(){
 if(!user)return;
 updateNames();
 const today=localDate(),mine=tasks.filter(t=>t.assigned_to===user.id),due=mine.filter(t=>!t.done&&parts(t.scheduled_at).date===today);
 text('#lem-today-count',due.length);text('#lem-pending',mine.filter(t=>!t.done).length);text('#lem-done',mine.filter(t=>t.done).length);list('#lem-home-tasks',due);
 const q=normalize($('#lem-search').value);
 const arr=tasks.filter(t=>(filter==='all'||filter==='pending'&&!t.done||filter==='done'&&t.done||filter==='ideas'&&!t.scheduled_at)&&normalize(t.title+' '+t.category).includes(q));
 text('#lem-task-sub',arr.length+(arr.length===1?' tarefa':' tarefas'));grouped(arr);
 const shared=tasks.filter(t=>t.family_id&&(person==='all'||t.assigned_to===person));text('#lem-family-count',shared.length+' tarefas');list('#lem-family-tasks',shared);
 renderCalendar();if($('#lem-view').open)renderView();iconsRefresh();
}
async function reload(){
 if(!user||!db)return;
 const seq=++loadSerial,uid=user.id;
 const [p,m,t]=await Promise.all([db.from('profiles').select('id,name').eq('id',uid).maybeSingle(),db.from('family_members').select('family_id').eq('user_id',uid).maybeSingle(),db.from('tasks').select('*').order('scheduled_at',{ascending:true,nullsFirst:false})]);
 if(seq!==loadSerial||uid!==user?.id)return;
 profile=check(p);const membership=check(m);tasks=check(t)||[];
 if(!profile){const initial=name()||'Pessoa';profile=check(await db.from('profiles').insert({id:uid,name:initial}).select().single());}
 if(membership){const f=check(await db.from('families').select('*').eq('id',membership.family_id).single());const ms=check(await db.from('family_members').select('user_id').eq('family_id',f.id));const ps=check(await db.from('profiles').select('id,name').in('id',ms.map(x=>x.user_id)));family=f;members=ps||[];}else{family=null;members=[];person='all';}
 if(seq!==loadSerial||uid!==user?.id)return;renderAll();
}
async function onSession(session,event){
 if(!session?.user){clearPrivateData();if(screen!=='login')go('login');return;}
 const changed=user?.id!==session.user.id;user=session.user;
 if(changed||event==='PASSWORD_RECOVERY'){
  try{await reload();go(event==='PASSWORD_RECOVERY'?'profile':new URLSearchParams(location.search).get('view')==='tasks'?'tasks':'home');if(event!=='PASSWORD_RECOVERY')askName();if(event==='PASSWORD_RECOVERY'){$('#lem-security').hidden=false;notify('Defina uma nova senha abaixo.','success',true);$('#lem-new-pass').focus();}await syncPushState();}catch(e){fail(e);go('home');}
 }
}
function clearPrivateData(){user=null;profile=null;family=null;members=[];tasks=[];queue=[];loadSerial++;['#lem-home-tasks','#lem-all-tasks','#lem-family-tasks','#lem-agenda-tasks','#lem-family-filter'].forEach(id=>$(id).replaceChildren());['#lem-transcript','#lem-review-title-input','#lem-follow-text','#lem-edit-title','#lem-edit-category','#lem-item-input','#lem-name','#lem-new-pass','#lem-invite-input'].forEach(id=>$(id).value='');$('#lem-invite-code').textContent='';if($('#lem-edit').open)$('#lem-edit').close();if($('#lem-view').open)$('#lem-view').close();viewId=null;if($('#lem-welcome').open)$('#lem-welcome').close();}
// Accounts created without a name get the e-mail prefix; ask once and remember it in the account metadata.
function askName(){if(!user||user.user_metadata?.name)return;const d=$('#lem-welcome');$('#lem-welcome-name').value='';if(!d.open)d.showModal();iconsRefresh();$('#lem-welcome-name').focus();}
async function saveName(n){check(await db.from('profiles').update({name:n}).eq('id',user.id));check(await db.auth.updateUser({data:{name:n}}));await reload();}
async function signOut(all=false){
 if(!db)return;
 try{await disablePush();}catch{try{const reg=await navigator.serviceWorker.getRegistration();await(await reg?.pushManager.getSubscription())?.unsubscribe()}catch{}}
 try{const {error}=await db.auth.signOut({scope:all?'global':'local'});if(error)throw error;}catch(e){fail(e);return;}
 clearPrivateData();go('login');
}
function resetVoice(){queue=[];qi=0;$('#lem-voice-stage').hidden=false;$('#lem-review').hidden=true;$('#lem-saved').hidden=true;$('#lem-transcript').value='';text('#lem-rec-status','Toque para gravar');$('#lem-rec').innerHTML='<i data-lucide="mic"></i>';$('#lem-voice-stage').classList.remove('recording');iconsRefresh();}
function setBusy(v){busy=v;['#lem-analyze','#lem-manual','#lem-next','#lem-later','#lem-follow-send','#lem-follow-voice','#lem-rec'].forEach(id=>$(id).disabled=v); }
function asBase64(blob){return new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(String(fr.result).split(',')[1]);fr.onerror=reject;fr.readAsDataURL(blob);});}
function stopCapture(cancel=false){if(recorder&&recorder.state!=='inactive'){recorder._cancel=cancel;recorder.stop();}clearTimeout(recordTimer);}
// Recording feedback: a panel with a live level meter, elapsed time and a large stop button.
function startMeter(stream,onLevel){
 try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return()=>{};const ctx=new AC();ctx.resume?.().catch(()=>{});const an=ctx.createAnalyser();an.fftSize=512;ctx.createMediaStreamSource(stream).connect(an);const data=new Uint8Array(an.fftSize);let raf=0;
  const tick=()=>{an.getByteTimeDomainData(data);let sum=0;for(let i=0;i<data.length;i++){const x=(data[i]-128)/128;sum+=x*x;}onLevel(Math.min(1,Math.sqrt(sum/data.length)*5));raf=requestAnimationFrame(tick);};tick();
  return()=>{cancelAnimationFrame(raf);ctx.close?.().catch(()=>{});};
 }catch{return()=>{};}
}
function recPanel(panel,onStop){
 const n=28;panel.innerHTML='<div class="rec-head"><span class="rec-dot" aria-hidden="true"></span><span>Gravando</span><span class="rec-time">0:00 / 1:00</span></div><div class="rec-wave" aria-hidden="true">'+'<i></i>'.repeat(n)+'</div><button type="button" class="rec-stop cursor-interaction"><i data-lucide="square"></i>Parar gravação</button>';
 panel.hidden=false;panel.classList.remove('metered');panel.querySelector('.rec-stop').onclick=onStop;iconsRefresh();
 const bars=[...panel.querySelectorAll('.rec-wave i')];bars.forEach((b,i)=>b.style.setProperty('--d',(-(i%7)*.14)+'s'));
 const hist=Array(n).fill(0),t0=Date.now(),time=panel.querySelector('.rec-time');let frame=0;
 const timer=setInterval(()=>{const sec=Math.min(60,Math.floor((Date.now()-t0)/1000));time.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')+' / 1:00';},250);
 return{level(v){if(++frame%3)return;hist.shift();hist.push(v);if(v>.02)panel.classList.add('metered');bars.forEach((b,i)=>b.style.setProperty('--lvl',(.12+hist[i]*.88).toFixed(3)));},
  stop(){clearInterval(timer);panel.hidden=true;panel.classList.remove('metered');panel.replaceChildren();}};
}
async function capture(mode){
 if(recorder&&recorder.state==='recording'){stopCapture();return;}
 if(busy)return;
 if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){notify('Microfone indisponível. Use o texto ou acesse por HTTPS.');return;}
 try{
  const captureUser=user?.id;media=await navigator.mediaDevices.getUserMedia({audio:true});if(screen!=='voice'||user?.id!==captureUser){media.getTracks().forEach(t=>t.stop());media=null;return;}captureMode=mode;
  const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'].find(x=>MediaRecorder.isTypeSupported(x));
  const r=new MediaRecorder(media,mime?{mimeType:mime,audioBitsPerSecond:64000}:{audioBitsPerSecond:64000});recorder=r;const chunks=[];let ui=null,stopMeter=()=>{};
  r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  r.onerror=()=>{stopCapture(true);notify('Não foi possível gravar áudio.');};
  r.onstop=async()=>{clearTimeout(recordTimer);ui?.stop();stopMeter();$('#lem-follow-voice').hidden=false;media?.getTracks().forEach(t=>t.stop());media=null;recorder=null;$('#lem-voice-stage').classList.remove('recording');$('#lem-rec').innerHTML='<i data-lucide="mic"></i>';$('#lem-follow-voice').innerHTML='<i data-lucide="mic"></i> Responder por voz';iconsRefresh();
   if(r._cancel||screen!=='voice'||user?.id!==captureUser)return;
   const blob=new Blob(chunks,{type:r.mimeType||mime||'audio/webm'});
   if(blob.size>2800000){notify('Áudio muito grande. Grave uma mensagem menor.');return;}
   if(blob.size<64){notify('Não houve áudio suficiente.');return;}
   setBusy(true);text('#lem-rec-status','Transcrevendo…');
   try{const result=await api('transcribe',{audio:await asBase64(blob),mime:blob.type});if(!result.text)throw Error('Não consegui reconhecer a fala.');if(screen!=='voice'||user?.id!==captureUser)return;
    if(mode==='follow'){ $('#lem-follow-text').value=result.text;await interpretSchedule(result.text); }
    else{$('#lem-transcript').value=result.text;text('#lem-rec-status','Transcrição pronta');}
   }catch(e){fail(e);text('#lem-rec-status','Toque para gravar');}
   finally{setBusy(false);iconsRefresh();}
  };
  r.start();recordTimer=setTimeout(()=>stopCapture(),60000);ui=recPanel(mode==='follow'?$('#lem-follow-rec'):$('#lem-voice-rec'),()=>stopCapture());stopMeter=startMeter(media,v=>ui.level(v));if(mode==='follow')$('#lem-follow-voice').hidden=true;$('#lem-voice-stage').classList.add('recording');text('#lem-rec-status','Ouvindo… toque para finalizar');$('#lem-rec').innerHTML='<i data-lucide="square"></i>';$('#lem-follow-voice').innerHTML='<i data-lucide="square"></i> Finalizar resposta';iconsRefresh();
 }catch(e){media?.getTracks().forEach(t=>t.stop());media=null;notify('Não foi possível acessar o microfone. Verifique a permissão no navegador.');}
}
function review(){
 const q=queue[qi];if(!q)return;
 $('#lem-review-step').textContent='Tarefa '+(qi+1)+' de '+queue.length;
 text('#lem-review-task',q.title);$('#lem-review-title-input').value=q.title;$('#lem-date').value=q.date||'';$('#lem-time').value=q.time||'';$('#lem-category').value=q.category||'Pessoal';$('#lem-kind').value=q.kind||'task';$('#lem-follow-text').value='';
 const suggested=family&&q.assignee?members.find(m=>normalize(m.name).includes(normalize(q.assignee))):null;
 const share=Boolean(family&&(familyCapture||q.shared||suggested?.id&&suggested.id!==user.id));
 $('#lem-share').checked=share;$('#lem-share').disabled=!family;ownerOptions($('#lem-owner'),suggested?.id||user.id,share);
 const missingDate=!q.date,missingTime=!q.time;const question=missingDate&&missingTime?'Qual dia e horário você quer iniciar?':missingDate?'Qual dia você quer iniciar?':missingTime?'Qual horário você quer iniciar?':'Confira o dia e horário informados.';
 text('#lem-question',question);text('#lem-review-title',missingDate||missingTime?'Quando vamos fazer?':'Confirmar tarefa');if(missingDate||missingTime)speak(question);
}
function startReview(items){queue=items;qi=0;$('#lem-voice-stage').hidden=true;$('#lem-review').hidden=false;review();}
async function analyze(){const raw=$('#lem-transcript').value.trim();if(!raw){$('#lem-transcript').focus();return;}setBusy(true);try{const o=await api('extract',{text:raw});if(!o.tasks?.length)throw Error('Não encontrei tarefas. Tente escrever uma ação mais específica.');startReview(o.tasks);}catch(e){fail(e);}finally{setBusy(false);}}
function manual(){const t=$('#lem-transcript').value.trim();if(!t){$('#lem-transcript').focus();return;}startReview([{title:t.slice(0,200),category:'Pessoal',kind:'task',date:null,time:null,shared:familyCapture}]);}
async function interpretSchedule(value){if(!value.trim())return;const r=await api('schedule',{text:value});if(r.no_date){$('#lem-date').value='';$('#lem-time').value='';notify('Use Guardar sem data para confirmar.','success');return;}if(r.date)$('#lem-date').value=r.date;if(r.time)$('#lem-time').value=r.time;if(!r.date&&!r.time)notify('Não identifiquei dia ou horário. Você pode escolher nos campos.');else{const msg=(!$('#lem-date').value?'Qual dia?':!$('#lem-time').value?'Qual horário?':'Tudo certo, confirme abaixo.');text('#lem-question',msg);speak(msg);}}
async function save(later){
 const title=$('#lem-review-title-input').value.trim(),category=$('#lem-category').value.trim()||'Pessoal',shared=Boolean(family&&$('#lem-share').checked);
 if(!title){$('#lem-review-title-input').focus();return;}
 let scheduled_at;try{scheduled_at=later?null:toIso($('#lem-date').value,$('#lem-time').value);if(!later&&!scheduled_at)throw Error('Informe dia e horário ou guarde sem data.');}catch(e){fail(e);return;}
 setBusy(true);
 try{check(await db.from('tasks').insert({created_by:user.id,assigned_to:shared?$('#lem-owner').value:user.id,family_id:shared?family.id:null,title,category,kind:$('#lem-kind').value,scheduled_at}));
   qi++;if(qi<queue.length)review();else{$('#lem-review').hidden=true;$('#lem-saved').hidden=false;familyCapture=false;speak('Tudo anotado!');}await reload();
 }catch(e){fail(e)}finally{setBusy(false)}
}
function openEdit(id){const t=tasks.find(x=>x.id===id);if(!t)return;editId=id;const p=parts(t.scheduled_at);$('#lem-edit-title').value=t.title;$('#lem-edit-category').value=t.category;editError();$('#lem-edit-date').value=p.date;$('#lem-edit-time').value=p.time;ownerOptions($('#lem-edit-owner'),t.assigned_to,Boolean(t.family_id));$('#lem-edit-owner').disabled=!t.family_id;$('#lem-edit').showModal();}
async function updateTask(id,changes){check(await db.from('tasks').update(changes).eq('id',id));await reload();}
async function familyAction(action,args={}){try{check(await db.rpc(action,args));await reload();notify('Espaço familiar atualizado.','success');}catch(e){fail(e);}}
function switchState(id,on){const b=$(id);b.setAttribute('aria-pressed',String(on));b.querySelector('.switch').classList.toggle('off',!on);}
const pushSupported=()=>typeof Notification!=='undefined'&&'serviceWorker'in navigator&&'PushManager'in window;
const vapidKey=import.meta.env.VITE_VAPID_PUBLIC_KEY;
function b64url(v){let s=v.replace(/-/g,'+').replace(/_/g,'/');s+='='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function syncPushState(){let on=false;if(pushSupported()){try{const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();if(sub&&user&&db){const {data}=await db.from('push_subscriptions').select('id').eq('user_id',user.id).eq('endpoint',sub.endpoint).maybeSingle();on=Boolean(data)&&Notification.permission==='granted';}}catch{}}switchState('#lem-alert-toggle',on);switchState('#lem-sound-toggle',sound);}
async function enablePush(){
 if(!pushSupported())throw Error('Notificações indisponíveis. No iPhone, instale o Lembrar na tela de início e abra por lá.');
 if(!vapidKey)throw Error('Configure a chave VAPID para ativar notificações.');
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Permissão de notificações não concedida.');
 const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64url(vapidKey)});
 check(await db.from('push_subscriptions').upsert({user_id:user.id,endpoint:sub.endpoint,subscription:sub.toJSON()},{onConflict:'endpoint'}));switchState('#lem-alert-toggle',true);notify('Notificações ativadas neste aparelho.','success');
}
async function disablePush(){if(!pushSupported())return;const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();if(sub){if(db&&user)check(await db.from('push_subscriptions').delete().eq('endpoint',sub.endpoint).eq('user_id',user.id));await sub.unsubscribe();}switchState('#lem-alert-toggle',false);}
root.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.go){if(b.dataset.go==='login'&&user){await signOut();return;}familyCapture=false;go(b.dataset.go);return;}
 if(b.dataset.check){const t=tasks.find(t=>t.id===b.dataset.check);if(t)try{await updateTask(t.id,{done:!t.done})}catch(e){fail(e)}return;}
 if(b.dataset.edit){openView(b.dataset.edit);return;}
 if(b.dataset.filter){filter=b.dataset.filter;$$('[data-filter]').forEach(x=>x.classList.toggle('on',x===b));renderAll();}
 if(b.dataset.person){person=b.dataset.person;renderAll();}
 if(b.dataset.day){selectedDate=b.dataset.day;renderCalendar();iconsRefresh();}
});
$('#lem-auth-enter').onclick=()=>setAuth(true);
$('#lem-login').addEventListener('submit',async e=>{e.preventDefault();const submit=e.currentTarget.querySelector('[type=submit]');submit.disabled=true;$('#lem-login-notice').hidden=true;try{ensureDb();const {error}=await db.auth.signInWithPassword({email:$('#lem-email').value.trim(),password:$('#lem-password').value});if(error)throw Error('E-mail ou senha inválidos, ou conta ainda não liberada.');$('#lem-password').value='';}catch(e){loginNotice(e.message)}finally{submit.disabled=false;}});
$('#lem-eye').onclick=()=>{const x=$('#lem-password');x.type=x.type==='password'?'text':'password';$('#lem-eye').setAttribute('aria-label',x.type==='text'?'Ocultar senha':'Mostrar senha')};
$('#lem-forgot').onclick=async()=>{try{ensureDb();const email=$('#lem-email').value.trim();if(!email)throw Error('Informe o seu e-mail.');check(await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'}));loginNotice('Se o e-mail estiver cadastrado, você receberá o link de recuperação.');}catch(e){loginNotice(e.message);}};
$('#lem-search-toggle').onclick=()=>{const row=$('#lem-search-row');row.hidden=!row.hidden;if(!row.hidden)$('#lem-search').focus();else{$('#lem-search').value='';renderAll();}};
$('#lem-search').addEventListener('input',renderAll);
$('#lem-rec').onclick=()=>capture('initial');$('#lem-analyze').onclick=analyze;$('#lem-manual').onclick=manual;
$('#lem-follow-voice').onclick=()=>capture('follow');$('#lem-follow-send').onclick=async()=>{if(busy)return;setBusy(true);try{await interpretSchedule($('#lem-follow-text').value)}catch(e){fail(e)}finally{setBusy(false)}};
$('#lem-share').onchange=()=>ownerOptions($('#lem-owner'),user.id,$('#lem-share').checked);
$('#lem-next').onclick=()=>save(false);$('#lem-later').onclick=()=>save(true);
$('#lem-prevmonth').onclick=()=>{month--;if(month<0){month=11;year--}selectedDate=dateKey(year,month,1);renderCalendar();iconsRefresh()};
$('#lem-nextmonth').onclick=()=>{month++;if(month>11){month=0;year++}selectedDate=dateKey(year,month,1);renderCalendar();iconsRefresh()};
$('#lem-family-add').onclick=()=>{familyCapture=true;go('voice')};
$('#lem-family-create').onclick=()=>familyAction('create_family');
$('#lem-family-join').onclick=()=>{const code=$('#lem-invite-input').value.trim();if(code)familyAction('join_family',{p_code:code})};
$('#lem-rotate-invite').onclick=()=>familyAction('rotate_family_invite');
$('#lem-copy-invite').onclick=async()=>{try{await navigator.clipboard.writeText(family.invite_code);notify('Código copiado.','success');}catch(e){fail(e)}};
$('#lem-edit-cancel').onclick=()=>$('#lem-edit').close();
// Errors while the edit dialog is open must show inside it: the page notice sits behind the modal.
function editError(e){const n=$('#lem-edit-error');if(!e){n.hidden=true;n.textContent='';return;}let m=e?.message||'Não foi possível salvar. Tente novamente.';if(/notes/.test(m)&&/does not exist|schema cache/i.test(m))m='Os detalhes ainda não estão disponíveis: falta rodar o 003_task_notes.sql no Supabase.';n.textContent=m;n.hidden=false;}
// Dictation for task items: each recording is transcribed with the same voice API and becomes one item.
let dictRec=null;
function dictateLabel(t,icon='mic'){const b=$('#lem-view-dictate');b.innerHTML='<i data-lucide="'+icon+'"></i>';b.setAttribute('aria-label',t);iconsRefresh();}
function stopDictation(cancel=false){if(dictRec&&dictRec.state!=='inactive'){dictRec._cancel=cancel;dictRec.stop();}}
function dictMsg(m=''){const n=$('#lem-view-msg');n.textContent=m;n.hidden=!m;}
async function dictate(){
 dictMsg();
 if(dictRec&&dictRec.state==='recording'){stopDictation();return;}
 if(dictRec)return;
 if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){dictMsg('Microfone indisponível. Digite o item.');return;}
 let stream;
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true});}catch{dictMsg('Não foi possível acessar o microfone. Verifique a permissão no navegador.');return;}
 if(!$('#lem-view').open){stream.getTracks().forEach(t=>t.stop());return;}
 const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'].find(x=>MediaRecorder.isTypeSupported(x));
 const r=new MediaRecorder(stream,mime?{mimeType:mime,audioBitsPerSecond:64000}:{audioBitsPerSecond:64000});dictRec=r;const chunks=[];const editing=viewId;
 const limit=setTimeout(()=>stopDictation(),60000);let ui=null,stopMeter=()=>{};
 r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 r.onstop=async()=>{clearTimeout(limit);ui?.stop();stopMeter();$('#lem-view-dictate').hidden=false;stream.getTracks().forEach(t=>t.stop());
  if(r._cancel||!$('#lem-view').open||viewId!==editing){dictRec=null;dictateLabel('Adicionar item por voz');return;}
  const blob=new Blob(chunks,{type:r.mimeType||mime||'audio/webm'});
  if(blob.size<64||blob.size>2800000){dictRec=null;dictateLabel('Adicionar item por voz');dictMsg(blob.size<64?'Não houve áudio suficiente.':'Áudio muito grande. Grave uma mensagem menor.');return;}
  dictateLabel('Transcrevendo…','audio-lines');dictMsg();$('#lem-view-dictate').disabled=true;
  try{const out=await api('transcribe',{audio:await asBase64(blob),mime:blob.type});if(!out.text)throw Error('Não consegui reconhecer a fala.');
   if($('#lem-view').open&&viewId===editing)await addItem(out.text);
  }catch(e){dictMsg(e?.message||'Não foi possível transcrever. Tente novamente.')}
  finally{dictRec=null;$('#lem-view-dictate').disabled=false;dictateLabel('Adicionar item por voz');}
 };
 r.start();$('#lem-view-dictate').hidden=true;ui=recPanel($('#lem-view-rec'),()=>stopDictation());stopMeter=startMeter(stream,v=>ui.level(v));
}

// Task view: read the task, tick its items, add items by text or voice, then edit or complete it.
let viewId=null;
function itemsOf(t){return Array.isArray(t?.items)?t.items.filter(i=>i&&typeof i.text==='string'&&i.text.trim()):[];}
function friendly(e){const m=e?.message||'Não foi possível salvar. Tente novamente.';if(/items/.test(m)&&/does not exist|schema cache/i.test(m))return 'Os itens ainda não estão disponíveis: falta rodar o 004_task_items.sql no Supabase.';return m;}
function renderView(){
 const t=tasks.find(x=>x.id===viewId);if(!t){if($('#lem-view').open)$('#lem-view').close();return;}
 const p=parts(t.scheduled_at),kind=t.kind==='event'?'Compromisso':t.kind==='idea'?'Ideia':'Tarefa';
 $('#lem-view-tags').innerHTML='<span>'+esc(t.category)+'</span><span>'+kind+'</span>'+(t.done?'<span class="tag-done">Concluída</span>':'');
 text('#lem-view-title',t.title);
 const when=p.date?dateLabel(p.date)+' às '+p.time:'Sem data';$('#lem-view-when').textContent=when+(t.family_id?'. Responsável: '+nameOf(t.assigned_to):'');
 const its=itemsOf(t);text('#lem-view-count',its.length?its.filter(i=>i.done).length+' de '+its.length+' feitos':'');
 $('#lem-view-items').innerHTML=its.length?its.map((it,i)=>'<li class="'+(it.done?'done':'')+'"><button type="button" class="item-check cursor-interaction" data-item-toggle="'+i+'" aria-pressed="'+Boolean(it.done)+'" aria-label="'+(it.done?'Desmarcar':'Marcar como feito')+': '+esc(it.text)+'">'+(it.done?'<i data-lucide="check"></i>':'')+'</button><span class="item-text">'+esc(it.text)+'</span><button type="button" class="item-del cursor-interaction" data-item-del="'+i+'" aria-label="Remover item: '+esc(it.text)+'"><i data-lucide="x"></i></button></li>').join(''):'<li class="item-empty">Nenhum item ainda. Adicione o que precisa ser feito, por texto ou voz.</li>';
 $('#lem-view-done').textContent=t.done?'Reabrir tarefa':'Concluir tarefa';
 iconsRefresh();
}
function openView(id){if(!tasks.some(x=>x.id===id))return;viewId=id;dictMsg();$('#lem-item-input').value='';renderView();if(!$('#lem-view').open)$('#lem-view').showModal();}
async function saveItems(next){
 const t=tasks.find(x=>x.id===viewId);if(!t)return false;const prev=t.items;t.items=next;renderView();
 try{check(await db.from('tasks').update({items:next}).eq('id',t.id));}catch(e){t.items=prev;renderView();dictMsg(friendly(e));return false;}
 reload().catch(()=>{});return true;
}
async function addItem(raw){
 const value=String(raw||'').replace(/\s+/g,' ').trim().slice(0,300);if(!value)return false;
 const t=tasks.find(x=>x.id===viewId);if(!t)return false;const its=itemsOf(t);
 if(its.length>=50){dictMsg('Limite de 50 itens por tarefa.');return false;}
 dictMsg();return saveItems([...its,{text:value,done:false}]);
}
$('#lem-view-items').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;const t=tasks.find(x=>x.id===viewId);if(!t)return;const its=itemsOf(t);
 if(b.dataset.itemToggle!==undefined){const i=+b.dataset.itemToggle;if(its[i])await saveItems(its.map((x,k)=>k===i?{...x,done:!x.done}:x));}
 if(b.dataset.itemDel!==undefined){const i=+b.dataset.itemDel;if(its[i])await saveItems(its.filter((_,k)=>k!==i));}
});
$('#lem-item-form').addEventListener('submit',async e=>{e.preventDefault();const box=$('#lem-item-input');const v=box.value;if(!v.trim()){box.focus();return;}box.value='';if(!await addItem(v))box.value=v;box.focus();});
$('#lem-view-close').onclick=()=>$('#lem-view').close();
$('#lem-view-edit').onclick=()=>{const id=viewId;$('#lem-view').close();openEdit(id);};
$('#lem-view-done').onclick=async()=>{const t=tasks.find(x=>x.id===viewId);if(!t)return;try{await updateTask(t.id,{done:!t.done});renderView();}catch(e){dictMsg(friendly(e));}};
$('#lem-view-dictate').onclick=dictate;
$('#lem-view').addEventListener('close',()=>stopDictation(true));
$('#lem-view').addEventListener('click',e=>{if(e.target===$('#lem-view'))$('#lem-view').close();});

$('#lem-edit-form').addEventListener('submit',async e=>{e.preventDefault();try{const title=$('#lem-edit-title').value.trim();if(!title)throw Error('Informe um título.');const changes={title,category:$('#lem-edit-category').value.trim()||'Pessoal',scheduled_at:toIso($('#lem-edit-date').value,$('#lem-edit-time').value),assigned_to:$('#lem-edit-owner').value};await updateTask(editId,changes);$('#lem-edit').close();openView(editId);}catch(e){editError(e)}});
$('#lem-edit-delete').onclick=async()=>{if(!confirm('Excluir definitivamente esta tarefa?'))return;try{check(await db.from('tasks').delete().eq('id',editId));$('#lem-edit').close();await reload();}catch(e){editError(e)}};
$('#lem-welcome-form').addEventListener('submit',async e=>{e.preventDefault();const submit=e.currentTarget.querySelector('[type=submit]');try{const n=$('#lem-welcome-name').value.trim();if(!n)throw Error('Informe seu nome.');submit.disabled=true;await saveName(n);$('#lem-welcome').close();notify('Prazer, '+n.split(/\s+/)[0]+'!','success');}catch(e){fail(e)}finally{submit.disabled=false}});
$('#lem-secure').onclick=()=>$('#lem-security').hidden=!$('#lem-security').hidden;
$('#lem-save-name').onclick=async()=>{try{const n=$('#lem-name').value.trim();if(!n)throw Error('Informe seu nome.');await saveName(n);notify('Nome salvo.','success');}catch(e){fail(e)}};
$('#lem-change-pass').onclick=async()=>{try{const password=$('#lem-new-pass').value;if(password.length<8)throw Error('Use pelo menos 8 caracteres.');check(await db.auth.updateUser({password}));$('#lem-new-pass').value='';notify('Senha atualizada.','success');}catch(e){fail(e)}};
$('#lem-signout-all').onclick=()=>{if(confirm('Encerrar as sessões de todos os aparelhos?'))signOut(true)};
$('#lem-alert-toggle').onclick=async()=>{try{if($('#lem-alert-toggle').getAttribute('aria-pressed')==='true'){await disablePush();notify('Notificações desativadas.','success')}else await enablePush();}catch(e){fail(e)}};
$('#lem-sound-toggle').onclick=()=>{sound=!sound;localStorage.setItem('lembrar-sound',sound?'on':'off');switchState('#lem-sound-toggle',sound);};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)reload().catch(fail);});
setInterval(()=>{if(user&&!document.hidden)reload().catch(()=>{});},45000);
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
go('login',false);
if(configured){db.auth.onAuthStateChange((event,session)=>{setTimeout(()=>onSession(session,event),0);});}
else{loginNotice('Configure o Supabase usando as instruções do README.');}
