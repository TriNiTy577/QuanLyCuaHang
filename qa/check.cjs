/* Standalone offline component tests. From frontend/ run node ../qa/check.cjs */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const cwd=process.cwd(),project=Module.createRequire(path.join(cwd,'package.json'));
const {JSDOM}=project('jsdom'),{transform}=project('sucrase');
const w=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://fixture.invalid/',pretendToBeVisual:true}).window;
for(const k of ['window','document','navigator','Element','Document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLButtonElement','HTMLFormElement','HTMLSelectElement','Node','SVGElement','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','NodeFilter','EventTarget','FormData','localStorage','sessionStorage','getComputedStyle','requestAnimationFrame','cancelAnimationFrame','DocumentFragment','DOMRect','PointerEvent','HTMLAnchorElement','location','history','ShadowRoot'])Object.defineProperty(globalThis,k,{value:w[k],writable:true,configurable:true});
globalThis.ResizeObserver=w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
w.HTMLElement.prototype.scrollIntoView=()=>{};
w.HTMLElement.prototype.hasPointerCapture=()=>false;
const resolve=Module._resolveFilename;
Module._resolveFilename=function(spec,...a){
 if(spec.startsWith('@/'))spec=path.resolve('src',spec.slice(2));
 return resolve.call(this,spec,...a);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=function(mod,file){
 const src=fs.readFileSync(file,'utf8').replaceAll('import.meta.env.VITE_API_BASE_URL','undefined');
 mod._compile(transform(src,{transforms:['typescript','imports',...(file.endsWith('x')?['jsx']:[])],jsxRuntime:'automatic',filePath:file}).code,file);
};
const React=project('react'),h=React.createElement;
const {render,fireEvent,cleanup,act,within}=project('@testing-library/react');
const {MemoryRouter,Routes,Route,RouterProvider,createMemoryRouter}=project('react-router');
const {QueryProvider}=project('@/providers/QueryProvider');
const {useQueryClient}=project('@tanstack/react-query');
const {useAuthStore}=project('@/stores/authStore');
const {ToastProvider,Toaster}=project('@/components/ui/Toast');
const {POSScreenPage}=project('@/pages/pos/POSScreenPage');
const {apiClient}=project('@/api/client');
const {Button}=project('@/components/ui/Button');
const {LoginForm}=project('@/pages/auth/LoginForm');
const {MainLayout}=project('@/layouts/MainLayout');
const {router}=project('@/router/routes');
const {useCategories}=project('@/api/categories');
const {InventoryPage}=project('@/pages/inventory/InventoryPage');
project('qrcode').toDataURL=async()=>'data:image/png;base64,';
let db,log,client,results=[],bench={};
const sleep=t=>new Promise(r=>setTimeout(r,t));
const tick=async(t=15)=>{await act(async()=>{await sleep(t)});};
const el=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const btn=(s)=>all('button').find(x=>x.textContent.includes(s));
const wait=async(fn,t=1600)=>{const t0=performance.now();while(!fn()){if(performance.now()-t0>t)throw Error('Time out: '+fn);await tick(12)}};
const change=(e,v)=>fireEvent.change(e,{target:{value:v}});
const key=(k,x=document)=>fireEvent.keyDown(x,{key:k,bubbles:true});
const click=(x)=>{if(!x)throw Error('missing control');fireEvent.click(x)};
const count=(s)=>log.filter(x=>x.url.endsWith(s)).length;
function check(id,title,ok,details){
 const obj={id,title,status:ok?'PASS':'FAIL',details};results.push(obj);console.log(JSON.stringify(obj));
}
const user=role=>({user_id:1,username:role.toLowerCase(),full_name:'Demo '+role,roles:[role],status:'ACTIVE'});
const sku=q=>({sku_id:7,sku_name:'Sữa mẫu '+q,unit:'hộp',barcode:'8931234567890',price:15000,status:'ACTIVE',category_id:1,available_qty:db.stock});
const originalOrder=()=>db.example && db.qty>0 ? {
  order_id:db.id,ref_code:'HD'+db.id,shift_id:5,status:db.status,total_amount:185000,
  items:[{...sku('Chổi'),order_item_id:101,unit_price:35000,quantity:1,line_total:35000},
    {...sku('Gạo'),sku_id:8,order_item_id:102,unit_price:150000,quantity:1,line_total:150000}]
} : ({order_id:db.id,ref_code:'HD'+db.id,shift_id:5,status:db.status,total_amount:db.qty*15000,items:db.qty?[{...sku(''),order_item_id:99,unit_price:15000,quantity:db.qty,line_total:db.qty*15000}]:[]});
const order=()=>{
 const raw=originalOrder();
 if(!db.v4)return raw;
 const total=raw.total_amount-(db.discount||0);
 return {...raw,total_amount:total,cashier_name:'Nguyễn Kiểm Thử',created_at:'2026-12-27T03:35:00Z',
  discount_amount:db.discount||0,items:raw.items.map((i)=>({...i,batches:[
    {batch_id:13,quantity:1,expiry_date:'2027-01-08'},
    ...(i.quantity>1?[{batch_id:15,quantity:i.quantity-1,expiry_date:'2027-02-01'}]:[])]})),
  payment:db.status==='PAID'?{method:'CASH',amount:total,cash_given:50000,change_amount:50000-total,status:'SUCCESS'}:null};
};
function reset(role='CASHIER'){
 cleanup();client?.clear();log=[];db={id:0,qty:0,opened:true,status:'DRAFT',next:'AWAITING_QR',stock:20,delay:0,cashDelay:0};
 useAuthStore.getState().setUser({id:1,username:role.toLowerCase(),fullName:'Demo '+role,roles:[role],status:'ACTIVE'});
}
apiClient.defaults.adapter=async config=>{
 const url=config.url, data=JSON.parse(config.data||'{}'),query=config.params?.q||'';
 const r={method:config.method,url,query};log.push(r);
 const reply=(body,status=200)=>{r.status=status;return {data:body,status,headers:{},config}};
 const reject=(code)=>{throw Object.assign(new Error(code),{response:reply({code,message:code},409)})};
 if(url==='/auth/login')return reply(user('CASHIER'));
 if(url==='/auth/logout')return reply({},204);
 if(url==='/shifts/5')return reply({shift_id:5,cashier_id:2,cashier_name:'Nguyễn Kiểm Thử',status:'OPEN',opening_cash:50000});
 if(url==='/shifts/open')db.opened=true;
 if(url==='/shifts/current'||url==='/shifts/open'){
  if(!db.opened)throw Object.assign(new Error('SHIFT_NOT_OPEN'),{response:reply({code:'SHIFT_NOT_OPEN'},404)});
  return reply({shift_id:5,cashier_id:1,status:'OPEN',opening_cash:50000});
 }
 if(url==='/dashboard/summary'){
   if(db.combined)await sleep(80); // Tổng quan trả về sau báo cáo theo ngày.
   return reply({today_revenue:185000,today_cash_revenue:185000,today_qr_revenue:0,today_orders_count:1,
     pending_shifts_count:0,pending_adjustments_count:2,pending_labels_count:0,qr_exceptions_count:1,
     total_alerts_count:2,low_stock_count:1,near_expiry_count:1,active_skus_count:10});
 }
 if(url==='/reports/revenue' && db.report){
   const summary={order_count:1,grand_total:90500,cash_total:90500,qr_total:0};
   return reply({summary,items:[{period:config.params.group==='day'?'2026-12-27':'Ca #5',...summary}]});
 }
 if(url==='/reports/qr-reconciliation' || url==='/reports/inventory')return reply({items:[],summary:{}});
 if(url==='/reports/revenue')return reply({items:[{period:config.params.from,grand_total:90500}]});
 if(url==='/alerts')return reply({
   low_stock:[{sku_id:7,sku_name:'Nước ngọt',available_qty:1,min_stock_threshold:5,shortage:4,unit:'lon'}],
   near_expiry:[{sku_id:db.combined?7:8,batch_id:22,sku_name:db.combined?'Nước ngọt':'Sữa chua',severity:'EXPIRED',qty_on_hand:10,unit:db.combined?'lon':'lốc'}],total_alerts:2
 });
 if(url==='/inventory' && db.emptyStock){
   return reply({items:[
     {...sku('Hết hàng'),sku_id:8,has_expiry:true,available_qty:0,batches:[]},
     {...sku('Tồn thấp'),has_expiry:true,available_qty:1,batches:[{batch_id:10,qty_on_hand:1,expiry_date:'2099-01-01'}]},
   ],total:2});
 }
 if(url==='/inventory'){
  const exp=new Date();exp.setDate(exp.getDate()+10);
  const date=[exp.getFullYear(),String(exp.getMonth()+1).padStart(2,'0'),String(exp.getDate()).padStart(2,'0')].join('-');
  return reply({items:[{...sku('Kho'),internal_code:'NB00000007',has_expiry:true,available_qty:9,reserved_qty:3,expired_qty:0,near_expiry_days:15,batches:[{batch_id:18,qty_on_hand:12,expiry_date:date,is_expired:false}]}],total:1});
 }
 if(url==='/categories')return reply({items:[{category_id:1,category_name:'Sữa',min_stock_default:3,near_expiry_days:7}],total:1});
 if(url==='/skus'){
   r.category=config.params?.category_id;r.filter=config.params?.status;r.page=config.params?.page;
   if(db.many){
     const items=Array.from({length:9},(_,i)=>({...sku(''),sku_name:'Mẫu '+(i+1),sku_id:i+1,available_qty:i}));
     r.size=config.params.size;
     return reply({items:items.slice((r.page-1)*r.size,r.page*r.size),total:items.length});
   }
   await sleep(db.delay);return reply({items:[{...sku(query),effective_min_stock:21}],total:1});
 }
 if(url==='/orders' && config.method==='get'){
   r.shift_id=config.params?.shift_id;
   if(db.v4 && db.status==='PAID')return reply({items:[{order_id:db.id,ref_code:'HD'+db.id,shift_id:5,
     total_amount:order().total_amount,created_at:'2026-12-27T03:35:00Z',status:'PAID',payment_method:'CASH'}]});
   if(db.pair)return reply({items:[{...order(),created_at:'2026-12-27T03:35:00Z'},
    {...order(),order_id:2,ref_code:'HD2',status:'DRAFT',created_at:'2026-12-27T03:37:00Z'}]});
   return reply({items:[order(),{...order(),shift_id:6,ref_code:'OTHER'},{...order(),status:'PAID',ref_code:'PAID'},{...order(),total_amount:0,ref_code:'EMPTY'}]});
 }
 if(url==='/orders'){db.discount=0;db.id++;db.qty=0;db.status='DRAFT';return reply(order(),201)}
 if(db.v4 && url.includes('/payments/') && url.startsWith('/orders/')){
   r.expected=data.expected_total;
   if(r.expected!==order().total_amount)reject('ORDER_CHANGED');
 }
 if(url.endsWith('/payments/qr')){
  db.status='AWAITING_QR';return reply({payment_id:999,order_id:db.id,ref_code:'HD'+db.id,amount:db.v4?order().total_amount:db.qty*15000,qr_content:'DEMO',expires_at:new Date(Date.now()+300000).toISOString(),status:'PENDING',order_status:db.status},201);
 }
 if(url==='/payments/999/cancel'){
  if(db.next==='CANCEL_ERROR')reject('INVALID_STATE');
  db.status='DRAFT';return reply(order());
 }
 if(url.startsWith('/orders/')){
  if(config.method==='get'){db.status=db.next;return reply(order())}
  if(db.status!=='DRAFT')reject('ORDER_NOT_PAYABLE');
  if(url.endsWith('/discount')){
   r.discount=data.discount_amount;r.expected=data.expected_total;
   if(db.conflict || config.method!=='patch' || r.expected!==order().total_amount)reject('ORDER_CHANGED');
   db.discount=r.discount;
  }
  if(url.includes('/items'))db.discount=0;
  if(url.endsWith('/items')){r.item=data;db.qty+=data.quantity}
  if(url.endsWith('/items/99'))db.qty=data.quantity||0;
  if(url.endsWith('/payments/cash')){
   r.cash=data.cash_given;await sleep(db.cashDelay);
   if(db.status!=='DRAFT')reject('ORDER_NOT_PAYABLE');
   db.stock-=db.qty;db.status='PAID';
  }
  if(url.endsWith('/cancel'))db.status='CANCELLED';
  return reply(order());
 }
 throw Error('Unmocked request '+url)
};
function Peek(){client=useQueryClient();return null}
function mount(child){
 return render(h(QueryProvider,null,h(Peek),h(ToastProvider,null,child,h(Toaster))));
}
function wrap(component){mount(h(MemoryRouter,null,h(component)))}
async function pos(){reset();wrap(POSScreenPage);await wait(()=>el('#barcodeInput')&&!el('#barcodeInput').disabled);await tick()}
async function scan(){const i=el('#barcodeInput');change(i,'8931234567890');key('Enter',i);await wait(()=>el('tbody')?.textContent.includes('Sữa mẫu'))}
async function qr(next){await pos();await scan();db.next=next;click(btn('Thanh toán QR'));await wait(()=>btn('Hủy QR'))}
async function run(){
 reset();render(h(Button,{className:'w-full h-11',size:'lg'},'Mẫu'));check('F01','Button nhận className',el('button').classList.contains('w-full')&&el('button').classList.contains('h-11')&&!el('button').classList.contains('h-12'),el('button').className.split(' ').filter(x=>/^(h-|w-)/.test(x)));
 reset();useAuthStore.getState().logout();
 const rt=createMemoryRouter([{path:'/login',element:h(LoginForm)},{path:'*',element:h('div',null,'ok')}],{initialEntries:[{pathname:'/login',state:{from:{pathname:'/reports'}}}]});
 mount(h(RouterProvider,{router:rt}));fireEvent.submit(el('form'));await tick(30);
 check('F02','Chặn form đăng nhập trống',all('[role=alert]').length===2&&!log.length,{alerts:all('[role=alert]').length,requests:log.length});
 change(el('#username'),'cashier');change(el('#password'),'demo');fireEvent.submit(el('form'));await wait(()=>rt.state.location.pathname!=='/login');
 check('F03','CASHIER đăng nhập từ /reports',rt.state.location.pathname==='/pos',rt.state.location.pathname);
 reset('OWNER');await router.navigate('/pos');mount(h(RouterProvider,{router}));await tick(40);
 check('F04','OWNER vào /pos theo mục 5 DESIGN_SYSTEM',!!el('#barcodeInput'),el('h2')?.textContent||el('h1')?.textContent);
 reset('WAREHOUSE');await router.navigate('/pos');mount(h(RouterProvider,{router}));await tick(30);
 check('F05','WAREHOUSE bị chặn /pos',document.body.textContent.includes('Không có quyền'),el('h2')?.textContent);
 reset('CASHIER');await router.navigate('/reports');mount(h(RouterProvider,{router}));await tick(30);
 check('F06','CASHIER bị chặn /reports',document.body.textContent.includes('Không có quyền'),el('h2')?.textContent);
 reset();mount(h(MemoryRouter,null,h(Routes,null,h(Route,{path:'/',element:h(MainLayout)}),h(Route,{path:'/login',element:h('div',null,'Thoát')}))));
 client.setQueryData(['shifts','current'],{id:5});client.setQueryData(['skus','list'],['old']);
 const before=client.getQueryCache().getAll().length;
 click(btn('Đăng xuất'));await wait(()=>!useAuthStore.getState().user);await tick();
 const populated=client.getQueryCache().getAll().filter(x=>x.state.data!==undefined);
 check('F07','Đăng xuất xóa dữ liệu ca và danh sách SKU đã lưu',populated.length===0&&count('/auth/logout')===1,{keysBefore:before,keysAfter:client.getQueryCache().getAll().length,withDataAfter:populated.length});
 reset();db.opened=false;wrap(POSScreenPage);await wait(()=>el('#openingCash'));
 check('F08','Chưa mở ca thì khóa quét và hiện form',el('#barcodeInput').disabled&&!!el('#openingCash'),{status:log[0]?.status,inputDisabled:el('#barcodeInput').disabled});
 fireEvent.submit(el('#openingCash').closest('form'));await wait(()=>!el('#barcodeInput').disabled);await tick();
 check('F09','Sau mở ca cho phép quét',!el('#barcodeInput').disabled&&count('/shifts/open')===1,{requests:count('/shifts/open')});
 await pos();await tick(150);const initialFocus=document.activeElement?.id||document.activeElement?.tagName;
 check('F10','Tự focus sau tải ca đang mở',initialFocus==='barcodeInput',initialFocus);
 key('F2');check('F11','F2 đặt con trỏ vào ô mã vạch',document.activeElement?.id==='barcodeInput',document.activeElement?.id);
 for(const q of ['S','Su','Sua','Sua1']){change(el('#barcodeInput'),q);await tick(25)}
 await wait(()=>document.body.textContent.includes('Sữa mẫu Sua1'));
 check('F12','Gõ nhanh bốn lần chỉ tìm từ cuối',count('/skus')===1&&log.at(-1).query==='Sua1',log.filter(x=>x.url==='/skus'));
 await scan();check('F13','Enter trước debounce dùng mã mới',log.some(x=>x.item?.code==='8931234567890'),log.find(x=>x.item)?.item);
 click(el('[aria-label="Tăng số lượng"]'));await wait(()=>document.body.textContent.includes('2 sp'));
 check('F14','Tăng số lượng, cập nhật thành tiền',db.qty===2&&el('tbody').textContent.includes('30.000'),{qty:db.qty,total:db.qty*15000});
 key('F9');await wait(()=>el('#cashInput'));change(el('#cashInput'),'20000');
 check('F15','Khóa xác nhận khi tiền thiếu',btn('Xác nhận thanh toán').disabled,{due:30000,given:20000,disabled:btn('Xác nhận thanh toán').disabled});
 change(el('#cashInput'),'50000');
 check('F16','Tính tiền thừa và cho phép xác nhận',!btn('Xác nhận thanh toán').disabled&&el('[role=dialog]').textContent.includes('20.000'),{due:30000,given:50000,changeShown:el('[role=dialog]').textContent.includes('20.000')});
 key('Escape',el('#cashInput'));await wait(()=>!el('#cashInput'));
 check('F17','Esc đóng form và giữ giỏ',!!el('[aria-label="Tăng số lượng"]')&&!count('/payments/cash'),{cart:!!el('[aria-label="Tăng số lượng"]')});
 change(el('#posCashGiven'),'50000');key('F9');await wait(()=>el('.till-cart-body')?.textContent.includes('Chưa có sản phẩm'));await tick(60);
 check('F18','F9 gửi đúng tiền và dọn giỏ',count('/payments/cash')===1&&log.find(x=>x.cash)?.cash===50000&&db.status==='PAID',log.filter(x=>x.cash));
 change(el('#barcodeInput'),'Sua1');await wait(()=>document.body.textContent.includes('Tồn: 18'));
 check('F19','Tìm lại SKU sau thanh toán lấy tồn mới',count('/skus')===2,{requests:count('/skus'),stock:db.stock});
 await qr('AWAITING_QR');click(btn('Hủy QR'));await wait(()=>!btn('Hủy QR'));await tick(25);
 check('F20','Hủy QR thành công giữ giỏ nháp',db.status==='DRAFT'&&!!el('[aria-label="Tăng số lượng"]'),{status:db.status,cart:!!el('[aria-label="Tăng số lượng"]')});
 await qr('AWAITING_QR');click(btn('Đổi sang tiền mặt'));await wait(()=>el('#cashInput'));
 check('F21','Hủy QR rồi chuyển tiền mặt',db.status==='DRAFT'&&!!el('#cashInput'),{status:db.status,cash:!!el('#cashInput')});
 for(const [id,status,caption] of [['F22','PENDING_REVIEW','Đã hiểu'],['F23','CANCELLED','Đóng'],['F24','PAID','Đơn mới']]){
  await qr(status);await wait(()=>all('[role=dialog] button').some(x=>x.textContent.includes(caption)),3400);
  click(all('[role=dialog] button').find(x=>x.textContent.includes(caption)));await tick(55);
  const old=!!el('[aria-label="Tăng số lượng"]');
  if(old){click(el('[aria-label="Tăng số lượng"]'));await tick(70)}
  check(id,'Đóng QR '+status+' không giữ đơn cũ để sửa',!old,{status:db.status,cartStillEditable:old,last:log.at(-1)});
 }
 await qr('CANCEL_ERROR');click(btn('Hủy QR'));await tick(90);
 check('F25','Hủy QR bị từ chối phải báo lỗi hoặc vẫn chờ',!!btn('Hủy QR')||document.body.textContent.includes('INVALID_STATE'),{state:db.status,modal:!!btn('Hủy QR'),cartEditable:!!el('[aria-label="Tăng số lượng"]'),http:log.find(x=>x.url.includes('999/cancel'))?.status});
 await pos();await scan();db.cashDelay=220;change(el('#posCashGiven'),'50000');key('F9');await tick(25);key('F9');await tick(350);
 check('F26','Bấm F9 hai lần khi chờ, chỉ gửi một yêu cầu',count('/payments/cash')===1,log.filter(x=>x.cash));
 await pos();await scan();change(el('#posCashGiven'),'50000');db.next='PAID';click(btn('Thanh toán QR'));await wait(()=>btn('Đơn mới'),3400);click(btn('Đơn mới'));await tick(60);
 check('F27','Đơn mới sau QR phải xóa tiền khách đưa',el('#posCashGiven').value==='',{cashInput:el('#posCashGiven').value});
 await scan();key('F9');await tick(120);
 const second=log.filter(x=>x.cash);
 check('F32','F9 ở đơn sau phải hỏi tiền khi chưa nhập',second.length===0&&!!el('#cashInput'),{cashRequests:second,modal:!!el('#cashInput')});
 await pos();db.delay=0;
 const timeQuery=async term=>{
  const n=count('/skus'),start=performance.now();
  change(el('#barcodeInput'),term);await wait(()=>document.body.textContent.includes('Sữa mẫu '+term));
  return {ms:+(performance.now()-start).toFixed(1),calls:count('/skus')-n};
 };
 const cold=[],warm=[];
 for(let i=0;i<20;i++)cold.push(await timeQuery('QA'+String(i).padStart(2,'0')));
 for(let i=0;i<20;i++)warm.push(await timeQuery('QA'+String(i).padStart(2,'0')));
 const stats=rows=>({n:rows.length,avg:+(rows.reduce((n,x)=>n+x.ms,0)/rows.length).toFixed(1),p95:rows.map(x=>x.ms).sort((a,b)=>a-b)[Math.ceil(rows.length*.95)-1],requests:rows.reduce((n,x)=>n+x.calls,0)});
 bench={cold,warm,first:stats(cold),repeat:stats(warm)};
 check('F28','Hai lượt cùng 20 từ khóa trong một phút',bench.first.requests===20&&bench.repeat.requests===0,{first:bench.first,repeat:bench.repeat});
 reset();function Cats(){useCategories();return null}wrap(Cats);await tick(45);
 const st=client.getQueryCache().find({queryKey:['categories','list']})?.options.staleTime;
 await pos();const shiftSt=client.getQueryCache().find({queryKey:['shifts','current']})?.options.staleTime;
 check('F29','Danh mục 300 s, ca 15 s theo mô tả phân tầng',st===300000&&shiftSt===15000,{categories_ms:st,shift_ms:shiftSt});
 reset('WAREHOUSE');wrap(InventoryPage);await wait(()=>el('tbody')?.textContent.includes('Sữa mẫu Kho'));
 const cells=all('tbody tr:first-child td').map(x=>x.textContent.trim());
 check('F30','Tổng tồn bằng tổng số lượng lô',cells[5]==='12',{qtyOnHand:12,reserved:3,totalShown:cells[5],availableShown:cells[6]});
 check('F31','Cảnh báo theo ngưỡng 15 ngày của nhóm',cells[7].includes('Cận hạn'),{daysToExpiry:10,nearExpiryDays:15,shown:cells[7]});
}
// Additional scenarios tied to the review of the 20 submitted screenshots.
async function runUi(){
 const {DashboardPage}=project('@/pages/dashboard/DashboardPage');
 const {SkusPage}=project('@/pages/skus/SkusPage');
 reset('OWNER');wrap(DashboardPage);
 await wait(()=>el('li') && all('[aria-pressed]').length===7);
 const home=document.body.textContent;
 check('U01','Tổng quan sử dụng số liệu bán hàng và cảnh báo chi tiết',home.includes('185.000') && home.includes('Nhập thêm 4 lon') && home.includes('Hết hạn'),{warnings:all('li').length});
 const days=all('[aria-pressed]');
 click(days[0]);
 check('U02','Xem doanh thu ngày đầu của 7 ngày',days[0].getAttribute('aria-pressed')==='true' && el('[aria-live=polite]').textContent.includes('90.500'),days[0].getAttribute('aria-label'));
 check('U03','Ưu tiên việc còn tồn và giữ đường dẫn duyệt ca',!!el('[href="/shifts/pending"]') && el('[href="/stock-adjustments"]').textContent.endsWith('2'),all('a').map(a=>a.getAttribute('href')));
 reset('WAREHOUSE');db.emptyStock=true;wrap(InventoryPage);
 await wait(()=>all('tbody tr').length===2 && all('tbody tr')[1]?.cells[6]?.textContent.includes('Tồn thấp'));
 const rows=all('tbody tr');
 check('U04','Không gắn nhãn an toàn cho mặt hàng hết tồn',rows[0].cells[7].textContent==='Hết hàng',rows[0].cells[7].textContent);
 check('U05','Tách cảnh báo tồn thấp và hạn sử dụng',rows[1].cells[7].textContent==='Còn hạn' && rows[1].cells[6].textContent.includes('Tồn thấp'),[rows[1].cells[6].textContent,rows[1].cells[7].textContent]);
 reset('OWNER');wrap(SkusPage);
 await wait(()=>btn('Đổi giá') && btn('Sửa'));
 check('U06','Hai thao tác cùng ô không xuống dòng và ngưỡng SKU đã áp dụng',btn('Đổi giá').closest('td')===btn('Sửa').closest('td') && btn('Sửa').closest('td').classList.contains('whitespace-nowrap') && !!el('tbody .text-warning-700'),{stock:db.stock,threshold:21});
 reset('CASHIER');wrap(SkusPage);
 await wait(()=>el('tbody')?.textContent.includes('Sữa mẫu'));
 check('U07','Thu ngân chỉ xem sản phẩm',!btn('Đổi giá') && !btn('Sửa') && !btn('Thêm sản phẩm'),{role:'CASHIER'});
 reset();db.opened=false;wrap(POSScreenPage);
 await wait(()=>el('#openingCash'));click(btn('2.000.000'));
 check('U08','Chọn nhanh số tiền đầu ca, chưa tự mở ca',el('#openingCash').value==='2000000' && !count('/shifts/open'),{amount:el('#openingCash').value});
 await pos();
 click(btn('Thao tác nhanh'));
 check('U09','Nút mở bảng thao tác cập nhật trạng thái truy cập',el('[aria-controls=till-tools]').getAttribute('aria-expanded')==='true',el('#till-tools').className);
 await wait(()=>btn('Sữa'));click(btn('Sữa'));
 await wait(()=>btn('Sữa mẫu'));click(btn('Sữa mẫu'));
 await wait(()=>el('[aria-label="Tăng số lượng"]'));await tick();
 const request=log.find(r=>r.url==='/skus');
 check('U10','Chọn danh mục để thêm SKU đang bán',request.category===1 && request.filter==='ACTIVE' && log.some(r=>r.item?.sku_id===7),request);
 change(el('#posCashGiven'),'50000');
 click(btn('Treo giỏ'));await tick();
 check('U11','Treo giỏ xóa tiền trên màn hình, không hủy đơn',!el('[aria-label="Tăng số lượng"]') && el('#posCashGiven').value==='' && db.status==='DRAFT' && !count('/cancel'),{status:db.status});
 click(btn('Giỏ treo'));await wait(()=>btn('Mở giỏ'));
 const dialog=el('[role=dialog]').textContent;
 check('U12','Chỉ lấy giỏ nháp có hàng cùng ca',log.some(r=>r.shift_id===5) && dialog.includes('HD1') && !/OTHER|EMPTY|PAID/.test(dialog),{shift:5});
 db.next='DRAFT';click(btn('Mở giỏ'));await wait(()=>el('[aria-label="Tăng số lượng"]'));
 check('U13','Mở lại đúng giỏ, tiền khách đưa rỗng',db.id===1 && db.qty===1 && el('#posCashGiven').value==='',{id:db.id,qty:db.qty});
 click(btn('Treo giỏ'));click(btn('Giỏ treo'));await wait(()=>btn('Mở giỏ'));
 db.next='PAID';click(btn('Mở giỏ'));await wait(()=>el('[role=dialog] [role=alert]'));
 check('U14','Không khôi phục đơn vừa thanh toán ở cửa sổ khác',!el('[aria-label="Tăng số lượng"]'),{status:db.status});
 await pos();await scan();change(el('#posCashGiven'),'50000');key('F9');
 await wait(()=>btn('Sữa mẫu') && !el('[aria-label="Tăng số lượng"]'));
 check('U15','Chỉ thêm mặt hàng vào danh sách bán nhiều sau thanh toán',db.status==='PAID' && btn('Sữa mẫu').textContent.includes('1 đã bán'),{paid:db.status});
 click(btn('Sữa mẫu'));await wait(()=>el('[aria-label="Tăng số lượng"]'));
 check('U16','Bán tiếp với giá máy chủ và giỏ mới',db.id===2 && db.qty===1 && el('#posCashGiven').value==='',{id:db.id,qty:db.qty});
 await pos();db.example=true;await scan();await tick();
 change(el('#posCashGiven'),'500000');
 check('U17','Hai dòng 35.000 và 150.000 đồng, khách đưa 500.000 đồng',
   all('tbody tr').length===2 && document.body.textContent.includes('185.000') && document.body.textContent.includes('315.000'),
   {total:185000,cash:500000,change:315000});
 key('F9');await wait(()=>db.status==='PAID' && el('#posCashGiven').value==='');
 check('U18','Hoàn tất đơn mẫu, hiển thị tiền thừa và mở lại in hóa đơn',
   !btn('In lại hóa đơn').disabled && document.body.textContent.includes('315.000') && count('/payments/cash')===1,
   {status:db.status,requests:count('/payments/cash')});
}
// V3: các tình huống trong bản chụp sau lần chỉnh giao diện thứ hai.
async function runV3(){
 const {DashboardPage}=project('@/pages/dashboard/DashboardPage');
 const {ReportsPage}=project('@/pages/reports/ReportsPage');
 reset('OWNER');db.combined=true;wrap(DashboardPage);
 await wait(()=>el('li') && all('[aria-pressed]').length===7);
 const warning=el('li').textContent;
 check('V01','Một SKU có hai cảnh báo, tên chỉ hiện một lần',
  all('li').length===1 && warning.includes('Hết hạn') && warning.includes('Nhập thêm 4 lon') &&
  (warning.match(/Nước ngọt/g)||[]).length===1,warning);
 const scale=el('[aria-label="Xem doanh thu từng ngày"]').previousElementSibling;
 check('V02','Trục doanh thu có mốc đỉnh, giữa và số 0',scale.children.length===3 &&
  scale.children[0].title.includes('185.000') && scale.children[1].title.includes('92.500') &&
  scale.lastElementChild.textContent==='0',scale.textContent);
 reset('OWNER');db.report=true;wrap(ReportsPage);
 await wait(()=>el('tbody')?.textContent.includes('90.500'));
 const day=el('tbody td').textContent;
 check('V03','Ngày báo cáo hiển thị theo định dạng Việt Nam',day==='27/12/2026',day);
 change(el('[aria-label="Nhóm báo cáo doanh thu"]'),'shift');
 await wait(()=>el('tbody')?.textContent.includes('Ca #5'));
 check('V04','Nhóm theo ca giữ nguyên mã ca',el('tbody td').textContent==='Ca #5',el('tbody td').textContent);
 await pos();db.stock=1;
 await wait(()=>btn('Sữa'));click(btn('Sữa'));await wait(()=>btn('Sữa mẫu'));
 check('V05','Danh mục một mặt hàng dùng một hàng gọn, có tồn khả dụng',
  !el('.till-picker-grid') && btn('Sữa mẫu').textContent.includes('Còn 1 hộp') && !!el('.till-checkout'),btn('Sữa mẫu').textContent);
 click(btn('Sữa mẫu'));await wait(()=>el('[aria-label="Tăng số lượng"]'));await tick();
 change(el('#posCashGiven'),'10000');key('F9');await wait(()=>el('#cashInput'));
 const dialog=()=>el('[role=dialog]').textContent;
 check('V06','F9 giữ số tiền đã nhập và chặn thu thiếu',el('#cashInput').value==='10.000' &&
  dialog().includes('Còn thiếu') && dialog().includes('5.000') && btn('Xác nhận thanh toán').disabled,el('#cashInput').value);
 key('Enter',el('#cashInput'));await tick();
 check('V07','Enter khi thiếu tiền không tạo thanh toán',count('/payments/cash')===0 && !!el('#cashInput'),count('/payments/cash'));
 click(all('[role=dialog] button').find(b=>b.textContent==='Vừa đủ'));
 check('V08','Vừa đủ cập nhật số tiền và mở xác nhận',el('#cashInput').value==='15.000' &&
  dialog().includes('Tiền thừa trả khách') && !btn('Xác nhận thanh toán').disabled,el('#cashInput').value);
 key('Enter',el('#cashInput'));await wait(()=>!el('#cashInput'));
 check('V09','Xác nhận bằng Enter gửi đúng một yêu cầu',db.status==='PAID' && count('/payments/cash')===1 &&
  log.find(x=>x.cash)?.cash===15000,log.filter(x=>x.cash));
 await pos();db.example=true;db.pair=true;await scan();await tick();
 click(btn('Treo giỏ'));await tick();click(btn('Giỏ treo'));await wait(()=>btn('Mở giỏ'));
 check('V10','Hai giỏ cùng giá có giờ tạo và mã riêng',all('[role=dialog] time').length===2 &&
  dialog().includes('HD1') && dialog().includes('HD2') && dialog().includes('10:35') && dialog().includes('10:37') &&
  (dialog().match(/185\.000/g)||[]).length===2 && !count('/orders/1'),all('time').map(t=>t.textContent));
 db.next='DRAFT';click(btn('Xem hàng'));await wait(()=>btn('Thu gọn'));
 check('V11','Chỉ tải chi tiết giỏ được chọn và không mở giỏ khi xem',dialog().includes('Chổi') &&
  dialog().includes('Gạo') && dialog().includes('150.000') && !el('[aria-label="Tăng số lượng"]') &&
  count('/orders/1')===1 && !count('/orders/2'),log.filter(r=>r.method==='get'&&r.url.startsWith('/orders/')));
 click(btn('Thu gọn'));
 check('V12','Thu gọn không gọi lại máy chủ',!dialog().includes('Chổi') && count('/orders/1')===1,count('/orders/1'));
 click(btn('Xem hàng'));await wait(()=>btn('Thu gọn'));db.next='PAID';click(btn('Mở giỏ'));
 await wait(()=>dialog().includes('Giỏ này đã thay đổi'));
 check('V13','Xác minh lại đơn trước khi mở, chặn đơn đã thanh toán sau khi xem',
  !el('[aria-label="Tăng số lượng"]') && !dialog().includes('Chổi') && count('/orders/1')===3,db.status);
 viewport(1536,900);await pos();db.many=true;await wait(()=>btn('Sữa'));click(btn('Sữa'));await wait(()=>el('.till-picker-grid'));
 check('V14','Nhiều sản phẩm có khung riêng, chặn mặt hàng hết tồn',all('.till-picker-grid button').length===8 &&
  all('.till-picker-grid button')[0].disabled && !!el('.till-cart-body') && !!el('.till-checkout'),all('.till-picker-grid button').length);
 click(btn('Sau'));await wait(()=>btn('Mẫu 9'));
 check('V15','Đến trang sau của danh mục và giữ đúng bộ lọc',log.some(r=>r.page===2&&r.category===1&&r.filter==='ACTIVE') &&
  btn('Sau').disabled && !btn('Trước').disabled,log.filter(r=>r.url==='/skus'));
 const closeGroup=el('[aria-label="Đóng danh mục"]');
 closeGroup.focus();click(closeGroup);await wait(()=>document.activeElement===el('#barcodeInput'));
 check('V16','Đóng danh mục và trả tiêu điểm về ô quét mã',!el('.till-picker') &&
  document.activeElement===el('#barcodeInput'),document.activeElement.id);
}
// Kiểm tra số ô, các trang, tiêu điểm và giỏ hàng ở kích thước mô phỏng.
// jsdom không đo vị trí hay kích thước thật của phần tử trong trình duyệt.
function viewport(width,height){
 w.innerWidth=width;w.innerHeight=height;
 fireEvent(w,new w.Event('resize'));
}
async function runPicker(){
 viewport(1536,728);await pos();db.many=true;
 await wait(()=>btn('Tất cả sản phẩm'));click(btn('Tất cả sản phẩm'));
 const cards=()=>all('.till-picker-grid button');
 const names=()=>cards().map(x=>x.title);
 const order=()=>el('.till-cart-body');
 const page=()=>el('.till-picker [aria-live=polite]')?.textContent;
 await wait(()=>cards().length);
 check('P01','Màn hình 1536 × 728 hiển thị bốn ô trên một trang',cards().length===4 &&
  page()==='1/3' && !el('.till-picker-grid').classList.contains('overflow-y-auto'),names());
 check('P02','Giỏ rỗng có hướng dẫn độc lập, không tạo bảng trống',!order().querySelector('table') &&
  order().querySelector('[role=status]')?.textContent.includes('Quét mã vạch') &&
  all('.till-checkout button').some(x=>x.textContent.includes('Thanh toán QR') && x.disabled),order().textContent);
 const seen=names();
 click(btn('Sau'));await wait(()=>btn('Mẫu 5'));seen.push(...names());
 click(btn('Sau'));await wait(()=>btn('Mẫu 9'));seen.push(...names());
 check('P03','Phân trang đủ chín mặt hàng, không trùng và không bỏ sót',
  seen.join('|')===Array.from({length:9},(_,i)=>'Mẫu '+(i+1)).join('|') && btn('Sau').disabled && page()==='3/3',seen);
 viewport(1536,900);await wait(()=>btn('Mẫu 9') && page()==='2/2');
 check('P04','Thay đổi chiều cao tại trang cuối giữ mặt hàng đang xem',!btn('Trước').disabled &&
  cards().length===1 && page()==='2/2',names());
 click(btn('Trước'));await wait(()=>btn('Mẫu 1'));
 check('P05','Màn hình cao 900 px hiển thị hai hàng',cards().length===8 && cards()[0].disabled,names());
 viewport(1100,700);await wait(()=>cards().length===3);
 check('P06','Màn hình rộng 1100 px có ba ô, thao tác chuyển trang còn hoạt động',
  page()==='1/3' && btn('Trước').disabled && !btn('Sau').disabled,names());
 click(cards()[1]);await wait(()=>el('.till-cart-body tbody tr'));await tick();
 check('P07','Thêm sản phẩm khôi phục bảng, tổng tiền và nút thu tiền',!el('.till-empty') &&
  order().querySelectorAll('th').length===6 && order().textContent.includes('15.000') &&
  !btn('Thu tiền mặt (F9)').disabled,order().textContent);
 viewport(390,844);await wait(()=>cards().length===4);
 check('P08','Chuyển sang điện thoại giữ đơn và số lượng',!!el('[aria-controls=till-tools]') &&
  !!el('.till-cart-body tbody tr') && db.qty===1 && count('/orders')===1,{items:cards().length,quantity:db.qty});
 click(el('[aria-label="Xóa sản phẩm"]'));await wait(()=>el('.till-empty'));
 check('P09','Xóa dòng cuối trả giỏ về hướng dẫn, khóa thanh toán',!el('.till-cart-body table') &&
  btn('Thu tiền mặt (F9)').disabled && btn('Thanh toán QR').disabled && !count('/payments/cash'),order().textContent);
}
async function runV4(){
 const text=()=>document.body.textContent;
 const bill=()=>el('.till-checkout')?.textContent||'';
 const popup=()=>el('[role=dialog]')?.textContent||'';
 const open=async()=>{click(btn('Giảm giá'));await wait(()=>el('#discountAmount'))};
 const apply=async amount=>{await open();change(el('#discountAmount'),String(amount));click(btn('Áp dụng'));await wait(()=>!el('#discountAmount'));await tick(65)};
 reset('OWNER');db.v4=true;db.opened=false;await router.navigate('/pos');mount(h(RouterProvider,{router}));
 await wait(()=>el('#openingCash'));
 click(all('[role=dialog] button').find(x=>x.textContent.includes('Hủy')));await tick();
 check('D16','Đóng hộp mở ca cho phép rời quầy, vẫn khóa quét',!el('#openingCash') && el('#barcodeInput').disabled && !count('/shifts/open'),log);
 click(btn('Mở ca ngay'));await wait(()=>el('#openingCash'));fireEvent.submit(el('#openingCash').closest('form'));
 await wait(()=>el('#barcodeInput')&&!el('#barcodeInput').disabled);await tick();
 check('D01','OWNER có lối vào POS, khóa giảm khi rỗng',!!el('a[href="/pos"]') && btn('Giảm giá').disabled,db.qty);
 await scan();click(el('[aria-label="Tăng số lượng"]'));await wait(()=>text().includes('2 sp'));
 const lots=el('tbody').textContent;
 check('D02','Hai lô dự kiến đúng ngày và số lượng',lots.includes('Dự kiến Lô #13 × 1 · HSD 08/01/2027 / Lô #15 × 1'),lots);
 await open();
 for(const value of ['-1','1.5','30000','30001']){
  change(el('#discountAmount'),value);
  if(!btn('Áp dụng').disabled)throw Error('invalid discount accepted: '+value);
 }
 key('F9');check('D03','Chặn số âm, thập phân, bằng hoặc vượt tổng và F9 trong hộp thoại',!!el('[role=alert]')&&!el('#cashInput')&&!count('/discount'),popup());
 change(el('#discountAmount'),'5000');click(btn('Áp dụng'));await wait(()=>!el('#discountAmount'));
 check('D04','Giảm 5.000 từ 30.000 còn 25.000',bill().includes('25.000') && bill().includes('Giảm 5.000')&&log.find(r=>r.discount)?.expected===30000,bill());
 click(btn('Treo giỏ'));await wait(()=>!el('tbody'));db.next='DRAFT';click(btn('Giỏ treo'));await wait(()=>btn('Mở giỏ'));click(btn('Mở giỏ'));
 await wait(()=>el('tbody'));await tick(70);
 check('D05','Mở giỏ lấy đúng mức giảm đã lưu',bill().includes('25.000') && bill().includes('Giảm 5.000'),bill());
 await open();click(btn('Bỏ giảm giá'));await wait(()=>!el('#discountAmount'));
 check('D06','Bỏ giảm trả về giá gốc',db.discount===0&&bill().includes('30.000')&&!bill().includes('Giảm 5.000'),bill());
 await apply(5000);change(el('#posCashGiven'),'50000');click(el('[aria-label="Tăng số lượng"]'));await wait(()=>text().includes('3 sp'));
 check('D07','Đổi số lượng bỏ mức giảm và xóa tiền nhập cũ',bill().includes('45.000')&&el('#posCashGiven').value===''&&!db.discount,bill());
 db.conflict=true;await open();change(el('#discountAmount'),'6000');click(btn('Áp dụng'));await wait(()=>popup().includes('ORDER_CHANGED'));
 check('D08','Giữ nguyên tổng khi API báo xung đột',bill().includes('45.000')&&!db.discount,popup());
 db.conflict=false;change(el('#discountAmount'),'5000');click(btn('Áp dụng'));await wait(()=>!el('#discountAmount'));await tick(65);
 change(el('#posCashGiven'),'50000');
 check('D09','Tiền thừa tính theo tổng 40.000',bill().includes('10.000')&&bill().includes('40.000'),bill());
 key('F9');await wait(()=>db.status==='PAID'&&!!el('.print-area'));
 const receipt=el('.print-area').textContent;
 check('D10','OWNER thu tiền và in đủ tạm tính, giảm, thực thu, tiền thừa',
  log.some(r=>r.cash===50000&&r.expected===40000)&&['45.000','5.000','40.000','10.000','Giảm giá'].every(x=>receipt.includes(x)),receipt);
 await pos();db.v4=true;await scan();await apply(3000);click(btn('Thanh toán QR'));await wait(()=>btn('Hủy QR'));
 check('D11','QR dùng số tiền sau giảm',popup().includes('12.000')&&log.some(r=>r.expected===12000 && r.url.endsWith('/payments/qr')),popup());
 click(btn('Hủy QR'));await wait(()=>!el('[role=dialog]'));
 check('D12','Hủy QR giữ nguyên giảm giá trên đơn nháp',bill().includes('12.000')&&db.status==='DRAFT',bill());
 reset('OWNER');Object.assign(db,{v4:true,id:77,qty:2,discount:5000,next:'PAID',status:'PAID'});
 await router.navigate('/shifts/5');mount(h(RouterProvider,{router}));await wait(()=>el('a[href="/pos/order/77"]'));
 const row=el('a[href="/pos/order/77"]').closest('tr').textContent;
 check('D13','Danh sách ca đọc dữ liệu API, chủ không đóng ca người khác',row.includes('25.000')&&row.includes('Tiền mặt')&&!btn('Xác nhận Đóng ca'),row);
 let prints=0;w.print=()=>{prints++};
 click(el('a[href="/pos/order/77"]'));await wait(()=>btn('In hóa đơn'));click(btn('In hóa đơn'));
 const detail=el('.print-area').textContent;
 check('D14','Chi tiết đã trả hiển thị lô xuất thực, người bán, tổng tiền và in',prints===1 &&
  ['Nguyễn Kiểm Thử','HD77','Đã xuất Lô #13','25.000','Giảm giá'].every(x=>detail.includes(x)),detail);
 db.next='DRAFT';db.id=78;await router.navigate('/pos/order/78');await wait(()=>text().includes('Đơn hàng HD78'));
 check('D15','Đơn nháp không hiển thị đã thanh toán và không cho in',!btn('In hóa đơn')&&!text().includes('Đã thanh toán')&&text().includes('Giỏ nháp'),el('.print-area').textContent);
}
const v4=process.argv.includes('--v4');
const picker=process.argv.includes('--picker');
const v3=process.argv.includes('--ui-v3');
const uiMode=process.argv.includes('--ui-v2');
(v4 ? runV4() : picker ? runPicker() : v3 ? runV3() : uiMode ? runUi() : run()).then(()=>{
 cleanup();client.clear();console.log('SUMMARY',results.length,results.filter(x=>x.status==='PASS').length,'PASS');
 fs.writeFileSync(v4?'v4-results.json':picker?'picker-results.json':v3?'ui-v3-results.json':uiMode?'ui-v2-results.json':'component-results.json',JSON.stringify({node:process.version,method:'jsdom, React Testing Library, Sucrase, Axios mock, no PHP or browser',results:results.sort((a,b)=>a.id.localeCompare(b.id)),bench},null,2));
 process.exitCode=results.some(x=>x.status==='FAIL')?1:0;
}).catch(e=>{console.error(e.stack,document.body.textContent.slice(0,600),log);process.exitCode=2}).finally(()=>{w.close();process.exit(process.exitCode||0)});
