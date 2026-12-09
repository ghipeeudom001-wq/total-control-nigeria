const CFG={hours:8};
const INITIAL_ADMIN_SALT='72173cd2ba9c3fbe60f30905bf1082e3';
const INITIAL_ADMIN_HASH='5b8f4370802cd3843bc13fe3ccfdffa2b64da444a3f2650d861cce551f13cb86';

function doGet(){
  const ss=db_();
  let html=HtmlService.createHtmlOutputFromFile('index').getContent();
  html=html.replace('__TC_GAS_URL__',ScriptApp.getService().getUrl());
  html=html.replace('__TC_PUBLIC_JSON__',JSON.stringify(public_()).replace(/</g,'\\u003c'));
  return HtmlService.createHtmlOutput(html).setTitle('Total Control Nigeria Limited').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function doPost(e){
  const p=e&&e.parameter||{};
  if(p.action==='visit'){
    try{db_().getSheetByName('Visits').appendRow([new Date(),clean_(p.id,100),clean_(p.page,300),clean_(p.ref,400)]);}catch(err){}
  }
  return ContentService.createTextOutput('ok');
}
function createAccount(name,email,phone,password){
  name=clean_(name,100);email=String(email||'').trim().toLowerCase();password=String(password||'');
  if(name.length<2||!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)||password.length<8)throw new Error('Enter your name, valid email and password (8+ characters).');
  const sh=db_().getSheetByName('Users'),r=rows_(sh);
  if(r.some(x=>String(x[2]).toLowerCase()===email))throw new Error('This email already has an account. Sign in instead.');
  const salt=Utilities.getUuid();sh.appendRow([new Date(),name,email,clean_(phone,40),salt,hash_(password,salt),'Active']);
  audit_(email,'Created customer account',{});
  return customerLogin(email,password);
}
function customerLogin(email,password){
  email=String(email||'').trim().toLowerCase();
  const r=rows_(db_().getSheetByName('Users')).find(x=>String(x[2]).toLowerCase()===email);
  if(!r||r[6]!=='Active'||!same_(hash_(String(password||''),r[4]),r[5]))throw new Error('Email or password is incorrect.');
  const token=newToken_('customer',email);audit_(email,'Customer login',{});
  return{token:token,name:r[1],email:r[2]};
}
function myAccount(token){
  const s=auth_(token,'customer'),u=rows_(db_().getSheetByName('Users')).find(x=>x[2]===s.email);
  const enq=rows_(db_().getSheetByName('CustomerEnquiries')).filter(x=>x[1]===s.email).reverse().map(x=>({date:date_(x[0]),service:x[5],message:x[6],status:x[7]}));
  if(!u)throw new Error('Customer account not found.');
  return{name:u[1],email:u[2],phone:u[3],enquiries:enq};
}
function customerEnquiry(token,d){
  const s=auth_(token,'customer');d=d||{};
  if(!clean_(d.message,4000))throw new Error('Please enter your enquiry.');
  db_().getSheetByName('CustomerEnquiries').appendRow([new Date(),s.email,clean_(d.name,100),clean_(d.organisation,160),clean_(d.phone,40),clean_(d.service,100),clean_(d.message,4000),'New']);
  audit_(s.email,'Submitted enquiry',{});return true;
}
function adminLogin(password){
  db_();
  const p=PropertiesService.getScriptProperties(),salt=p.getProperty('TC_ADMIN_SALT'),stored=p.getProperty('TC_ADMIN_HASH');
  const cache=CacheService.getScriptCache(),attempts=Number(cache.get('tc_failed')||0);
  if(attempts>=5)throw new Error('Too many incorrect attempts. Wait one minute and try again.');
  if(!same_(hash_(String(password||''),salt),stored)){
    cache.put('tc_failed',String(attempts+1),60);throw new Error('Incorrect admin password.');
  }
  cache.remove('tc_failed');
  const email=p.getProperty('TC_OWNER_EMAIL')||'Administrator',token=newToken_('admin',email);
  audit_(email,'Admin login',{});return{token,email};
}
function adminData(token){
  const s=auth_(token,'admin'),ss=db_(),users=rows_(ss.getSheetByName('Users'));
  const enq=rows_(ss.getSheetByName('CustomerEnquiries')).reverse(),vis=rows_(ss.getSheetByName('Visits')).reverse(),act=rows_(ss.getSheetByName('Activity')).reverse();
  const month=Date.now()-2592000000,v=vis.filter(x=>new Date(x[0]).getTime()>month);
  return{email:s.email,stats:{users:users.length,enquiries:enq.length,visits:v.length,unique:new Set(v.map(x=>x[1]).filter(Boolean)).size,actions:act.length},
    users:users.slice(0,300).map(x=>({name:x[1],email:x[2],phone:x[3],created:date_(x[0]),status:x[6]})),
    enquiries:rows_(ss.getSheetByName('CustomerEnquiries')).map((x,i)=>({rowNumber:i+2,row:x})).reverse().slice(0,300).map(o=>({rowNumber:o.rowNumber,date:date_(o.row[0]),user:o.row[1],name:o.row[2],organisation:o.row[3],phone:o.row[4],service:o.row[5],message:o.row[6],status:o.row[7]})),
    visits:v.slice(0,150).map(x=>({date:date_(x[0]),page:x[2],ref:x[3]})),
    activity:act.slice(0,200).map(x=>({date:date_(x[0]),actor:x[1],action:x[2],details:x[3]})),public:public_()};
}
function savePublic(token,d){
  const s=auth_(token,'admin');d=d||{};
  const emails=(d.emails||[]).map(x=>String(x||'').trim()).filter(Boolean);
  if(emails.length>4||emails.some(x=>!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(x)))throw new Error('Enter up to four valid email addresses.');
  const v={emails,phone:clean_(d.phone,60),whatsapp:clean_(d.whatsapp,60),facebook:clean_(d.facebook,300),instagram:clean_(d.instagram,300),linkedin:clean_(d.linkedin,300),youtube:clean_(d.youtube,300),address:clean_(d.address,300)};
  Object.keys(v).forEach(k=>setSetting_(k,JSON.stringify(v[k])));audit_(s.email,'Updated public contact details',{});return v;
}
function changeAdmin(token,current,next){
  const s=auth_(token,'admin'),p=PropertiesService.getScriptProperties();
  if(!same_(hash_(String(current||''),p.getProperty('TC_ADMIN_SALT')),p.getProperty('TC_ADMIN_HASH')))throw new Error('Current password is incorrect.');
  if(String(next||'').length<12||next===current)throw new Error('New password must be different and at least 12 characters.');
  setAdmin_(next);p.setProperty('TC_ADMIN_VERSION',String(Number(p.getProperty('TC_ADMIN_VERSION')||'1')+1));
  audit_(s.email,'Changed admin password',{});return true;
}
function setEnquiryStatus(token,row,status){
  auth_(token,'admin');if(!['New','Contacted','In progress','Closed'].includes(status))throw new Error('Invalid status.');
  const sh=db_().getSheetByName('CustomerEnquiries'),n=Number(row);
  if(!Number.isInteger(n)||n<2||n>sh.getLastRow())throw new Error('Enquiry record not found.');
  sh.getRange(n,8).setValue(status);audit_('Administrator','Changed enquiry status',{row:n,status});return true;
}
function public_(){
  const o={};['emails','phone','whatsapp','facebook','instagram','linkedin','youtube','address'].forEach(k=>{
    try{o[k]=JSON.parse(getSetting_(k)||(k==='emails'?'[]':'""'));}catch(e){o[k]=k==='emails'?[]:'';}
  });return o;
}
function setAdmin_(v){
  const salt=Utilities.getUuid(),p=PropertiesService.getScriptProperties();
  p.setProperties({TC_ADMIN_SALT:salt,TC_ADMIN_HASH:hash_(v,salt)});
}
function hash_(v,s){
  let x=s+'|'+v;
  for(let i=0;i<1800;i++)x=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,x,Utilities.Charset.UTF_8).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
  return x;
}
function same_(a,b){
  a=String(a);b=String(b);if(a.length!==b.length)return false;
  let z=0;for(let i=0;i<a.length;i++)z|=a.charCodeAt(i)^b.charCodeAt(i);return z===0;
}
function newToken_(area,email){
  const t=Utilities.getUuid()+Utilities.getUuid(),v=area==='admin'?(PropertiesService.getScriptProperties().getProperty('TC_ADMIN_VERSION')||'1'):'customer';
  CacheService.getScriptCache().put('tc_'+t,JSON.stringify({area,email,exp:Date.now()+CFG.hours*3600000,version:v}),CFG.hours*3600);return t;
}
function auth_(t,area){
  let s;try{s=JSON.parse(CacheService.getScriptCache().get('tc_'+t)||'null');}catch(e){}
  if(!s||s.area!==area||s.exp<Date.now()||(area==='admin'&&s.version!==(PropertiesService.getScriptProperties().getProperty('TC_ADMIN_VERSION')||'1')))throw new Error('Session expired. Please sign in again.');
  return s;
}
function logout(token){CacheService.getScriptCache().remove('tc_'+token);return true;}
function db_(){
  const p=PropertiesService.getScriptProperties();let id=p.getProperty('TC_DATABASE_ID');
  if(!id){
    const lock=LockService.getScriptLock();lock.waitLock(30000);
    try{
      id=p.getProperty('TC_DATABASE_ID');
      if(!id){
        const ss=SpreadsheetApp.create('Total Control Nigeria Database');id=ss.getId();p.setProperty('TC_DATABASE_ID',id);
        ensureSheets_(ss);
        p.setProperties({TC_ADMIN_SALT:INITIAL_ADMIN_SALT,TC_ADMIN_HASH:INITIAL_ADMIN_HASH,TC_ADMIN_VERSION:'1',TC_OWNER_EMAIL:'Administrator'});
      }
    }finally{lock.releaseLock();}
  }
  const ss=SpreadsheetApp.openById(id);ensureSheets_(ss);
  if(!p.getProperty('TC_ADMIN_HASH'))p.setProperties({TC_ADMIN_SALT:INITIAL_ADMIN_SALT,TC_ADMIN_HASH:INITIAL_ADMIN_HASH,TC_ADMIN_VERSION:'1'});
  if(!p.getProperty('TC_ADMIN_VERSION'))p.setProperty('TC_ADMIN_VERSION','1');
  return ss;
}
function ensureSheets_(ss){
  [['Users',['Created','Name','Email','Phone','Salt','Hash','Status']],
   ['CustomerEnquiries',['Received','User Email','Name','Organisation','Phone','Service','Message','Status']],
   ['Visits',['Timestamp','Visitor ID','Page','Referrer']],
   ['Activity',['Timestamp','Actor','Action','Details']],
   ['Settings',['Key','Value']]].forEach(x=>ensure_(ss,x[0],x[1]));
}
function ensure_(ss,n,h){let sh=ss.getSheetByName(n);if(!sh)sh=ss.insertSheet(n);if(!sh.getLastRow())sh.appendRow(h);sh.setFrozenRows(1);}
function rows_(s){return s.getLastRow()<2?[]:s.getRange(2,1,s.getLastRow()-1,s.getLastColumn()).getValues();}
function getSetting_(k){const r=rows_(db_().getSheetByName('Settings')).find(x=>x[0]===k);return r?r[1]:'';}
function setSetting_(k,v){const sh=db_().getSheetByName('Settings'),r=rows_(sh),i=r.findIndex(x=>x[0]===k);if(i<0)sh.appendRow([k,v]);else sh.getRange(i+2,2).setValue(v);}
function clean_(v,n){return String(v||'').replace(/[<>]/g,'').trim().slice(0,n);}
function date_(v){return v instanceof Date?v.toISOString():String(v||'');}
function audit_(a,b,c){db_().getSheetByName('Activity').appendRow([new Date(),a,b,JSON.stringify(c||{})]);}
