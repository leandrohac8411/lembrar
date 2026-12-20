import test from 'node:test';
import assert from 'node:assert/strict';
import {toIso,parts,groupTasks,dateKey,normalize} from '../src/model.js';
import {validateExtraction,dateOrNull,timeOrNull,safePushEndpoint} from '../server/validation.js';

test('local schedule roundtrip and invalid partial values',()=>{
 const value=toIso('2027-01-22','09:30');assert.deepEqual(parts(value),{date:'2027-01-22',time:'09:30'});
 assert.equal(toIso('',''),null);assert.throws(()=>toIso('2027-01-22',''));assert.throws(()=>toIso('2027-02-30','09:00'));assert.throws(()=>toIso('2027-01-22','24:30'));
});
test('dates grouping with unscheduled ideas after scheduled items',()=>{
 const m=groupTasks([{id:2,scheduled_at:null},{id:1,scheduled_at:toIso('2027-01-22','10:00')}]);assert.deepEqual([...m.keys()],['2027-01-22','']);assert.equal(dateKey(2026,11,19),'2026-12-19');assert.equal(normalize('Emissão'),'emissao');
});
test('validate model data and do not invent missing dates',()=>{
 const x=validateExtraction({tasks:[{title:' Pagar conta ',category:'',kind:'wrong',date:'2027-02-31',time:'13:40',shared:true},{title:' '}]});
 assert.deepEqual(x.tasks,[{title:'Pagar conta',category:'Pessoal',kind:'task',date:null,time:'13:40',shared:true,assignee:''}]);
 assert.equal(dateOrNull('2028-02-29'),'2028-02-29');assert.equal(timeOrNull('25:00'),null);
 assert.deepEqual(validateExtraction({date:null,time:'08:00',no_date:false},'schedule'),{date:null,time:'08:00',no_date:false});
});
test('push allowlist rejects unexpected network destinations',()=>{
 assert(safePushEndpoint('https://fcm.googleapis.com/fcm/send/a'));
 assert(safePushEndpoint('https://web.push.apple.com/Q/abc'));
 assert(!safePushEndpoint('http://fcm.googleapis.com/x'));assert(!safePushEndpoint('https://fcm.googleapis.com.evil.net/x'));assert(!safePushEndpoint('https://127.0.0.1/x'));assert(!safePushEndpoint('https://fcm.googleapis.com:444/x'));
});
