import {createClient} from '@supabase/supabase-js';
import webpush from 'web-push';
import {timingSafeEqual} from 'node:crypto';
import {safePushEndpoint} from '../server/validation.js';
function equalSecret(a,b){if(!a||!b)return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método inválido'});
 if(!equalSecret(req.headers.authorization,'Bearer '+(process.env.CRON_SECRET||''))||!process.env.CRON_SECRET||process.env.CRON_SECRET.length<24)return res.status(401).json({error:'Não autorizado'});
 const {SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,VAPID_SUBJECT,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY||!VAPID_SUBJECT||!VAPID_PUBLIC_KEY||!VAPID_PRIVATE_KEY)return res.status(503).json({error:'Notificações não configuradas'});
 try{
  const db=createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  webpush.setVapidDetails(VAPID_SUBJECT,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY);
  const {data,error}=await db.rpc('claim_due_reminders');if(error)throw error;
  let sent=0,failed=0;
  async function push(row){
    let status='failed';
    try{
      if(!safePushEndpoint(row.subscription?.endpoint))throw Object.assign(new Error('Endpoint inválido'),{statusCode:410});
      await webpush.sendNotification(row.subscription,JSON.stringify({title:'Lembrar',body:'Você tem uma tarefa agendada. Abra o aplicativo para consultar.',tag:'lembrar-'+row.task_id,url:'/?view=tasks'}),{TTL:3600,timeout:8000});
      status='sent';sent++;
    }catch(e){failed++;if(e.statusCode===404||e.statusCode===410){await db.from('push_subscriptions').delete().eq('id',row.subscription_id);return;}}
    const {error:saveError}=await db.from('reminder_deliveries').update({status}).eq('task_id',row.task_id).eq('subscription_id',row.subscription_id).eq('scheduled_at',row.scheduled_at);
    if(saveError)failed++;
  }
  const list=data||[];
  for(let i=0;i<list.length;i+=12)await Promise.all(list.slice(i,i+12).map(push));
  return res.status(200).json({claimed:list.length,sent,failed});
 }catch{return res.status(500).json({error:'Não foi possível enviar lembretes.'});}
}
