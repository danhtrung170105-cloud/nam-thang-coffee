import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const base='http://localhost:8000/api', marker=`QA-STAFF-${Date.now()}`, results=[];
let recipe;
const sql=(db,q)=>execFileSync('docker',['exec','-i','nam-thang-coffee-main-postgres-1','psql','-U','namthang','-d',db,'-v','ON_ERROR_STOP=1','-t','-A'],{input:q,encoding:'utf8'}).trim();
async function req(method,path,token,body){
  const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  let data=await r.text();try{data=JSON.parse(data)}catch{}
  return {status:r.status,data};
}
function check(name,pass){results.push({name,pass:!!pass});console.log(`${pass?'PASS':'FAIL'} ${name}`);if(!pass)throw Error(name);}
try {
  let r=await req('POST','/auth/login',null,{identifier:'owner@namthang.local',password:'demo123'});
  const owner=r.data.accessToken;check('owner login',r.status===200&&owner);
  r=await req('POST','/auth/login',null,{identifier:'khach@namthang.local',password:'demo123'});
  const customer=r.data.accessToken;check('customer login',r.status===200&&customer);
  const body={orderType:'DINE_IN',tableCode:'T01',paymentMethod:'CASH',redeemPoints:0,items:[{productId:1,quantity:1,sugar:'50%',ice:'Ít đá'}],note:marker};
  for(const [name,token] of [['anonymous',null],['customer',customer]]){
    r=await req('POST','/orders/staff',token,body);check(`${name} blocked from staff flow`,[401,403].includes(r.status));
  }
  r=await req('POST','/inventory/recipes',owner,{productId:1,ingredientId:1,qtyPerUnit:0.29});
  if(r.status===200)recipe=r.data.id;
  check('create preserves 0.29',Number.isSafeInteger(recipe)&&Number(r.data.qtyPerUnit)===0.29);
  for(const quantity of [0,-1,0.0001,0.009,0.011,1.234]){
    r=await req('POST','/inventory/recipes',owner,{productId:1,ingredientId:1,qtyPerUnit:quantity});check(`create rejects ${quantity}`,r.status===400);
    r=await req('PATCH',`/inventory/recipes/${recipe}`,owner,{qtyPerUnit:quantity});check(`update rejects ${quantity}`,r.status===400);
  }
  r=await req('GET','/inventory/recipes/1',owner);
  check('rejected updates leave stored quantity unchanged',r.status===200&&Number(r.data.find(x=>x.id===recipe)?.qtyPerUnit)===0.29);
  r=await req('PATCH',`/inventory/recipes/${recipe}`,owner,{qtyPerUnit:0.01});check('update preserves 0.01',r.status===200&&Number(r.data.qtyPerUnit)===0.01);
  r=await req('DELETE',`/inventory/recipes/${recipe}`,owner);check('temporary recipe removed',[200,204].includes(r.status));recipe=null;
  r=await req('POST','/tables',owner,{code:marker,name:marker,capacity:2,status:'AVAILABLE',floor:1});
  const table=r.data;check('temporary table created',r.status===200&&Number.isSafeInteger(table.id));
  for(const props of [{redeemPoints:10},{paymentMethod:'VNPAY'}]){
    r=await req('POST','/orders/staff',owner,{...body,tableCode:table.code,...props});check(`staff points / online payment rejected ${JSON.stringify(props)}`,r.status===400);
  }
  r=await req('POST','/orders/staff',owner,{...body,tableCode:table.code,customerName:'Khách kiểm thử'});
  const order=r.data;check('staff order created',r.status===200&&Number.isSafeInteger(order.id));
  check('guest has no customer account; creator recorded',order.customerId===null&&Number.isSafeInteger(order.waiterId));
  check('sugar and ice preserved',order.items[0].sugar==='50%'&&order.items[0].ice==='Ít đá');
  check('table occupied',order.table.status==='OCCUPIED');
  r=await req('GET','/orders/mine',owner);check('absent from employee purchase history',r.status===200&&!r.data.some(o=>o.id===order.id));
  r=await req('POST','/orders/'+order.id+'/pay',owner,{method:'CASH'});
  check('prepayment keeps kitchen status and table occupied',r.status===200&&r.data.paymentStatus==='PAID'&&r.data.status==='CREATED'&&r.data.table.status==='OCCUPIED');
  r=await req('POST','/tables/'+table.id+'/depart',owner);
  check('cannot depart with unfinished bill',r.status===400);
  for(const status of ['CONFIRMED','PREPARING','READY']){
    r=await req('PATCH','/orders/'+order.id+'/status?value='+status,owner);
    check('paid order continues kitchen '+status,r.status===200);
  }
  check('served prepaid table stays occupied',r.data.status==='SERVED'&&r.data.table.status==='OCCUPIED');
  r=await req('POST','/orders/'+order.id+'/pay',owner,{method:'CASH'});
  check('finished paid bill leaves table occupied',r.status===200&&r.data.status==='COMPLETED'&&r.data.table.status==='OCCUPIED');
  check('no double payment record',Number(sql('order_db','SELECT count(*) FROM payments WHERE order_id='+order.id))===1);
  r=await req('POST','/tables/'+table.id+'/depart',owner);
  check('explicit departure starts cleaning',r.status===200&&r.data.status==='CLEANING');
  r=await req('PATCH','/tables/'+table.id+'/status?value=AVAILABLE',owner);
  check('cleaning completion opens table',r.status===200&&r.data.status==='AVAILABLE');

} finally {
  if(Number.isSafeInteger(recipe))sql('inventory_db',`DELETE FROM recipe_items WHERE id=${recipe};`);
  const own=sql('order_db',`SELECT code FROM cafe_orders WHERE note='${marker}';`).split(/\r?\n/).filter(Boolean);
  for(const code of own){
    if(!/^NT-[A-Z0-9-]+$/.test(code))throw Error('Unexpected test order code');
    sql('inventory_db',`BEGIN; WITH changes AS(SELECT ingredient_id,sum(amount) delta FROM stock_movements WHERE note LIKE '%${code}%' GROUP BY ingredient_id) UPDATE ingredients i SET stock=i.stock-c.delta FROM changes c WHERE i.id=c.ingredient_id; DELETE FROM stock_movements WHERE note LIKE '%${code}%'; COMMIT;`);
  }
  sql('order_db',`BEGIN; DELETE FROM payments WHERE order_id IN(SELECT id FROM cafe_orders WHERE note='${marker}'); DELETE FROM order_items WHERE order_id IN(SELECT id FROM cafe_orders WHERE note='${marker}'); DELETE FROM cafe_orders WHERE note='${marker}'; DELETE FROM dining_tables WHERE code='${marker}'; COMMIT;`);
  fs.writeFileSync(new URL('staff-order-recipe-results.json',import.meta.url),JSON.stringify({date:new Date().toISOString(),results,cleaned:true},null,2));
}
