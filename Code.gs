const APP = { TITLE: 'Total Control Nigeria Limited', SESSION_HOURS: 6, MAX_CONTACT_EMAILS: 4 };

function setupSystem(ownerEmail, initialPassword) {
  ownerEmail = String(ownerEmail || '').trim().toLowerCase();
  initialPassword = String(initialPassword || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) throw new Error('Enter a valid owner email address.');
  if (initialPassword.length < 10) throw new Error('Choose an admin password with at least 10 characters.');
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('TC_DATABASE_ID');
  let ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else { ss = SpreadsheetApp.create('Total Control Nigeria — Website Database'); id = ss.getId(); props.setProperty('TC_DATABASE_ID', id); }
  ensureSheet_(ss, 'Enquiries', ['Received','Name','Organisation','Email','Phone','Service','Message','Status']);
  ensureSheet_(ss, 'Visits', ['Timestamp','Visitor ID','Page','Referrer']);
  ensureSheet_(ss, 'Activity', ['Timestamp','Admin','Action','Details']);
  if (!props.getProperty('TC_PASSWORD_HASH')) setPassword_(initialPassword);
  props.setProperty('TC_OWNER_EMAIL', ownerEmail);
  if (!props.getProperty('TC_CONTACT_EMAILS')) props.setProperty('TC_CONTACT_EMAILS', '[]');
  return 'Setup complete. Website database is ready and the admin password has been configured.';
}

function doGet() {
  const page = HtmlService.createTemplateFromFile('index');
  page.GAS_URL = ScriptApp.getService().getUrl();
  page.CONTACT_EMAILS = JSON.stringify(getContactEmails_());
  return page.evaluate().setTitle('Total Control Nigeria Limited | Engineering & Project Delivery').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  const p = (e && e.parameter) || {}, action = String(p.action || '');
  try {
    const ss = database_();
    if (action === 'visit') {
      ss.getSheetByName('Visits').appendRow([new Date(), clean_(p.visitorId,120), clean_(p.page,500), clean_(p.referrer,1000)]);
      return ContentService.createTextOutput('ok');
    }
    if (action === 'enquiry') {
      const name=clean_(p.name,160), email=clean_(p.email,254), message=clean_(p.message,8000);
      if (!name || !email || !message) return ContentService.createTextOutput('missing');
      ss.getSheetByName('Enquiries').appendRow([new Date(),name,clean_(p.organisation,200),email,clean_(p.phone,80),clean_(p.service,160),message,'New']);
      return ContentService.createTextOutput('ok');
    }
    return ContentService.createTextOutput('unknown');
  } catch(err) { console.error(err); return ContentService.createTextOutput('error'); }
}

function loginWithPassword(password) {
  const props=PropertiesService.getScriptProperties(), salt=props.getProperty('TC_PASSWORD_SALT'), hash=props.getProperty('TC_PASSWORD_HASH');
  if (!salt || !hash) throw new Error('Admin setup is incomplete. Run setupSystem(ownerEmail, initialPassword) in Apps Script.');
  const cache=CacheService.getScriptCache(), throttle='tc_password_login_lock';
  if (cache.get(throttle)) throw new Error('Too many attempts. Wait one minute and try again.');
  const supplied=hashPassword_(String(password || ''),salt);
  if (!constantTimeEqual_(supplied,hash)) { cache.put(throttle,'1',60); throw new Error('Incorrect admin password.'); }
  const email=PropertiesService.getScriptProperties().getProperty('TC_OWNER_EMAIL') || 'Admin';
  const token=Utilities.getUuid()+Utilities.getUuid();
  cache.put('tc_session_'+token,JSON.stringify({email:email,expires:Date.now()+APP.SESSION_HOURS*3600000,passwordVersion:props.getProperty('TC_PASSWORD_VERSION')||'1'}),APP.SESSION_HOURS*3600);
  audit_(email,'Successful password sign-in',{});
  return {token:token,email:email,expiresIn:APP.SESSION_HOURS*3600};
}

function changeAdminPassword(token, currentPassword, newPassword) {
  const s=requireSession_(token);
  const props=PropertiesService.getScriptProperties();
  const oldHash=hashPassword_(String(currentPassword||''),props.getProperty('TC_PASSWORD_SALT')||'');
  if (!constantTimeEqual_(oldHash,props.getProperty('TC_PASSWORD_HASH')||'')) throw new Error('Current password is incorrect.');
  newPassword=String(newPassword||'');
  if (newPassword.length<10) throw new Error('New password must contain at least 10 characters.');
  if (newPassword===String(currentPassword||'')) throw new Error('Choose a different password.');
  setPassword_(newPassword);
  const version=String(Number(props.getProperty('TC_PASSWORD_VERSION')||'1')+1);
  props.setProperty('TC_PASSWORD_VERSION',version);
  CacheService.getScriptCache().removeAll([]); // Existing sessions are rejected by the version check below.
  audit_(s.email,'Changed admin password',{});
  return 'Admin password changed. Sign in again with the new password.';
}

