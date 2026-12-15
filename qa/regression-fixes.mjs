import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
const base='http://127.0.0.1:8000/api', dir=new URL('./',import.meta.url);
const stateFile=new URL('fix-test-state.json',dir);
if (!process.argv.includes('--cleanup') && fs.existsSync(stateFile) && !JSON.parse(fs.readFileSync(stateFile)).cleaned) {
  throw Error('Clean the previous QA run first: node qa/regression-fixes.mjs --cleanup');
}
const env=Object.fromEntries(fs.readFileSync(new URL('../.env',import.meta.url),'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^['"]|['"]$/g,'')];}));
function sql(db,query){return execFileSync('docker',['exec','-i','nam-thang-coffee-main-postgres-1','psql','-U','namthang','-d',db,'-v','ON_ERROR_STOP=1','-t','-A'],{input:query,encoding:'utf8'}).trim();}
function rows(db,q){return JSON.parse(sql(db,`SELECT coalesce(json_agg(x),'[]'::json) FROM (${q}) x;`));}
const idList=values=>{if(values.some(v=>!Number.isSafeInteger(v)||v<1))throw Error('Invalid cleanup IDs');return values.join(',')||'NULL';};
const tokens={},results=[];
let state=process.argv.includes('--cleanup')?JSON.parse(fs.readFileSync(stateFile)):{run:Date.now().toString().slice(-8),users:[],orders:[],tables:[],promotions:[],bookings:[],baselineStocks:rows('inventory_db','select id,stock from ingredients order by id')};
const save=()=>fs.writeFileSync(stateFile,JSON.stringify(state,null,2));
async function req(method,path,who,body,origin=base,headers={}){const r=await fetch(origin+path,{method,headers:{'Content-Type':'application/json',...(tokens[who]?{Authorization:`Bearer ${tokens[who]}`} : {}),...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});const raw=await r.text();let data;try{data=JSON.parse(raw);}catch{data=raw;}return{status:r.status,data};}
const ok=r=>r.status>=200&&r.status<300;
function check(name,r,condition,detail){const x={name,pass:!!condition,status:r?.status,detail:detail??r?.data?.message};results.push(x);console.log(`${x.pass?'PASS':'FAIL'} ${name} HTTP=${r?.status} ${x.detail||''}`);}
async function expect(name,method,path,who,body,status=200){const r=await req(method,path,who,body);check(name,r,(Array.isArray(status)?status:[status]).includes(r.status));return r;}
const date=days=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+days*86400000));
async function cleanup(){
 if(state.cleaned)throw Error('This run was already cleaned');
 const ownOrders=rows('order_db',`select id,code from cafe_orders where note='FIX-${state.run}'`);
 const movements=ownOrders.map(o=>{if(!/^NT-[A-Z0-9-]+$/.test(o.code))throw Error('Invalid order code');return `note like '%${o.code}%'`;}).join(' OR ')||'false';
 sql('inventory_db',`BEGIN; WITH changes AS(select ingredient_id,sum(amount) delta from stock_movements where ${movements} group by ingredient_id) UPDATE ingredients i SET stock=i.stock-c.delta FROM changes c WHERE i.id=c.ingredient_id; DELETE FROM stock_movements WHERE ${movements}; COMMIT;`);
 sql('order_db',`BEGIN; DELETE FROM payments WHERE order_id IN(select id from cafe_orders where note='FIX-${state.run}'); DELETE FROM order_items WHERE order_id IN(select id from cafe_orders where note='FIX-${state.run}'); DELETE FROM cafe_orders WHERE note='FIX-${state.run}'; DELETE FROM table_reservations WHERE table_id IN(${idList(state.tables)}); DELETE FROM dining_tables WHERE id IN(${idList(state.tables)}); COMMIT;`);
 sql('catalog_db',`DELETE FROM promotions WHERE id IN(${idList(state.promotions)});`);
 sql('loyalty_db',`BEGIN; DELETE FROM loyalty_transactions WHERE user_id IN(${idList(state.users)}); DELETE FROM loyalty_balances WHERE user_id IN(${idList(state.users)}); COMMIT;`);
 sql('identity_db',`BEGIN; DELETE FROM user_addresses WHERE user_id IN(${idList(state.users)}); DELETE FROM app_users WHERE id IN(${idList(state.users)}) AND email LIKE 'fix${state.run}%@example.test'; COMMIT;`);
 const stocks=rows('inventory_db','select id,stock from ingredients order by id');
 const differences=state.baselineStocks.filter(b=>Number(b.stock)!==Number(stocks.find(s=>s.id===b.id)?.stock));
 state.cleaned=true;state.stockDifferences=differences;save();console.log(JSON.stringify({cleanedRun:state.run,stockDifferences:differences}));
}
if(process.argv.includes('--cleanup')){await cleanup();process.exit(0);}
save();
try{
for(const who of ['owner','manager','cashier','barista']){const r=await req('POST','/auth/login',null,{identifier:`${who}@namthang.local`,password:'demo123'});check(`login-${who}`,r,ok(r));tokens[who]=r.data.accessToken;if(!ok(r))throw Error('Backend not ready');}
for(const [i,who] of ['a','b','c'].entries()){const r=await req('POST','/auth/register',null,{email:`fix${state.run}${who}@example.test`,username:`fix${state.run}${who}`,password:'QaAudit123!',fullName:'Kiểm Thử',phone:`08${state.run.slice(-7)}${i}`});check(`register-${who}`,r,r.status===201);if(!ok(r))throw Error('Registration failed');tokens[who]=r.data.accessToken;state.users.push(r.data.id);save();}
const products=await req('GET','/products?available=true');const product=products.data.find(p=>!p.outOfStock&&p.available);
if(!product)throw Error('No available product');
for(const path of ['/products','/categories','/toppings','/tables/available','/inventory/max-sellable-quantities','/payments/warm'])await expect(`public-${path}`,'GET',path);
const makeOrder=async(patch={},who='a')=>{const r=await req('POST','/orders',who,{orderType:'TAKEAWAY',customerName:'QA',customerPhone:'0901234567',items:[{productId:product.id,quantity:1,sugar:'50%',ice:'Ít đá',note:'QA preference'}],paymentMethod:'CASH',note:`FIX-${state.run}`,...patch});if(ok(r)){state.orders.push(r.data.id);save();}return r;};
for(const qty of [0,-1]){const r=await makeOrder({items:[{productId:product.id,quantity:qty}]});check(`Q02-create-reject-${qty}`,r,r.status===400);}
const cash=await makeOrder();check('cash-create',cash,ok(cash));
const id=cash.data.id;
check('Q13-preferences-persist',cash,cash.data.items[0].sugar==='50%'&&cash.data.items[0].ice==='Ít đá'&&cash.data.items[0].note==='QA preference');
await expect('confirm-order','PATCH',`/orders/${id}/status?value=CONFIRMED`,'cashier',{});
for(const qty of [0,-1])for(const [method,path,body] of [['POST',`/orders/${id}/items`,{items:[{productId:product.id,quantity:qty}]}],['PATCH',`/orders/${id}/items`,{items:[{productId:product.id,quantity:qty}]}],['POST','/orders/add-items-to-table',{tableCode:'T01',items:[{productId:product.id,quantity:qty}]}]])await expect(`Q02-${method}-${path}-${qty}`,method,path,'a',body,400);
await expect('Q02-null-item','POST',`/orders/${id}/items`,'a',{items:[null]},400);
const edited=await req('PATCH',`/orders/${id}/items`,'a',{items:[{productId:product.id,quantity:1,sugar:'50%',ice:'Ít đá',note:'QA preference'}]});check('Q13-edit-preserves-preferences',edited,ok(edited)&&edited.data.items[0].sugar==='50%'&&edited.data.items[0].ice==='Ít đá');
const staffView=await req('GET',`/orders/${id}`,'barista');check('Q13-barista-sees-preferences',staffView,ok(staffView)&&staffView.data.items[0].note==='QA preference');
for(const [status,who] of [['PREPARING','barista'],['READY','barista'],['SERVED','cashier']])await expect(`cash-${status}`,'PATCH',`/orders/${id}/status?value=${status}`,who,{});
await expect('cash-pay','POST',`/orders/${id}/pay`,'cashier',{method:'CASH'});
const points=await req('GET','/loyalty/me','a');check('loyalty-still-accessible',points,ok(points));
for(const type of ['PERCENT','AMOUNT']){
const p=await req('POST','/promotions','owner',{code:`FIX${state.run}${type}`,description:'QA temporary',type,value:type==='PERCENT'?10:5000,minOrderTotal:0,active:true,usageLimit:1});check(`promo-${type}-create`,p,ok(p));if(!ok(p))continue;state.promotions.push(p.data.id);save();
const o=await makeOrder({promotionCode:p.data.code});check(`promo-${type}-order`,o,ok(o));await req('PATCH',`/orders/${o.data.id}/status?value=CONFIRMED`,'cashier',{});
await req('PATCH',`/promotions/${p.data.id}`,'owner',{...p.data,active:false,value:99});
const added=await req('POST',`/orders/${o.data.id}/items`,'a',{items:[{productId:product.id,quantity:1,sugar:'0%',ice:'Không đá',note:'QA added'}]});
const subtotal=Number(product.basePrice)*2,discount=type==='PERCENT'?Math.floor(subtotal*.1):5000;
check(`Q05-${type}-snapshot-survives-used-disabled-promo`,added,ok(added)&&Number(added.data.discount)===discount&&Number(added.data.total)===subtotal-discount);
check(`Q13-${type}-added-preferences`,added,added.data.items?.at(-1)?.sugar==='0%'&&added.data.items?.at(-1)?.ice==='Không đá');
await req('POST',`/orders/${o.data.id}/cancel`,'a',{});
}
for(let i=0;i<3;i++){const t=await req('POST','/tables','owner',{code:`FIX${state.run}${i}`,name:`QA fixture ${i}`,capacity:4,floor:1,status:'AVAILABLE'});check(`fixture-table-${i}`,t,ok(t));state.tables.push(t.data.id);save();}
const booking=async(who,patch={})=>{const r=await req('POST','/reservations',who,{tableId:state.tables[0],name:'QA',phone:'0901234567',date:date(1),time:'12:00',durationHours:1,guests:2,...patch});if(ok(r)){state.bookings.push(r.data.code);save();}return r;};
for(const [name,patch] of [['past',{date:'2020-01-01'}],['too-far',{date:date(8)}],['phone',{phone:'abc'}],['before-opening',{time:'06:00'}],['past-closing',{time:'21:30'}],['duration-zero',{durationHours:0}],['duration-five',{durationHours:5}],['negative-guests',{guests:0}]]){const r=await booking('a',patch);check(`Q06-reject-${name}`,r,r.status===400);}
const a1=await booking('a');check('booking-tomorrow',a1,ok(a1));
const overlap=await booking('a',{tableId:state.tables[1],time:'12:30'});check('same-customer-overlap-rejected',overlap,overlap.status===409);
const b1=await booking('b',{time:'13:00'});check('cleaning-gap-rejected',b1,b1.status===409);
const b2=await booking('b',{time:'13:15'});check('cleaning-gap-boundary-allowed',b2,ok(b2));
const a2=await booking('a',{tableId:state.tables[1],date:date(2)});check('second-upcoming-allowed',a2,ok(a2));
const a3=await booking('a',{tableId:state.tables[2],date:date(3)});check('third-upcoming-rejected',a3,a3.status===409);
const mine=await req('GET','/reservations/mine','a');check('list-two-own-bookings',mine,ok(mine)&&mine.data.length===2);
const upd=await req('PATCH',`/reservations/${a2.data.code}`,'a',{tableId:state.tables[1],name:'QA',phone:'0901234567',date:date(1),time:'12:30',durationHours:1,guests:2});check('edit-cannot-overlap-own-booking',upd,upd.status===409);
await req('PATCH',`/tables/${state.tables[0]}/status?value=OCCUPIED`,'cashier',{});
await expect('cancel-future-booking','DELETE',`/reservations/${a1.data.code}`,'a');
const live=await req('GET','/tables','cashier');check('Q07-cancel-preserves-occupied-table',live,live.data.find(t=>t.id===state.tables[0]).status==='OCCUPIED');
const next=await booking('a',{tableId:state.tables[2],date:date(3)});check('can-book-again-after-cancel',next,ok(next));
await req('DELETE',`/reservations/${a2.data.code}`,'a');await req('DELETE',`/reservations/${next.data.code}`,'a');
const concurrent=await Promise.all([booking('a',{tableId:state.tables[0],date:date(4)}),booking('a',{tableId:state.tables[1],date:date(5)}),booking('a',{tableId:state.tables[2],date:date(6)})]);check('concurrent-quota-max-two',null,concurrent.filter(ok).length===2&&concurrent.filter(r=>r.status===409).length===1);
for(const r of concurrent.filter(ok))await req('DELETE',`/reservations/${r.data.code}`,'a');
await req('PATCH',`/tables/${state.tables[0]}/status?value=AVAILABLE`,'cashier',{});
const current=await booking('c',{tableId:state.tables[2],date:date(1),time:'15:00'});
// Move only our own fixture into its arrival window rather than waiting 30 minutes.
sql('order_db',`update table_reservations set start_time=(now() at time zone 'Asia/Ho_Chi_Minh')-interval '5 minutes',end_time=(now() at time zone 'Asia/Ho_Chi_Minh')+interval '55 minutes' where code='${current.data.code}';`);
await req('PATCH',`/tables/${state.tables[2]}/status?value=OCCUPIED`,'cashier',{});
await expect('checkin-cannot-overwrite-occupied','POST',`/reservations/${current.data.code}/check-in`,'cashier',{},409);
await req('PATCH',`/tables/${state.tables[2]}/status?value=AVAILABLE`,'cashier',{});
await expect('checkin-available-table','POST',`/reservations/${current.data.code}/check-in`,'cashier',{});
await expect('using-cannot-self-cancel','DELETE',`/reservations/${current.data.code}`,'c',undefined,409);
const complete=await expect('complete-booking','POST',`/reservations/${current.data.code}/complete`,'cashier',{});
const clean=await req('GET','/tables','cashier');check('complete-needs-cleaning',clean,clean.data.find(t=>t.id===state.tables[2]).status==='CLEANING');
const online=await makeOrder({paymentMethod:'VNPAY'});check('online-create',online,ok(online));
const path=`/internal/orders/by-code/${online.data.code}/mark-paid-gateway`,origin='http://127.0.0.1:8083';
for(const [name,headers] of [['none',{}],['wrong',{'X-Service-Token':'wrong'}],['browser-jwt',{Authorization:`Bearer ${tokens.owner}`}]]){const r=await req('POST',path,null,{method:'VNPAY',amount:1},origin,headers);check(`Q01-internal-denied-${name}`,r,r.status===401);}
const serviceHeaders={'X-Service-Token':env.INTERNAL_API_TOKEN};
const wrongAmount=await req('POST',path,null,{method:'VNPAY',amount:1},origin,serviceHeaders);check('Q01-trusted-caller-underpayment-rejected',wrongAmount,wrongAmount.status===400);
const wrongMethod=await req('POST',path,null,{method:'CASH',amount:online.data.total},origin,serviceHeaders);check('Q01-trusted-caller-wrong-method-rejected',wrongMethod,wrongMethod.status===400);
const url=await req('POST',`/payments/vnpay/create/${online.data.id}`);check('legitimate-payment-service-call',url,ok(url)&&url.data.paymentUrl?.startsWith('https://sandbox.vnpayment.vn/'));
const paid=await Promise.all([req('POST',path,null,{method:'VNPAY',amount:online.data.total},origin,serviceHeaders),req('POST',path,null,{method:'VNPAY',amount:online.data.total},origin,serviceHeaders)]);check('trusted-payment-idempotent-responses',null,paid.every(ok));
const paymentRows=rows('order_db',`select id from payments where order_id=${online.data.id}`);check('one-payment-record-after-retry',null,paymentRows.length===1);
await expect('paid-order-cannot-self-cancel','POST',`/orders/${online.data.id}/cancel`,'a',{},409);
for(const [port,path] of [[8081,'/internal/users/count?role=CUSTOMER'],[8082,'/internal/products'],[8084,'/internal/inventory/warm'],[8085,`/internal/loyalty/${state.users[0]}/balance`]]){const r=await req('GET',path,null,undefined,`http://127.0.0.1:${port}`);check(`internal-guard-${port}`,r,r.status===401);}
const staff=await req('POST','/users/staff','owner',{email:`fix${state.run}staff@example.test`,username:`fix${state.run}staff`,password:'QaAudit123!',fullName:'Kiểm Thử',role:'CASHIER'});check('staff-create',staff,staff.status===201);state.users.push(staff.data.id);save();
const login=await req('POST','/auth/login',null,{identifier:`fix${state.run}staff@example.test`,password:'QaAudit123!'});tokens.temp=login.data.accessToken;
await expect('staff-can-orders-before-lock','GET','/orders','temp');
await expect('staff-lock','PATCH',`/users/${staff.data.id}/active?active=false`,'owner',{});
for(const path of ['/auth/me','/auth/session','/orders','/inventory/ingredients','/products','/loyalty/me'])await expect(`Q03-locked-denied-${path}`,'GET',path,'temp',undefined,401);
await req('PATCH',`/users/${staff.data.id}/active?active=true`,'owner',{});
await req('PATCH',`/users/${staff.data.id}/role?role=CUSTOMER`,'owner',{});
await expect('downgraded-old-token-denied-orders','GET','/orders','temp',undefined,403);
await expect('downgraded-old-token-denied-inventory','GET','/inventory/ingredients','temp',undefined,403);
await req('PATCH',`/users/${staff.data.id}/role?role=CASHIER`,'owner',{});
await req('DELETE',`/users/${staff.data.id}`,'owner');
await expect('deleted-old-token-denied-orders','GET','/orders','temp',undefined,401);
const publicTrack=await req('GET',`/orders/track/${cash.data.code}`);check('public-tracking-redacts-contact',publicTrack,ok(publicTrack)&&!('customerPhone'in publicTrack.data));
check('public-tracking-redacts-item-note',publicTrack,ok(publicTrack)&&publicTrack.data.items.every(i=>!('note'in i)));
const ownTrack=await req('GET',`/orders/track/${cash.data.code}`,'a');check('owner-tracking-keeps-item-note',ownTrack,ok(ownTrack)&&ownTrack.data.items[0].note==='QA preference');
state.uiOrderCode=online.data.code;state.uiAccount=`fix${state.run}a@example.test`;save();
}catch(e){console.error(e.message);check('runner-error',null,false,e.message);}
finally{const summary={total:results.length,passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length};fs.writeFileSync(new URL('fix-regression-results.json',dir),JSON.stringify({run:state.run,summary,results},null,2));save();console.log(JSON.stringify(summary));process.exitCode=summary.failed?1:0;}
