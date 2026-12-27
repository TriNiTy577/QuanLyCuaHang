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
const order=()=>({order_id:db.id,ref_code:'HD'+db.id,shift_id:5,status:db.status,total_amount:db.qty*15000,items:db.qty?[{...sku(''),order_item_id:99,unit_price:15000,quantity:db.qty,line_total:db.qty*15000}]:[]});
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
 if(url==='/shifts/open')db.opened=true;
 if(url==='/shifts/current'||url==='/shifts/open'){
  if(!db.opened)throw Object.assign(new Error('SHIFT_NOT_OPEN'),{response:reply({code:'SHIFT_NOT_OPEN'},404)});
  return reply({shift_id:5,cashier_id:1,status:'OPEN',opening_cash:50000});
 }
 if(url==='/inventory'){
  const exp=new Date();exp.setDate(exp.getDate()+10);
  const date=[exp.getFullYear(),String(exp.getMonth()+1).padStart(2,'0'),String(exp.getDate()).padStart(2,'0')].join('-');
  return reply({items:[{...sku('Kho'),internal_code:'NB00000007',has_expiry:true,available_qty:9,reserved_qty:3,expired_qty:0,near_expiry_days:15,batches:[{batch_id:18,qty_on_hand:12,expiry_date:date,is_expired:false}]}],total:1});
 }
 if(url==='/categories')return reply({items:[{category_id:1,category_name:'Sữa',min_stock_default:3,near_expiry_days:7}],total:1});
 if(url==='/skus'){await sleep(db.delay);return reply({items:[sku(query)],total:1})}
 if(url==='/orders'){db.id++;db.qty=0;db.status='DRAFT';return reply(order(),201)}
 if(url.endsWith('/payments/qr')){
  db.status='AWAITING_QR';return reply({payment_id:999,order_id:db.id,ref_code:'HD'+db.id,amount:db.qty*15000,qr_content:'DEMO',expires_at:new Date(Date.now()+300000).toISOString(),status:'PENDING',order_status:db.status},201);
 }
 if(url==='/payments/999/cancel'){
  if(db.next==='CANCEL_ERROR')reject('INVALID_STATE');
  db.status='DRAFT';return reply(order());
 }
 if(url.startsWith('/orders/')){
  if(config.method==='get'){db.status=db.next;return reply(order())}
  if(db.status!=='DRAFT')reject('ORDER_NOT_PAYABLE');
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
 change(el('#posCashGiven'),'50000');key('F9');await wait(()=>el('tbody').textContent.includes('Chưa có sản phẩm'));await tick(60);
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
run().then(()=>{
 cleanup();client.clear();console.log('SUMMARY',results.length,results.filter(x=>x.status==='PASS').length,'PASS');
 fs.writeFileSync('component-results.json',JSON.stringify({node:process.version,method:'jsdom, React Testing Library, Sucrase, Axios mock, no PHP or browser',results:results.sort((a,b)=>a.id.localeCompare(b.id)),bench},null,2));
 process.exitCode=results.some(x=>x.status==='FAIL')?1:0;
}).catch(e=>{console.error(e.stack,document.body.textContent.slice(0,600),log);process.exitCode=2}).finally(()=>{w.close();process.exit(process.exitCode||0)});