function getDashboard(token) {
  const session=requireSession_(token), ss=database_();
  const enquiries=readRows_(ss.getSheetByName('Enquiries')).map((r,i)=>({rowNumber:i+2,row:r})).reverse().slice(0,250);
  const visits=readRows_(ss.getSheetByName('Visits')).reverse().slice(0,500);
  const activity=readRows_(ss.getSheetByName('Activity')).reverse().slice(0,200);
  const now=Date.now(), day=now-86400000, week=now-7*86400000, month=now-30*86400000;
  const recent=visits.filter(r=>new Date(r[0]).getTime()>=month);
  return {email:session.email,counts:{views30:recent.length,enquiries:enquiries.length,actions30:activity.filter(r=>new Date(r[0]).getTime()>=month).length,today:recent.filter(r=>new Date(r[0]).getTime()>=day).length,week:recent.filter(r=>new Date(r[0]).getTime()>=week).length,unique:new Set(recent.map(r=>String(r[1])).filter(Boolean)).size},
    enquiries:enquiries.slice(0,100).map(o=>({rowNumber:o.rowNumber,date:dateText_(o.row[0]),name:o.row[1],organisation:o.row[2],email:o.row[3],phone:o.row[4],service:o.row[5],message:o.row[6],status:o.row[7]})),
    visits:recent.slice(0,100).map(r=>({date:dateText_(r[0]),visitor:r[1],page:r[2],referrer:r[3]})),
    activity:activity.map(r=>({date:dateText_(r[0]),email:r[1],action:r[2],details:r[3]})), contactEmails:getContactEmails_()};
}

function saveContactEmails(token, emails) {
  const s=requireSession_(token);
  if (!Array.isArray(emails)) throw new Error('Invalid email list.');
  const clean=emails.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
  if (clean.length>APP.MAX_CONTACT_EMAILS) throw new Error('You can publish up to four contact email addresses.');
  const unique=[];
  clean.forEach(email=>{if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email address: '+email);if(unique.indexOf(email)<0)unique.push(email);});
  PropertiesService.getScriptProperties().setProperty('TC_CONTACT_EMAILS',JSON.stringify(unique));
  audit_(s.email,'Updated public contact emails',{count:unique.length});
  return unique;
}

function changeEnquiryStatus(token,rowNumber,status) {
  const s=requireSession_(token), allowed=['New','Contacted','In progress','Closed'];
  if(allowed.indexOf(status)<0)throw new Error('Invalid status.');
  const sh=database_().getSheetByName('Enquiries'), row=Number(rowNumber);
  if(row<2||row>sh.getLastRow())throw new Error('Enquiry not found.');
  sh.getRange(row,8).setValue(status);audit_(s.email,'Updated enquiry status',{row:row,status:status});return true;
}
function logout(token) { const s=getSession_(token);if(s)audit_(s.email,'Signed out',{});CacheService.getScriptCache().remove('tc_session_'+token);return true; }
function setPassword_(password) {
  const salt=Utilities.getUuid()+Utilities.getUuid();
  const props=PropertiesService.getScriptProperties();
  props.setProperty('TC_PASSWORD_SALT',salt);props.setProperty('TC_PASSWORD_HASH',hashPassword_(password,salt));
  if(!props.getProperty('TC_PASSWORD_VERSION'))props.setProperty('TC_PASSWORD_VERSION','1');
}
function hashPassword_(password,salt) {
  const bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,salt+'|'+password,Utilities.Charset.UTF_8);
  return bytes.map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}
function constantTimeEqual_(a,b) {
  a=String(a);b=String(b);if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0;
}
function getContactEmails_(){try{return JSON.parse(PropertiesService.getScriptProperties().getProperty('TC_CONTACT_EMAILS')||'[]').slice(0,4);}catch(e){return [];}}
function database_(){const id=PropertiesService.getScriptProperties().getProperty('TC_DATABASE_ID');if(!id)throw new Error('Run setupSystem(ownerEmail, initialPassword) once from Apps Script.');return SpreadsheetApp.openById(id);}
function ensureSheet_(ss,name,headers){let sh=ss.getSheetByName(name);if(!sh)sh=ss.insertSheet(name);if(sh.getLastRow()===0)sh.appendRow(headers);sh.setFrozenRows(1);return sh;}
function readRows_(sh){if(!sh||sh.getLastRow()<2)return [];return sh.getRange(2,1,sh.getLastRow()-1,sh.getLastColumn()).getValues();}
function clean_(v,max){return String(v||'').replace(/[<>]/g,'').trim().slice(0,max);}
function dateText_(v){return v instanceof Date?v.toISOString():String(v||'');}
function getSession_(token){if(!token)return null;try{return JSON.parse(CacheService.getScriptCache().get('tc_session_'+token)||'null');}catch(e){return null;}}
function requireSession_(token){
  const s=getSession_(token),version=PropertiesService.getScriptProperties().getProperty('TC_PASSWORD_VERSION')||'1';
  if(!s||s.expires<Date.now()||s.passwordVersion!==version)throw new Error('Your session expired. Sign in again.');
  return s;
}
function audit_(email,action,details){database_().getSheetByName('Activity').appendRow([new Date(),email,action,JSON.stringify(details||{})]);}
