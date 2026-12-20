/* No personal data or authenticated network requests are cached. */
const CACHE='lembrar-shell-v1';
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lembrar-shell-')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){
  event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width"><title>Lembrar</title><body style="background:#10243E;color:#E2E7ED;font:16px system-ui;padding:24px"><h1>Lembrar.</h1><p>Você está sem conexão. Reconecte-se para acessar suas tarefas.</p><a style="color:#E0A24A" href="/">Tentar novamente</a></body></html>',{headers:{'Content-Type':'text/html; charset=utf-8'}})));
 }else if(u.pathname.startsWith('/assets/')||u.pathname.startsWith('/icons/')){
  event.respondWith(caches.open(CACHE).then(async cache=>{const hit=await cache.match(event.request);if(hit)return hit;const res=await fetch(event.request);if(res.ok)await cache.put(event.request,res.clone());return res;}));
 }
});
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 event.waitUntil(self.registration.showNotification(data.title||'Lembrar',{body:data.body||'Você tem uma tarefa agendada.',icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',tag:data.tag||'lembrar-notification',data:{url:'/?view=tasks'}}));
});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const target=new URL('/?view=tasks',self.location.origin).href;const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of clients){if(new URL(c.url).origin===self.location.origin){if(c.navigate)await c.navigate(target);return c.focus();}}return self.clients.openWindow(target);})());});
