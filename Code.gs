const APP = {
  TITLE: 'Total Control Nigeria Limited — Admin',
  SESSION_HOURS: 6,
  CODE_MINUTES: 10,
  MAX_ADMINS: 4
};

function setupSystem(ownerEmail) {
  ownerEmail = String(ownerEmail || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) throw new Error('Enter a valid owner email address.');
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('TC_DATABASE_ID');
  let ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('Total Control Nigeria — Website Database');
    id = ss.getId();
    props.setProperty('TC_DATABASE_ID', id);
  }
  ensureSheet_(ss, 'Admins', ['Email','Role','Active','Added']);
  ensureSheet_(ss, 'Enquiries', ['Received','Name','Organisation','Email','Phone','Service','Message','Status']);
  ensureSheet_(ss, 'Visits', ['Timestamp','Visitor ID','Page','Referrer']);
  ensureSheet_(ss, 'Activity', ['Timestamp','Email','Action','Details']);
  const sh = ss.getSheetByName('Admins');
  const values = sh.getDataRange().getValues();
  const exists = values.slice(1).some(r => String(r[0]).toLowerCase() === ownerEmail);
  if (!exists) sh.appendRow([ownerEmail,'Owner',true,new Date()]);
  props.setProperty('TC_OWNER_EMAIL', ownerEmail);
  return 'Setup complete. Database spreadsheet created and owner authorised: ' + ownerEmail + '.';
}

function doGet() {
  const page = HtmlService.createTemplateFromFile('index');
  page.GAS_URL = ScriptApp.getService().getUrl();
  return page.evaluate()
    .setTitle('Total Control Nigeria Limited | Engineering & Project Delivery')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  const p = (e && e.parameter) || {};
  const action = String(p.action || '');
  try {
    const ss = database_();
    if (action === 'visit') {
      ss.getSheetByName('Visits').appendRow([new Date(), clean_(p.visitorId,120), clean_(p.page,500), clean_(p.referrer,1000)]);
      return ContentService.createTextOutput('ok');
    }
    if (action === 'enquiry') {
      const name = clean_(p.name,160), email = clean_(p.email,254), message = clean_(p.message,8000);
      if (!name || !email || !message) return ContentService.createTextOutput('missing');
      ss.getSheetByName('Enquiries').appendRow([new Date(),name,clean_(p.organisation,200),email,clean_(p.phone,80),clean_(p.service,160),message,'New']);
      return ContentService.createTextOutput('ok');
    }
    return ContentService.createTextOutput('unknown');
  } catch (err) {
    console.error(err);
    return ContentService.createTextOutput('error');
  }
}

function requestLoginCode(email) {
  email = String(email || '').trim().toLowerCase();
  if (!isAuthorised_(email)) throw new Error('This email is not on the authorised admin list.');
  const cache = CacheService.getScriptCache();
  const throttle = 'tc_login_rate_' + email;
  if (cache.get(throttle)) throw new Error('A code was sent recently. Wait a minute before requesting another.');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('tc_login_code_' + email, code, APP.CODE_MINUTES * 60);
  cache.put(throttle, '1', 60);
  MailApp.sendEmail({to:email,subject:'Your Total Control admin sign-in code',body:'Your one-time admin sign-in code is: ' + code + '\n\nIt expires in 10 minutes. If you did not request it, ignore this email.'});
  return 'A sign-in code has been sent to ' + email + '.';
}

function verifyLogin(email, code) {
  email = String(email || '').trim().toLowerCase();
  code = String(code || '').trim();
  const cache = CacheService.getScriptCache();
  const key = 'tc_login_code_' + email;
  const expected = cache.get(key);
  if (!expected || expected !== code) throw new Error('The code is incorrect or expired.');
  cache.remove(key);
  if (!isAuthorised_(email)) throw new Error('This email is no longer authorised.');
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('tc_session_' + token, JSON.stringify({email:email,expires:Date.now()+APP.SESSION_HOURS*3600000}), APP.SESSION_HOURS*3600);
  audit_(email,'Successful sign-in',{});
  return {token:token,email:email,expiresIn:APP.SESSION_HOURS*3600};
}

function getDashboard(token) {
  const session = requireSession_(token);
  const ss = database_();
  const enquirySheet = ss.getSheetByName('Enquiries');
  const enquiries = readRows_(enquirySheet).map((r,i)=>({rowNumber:i+2,row:r})).reverse().slice(0,250);
  const visits = readRows_(ss.getSheetByName('Visits')).reverse().slice(0,500);
  const admins = readRows_(ss.getSheetByName('Admins'));
  const activity = readRows_(ss.getSheetByName('Activity')).reverse().slice(0,200);
  const now = Date.now(), day = now-86400000, week = now-7*86400000, month = now-30*86400000;
  const recentVisits = visits.filter(r => new Date(r[0]).getTime() >= month);
  return {
    email:session.email, role:getRole_(session.email),
    counts:{
      views30:recentVisits.length,
      enquiries:enquiries.length,
      admins:admins.filter(r => String(r[2]).toLowerCase() === 'true').length,
      actions30:activity.filter(r => new Date(r[0]).getTime() >= month).length,
      today:recentVisits.filter(r=>new Date(r[0]).getTime()>=day).length,
      week:recentVisits.filter(r=>new Date(r[0]).getTime()>=week).length,
      unique:new Set(recentVisits.map(r=>String(r[1])).filter(Boolean)).size
    },
    enquiries:enquiries.slice(0,100).map(o=>({rowNumber:o.rowNumber,date:dateText_(o.row[0]),name:o.row[1],organisation:o.row[2],email:o.row[3],phone:o.row[4],service:o.row[5],message:o.row[6],status:o.row[7]})),
    visits:recentVisits.slice(0,100).map(r=>({date:dateText_(r[0]),visitor:r[1],page:r[2],referrer:r[3]})),
    admins:admins.map(r=>({email:r[0],role:r[1],active:String(r[2]).toLowerCase()==='true',added:dateText_(r[3])})),
    activity:activity.map(r=>({date:dateText_(r[0]),email:r[1],action:r[2],details:r[3]}))
  };
}

function changeEnquiryStatus(token, rowNumber, status) {
  const s = requireSession_(token);
  if (!canEdit_(s.email)) throw new Error('You do not have permission to edit enquiries.');
  const allowed = ['New','Contacted','In progress','Closed'];
  if (allowed.indexOf(status) < 0) throw new Error('Invalid status.');
  const sh = database_().getSheetByName('Enquiries');
  const row = Number(rowNumber);
  if (row < 2 || row > sh.getLastRow()) throw new Error('Enquiry not found.');
  sh.getRange(row,8).setValue(status);
  audit_(s.email,'Updated enquiry status',{row:row,status:status});
  return true;
}

function addAuthorisedEmail(token, email, role) {
  const s = requireSession_(token);
  if (getRole_(s.email) !== 'Owner') throw new Error('Only the owner can manage authorised accounts.');
  email = String(email||'').trim().toLowerCase();
  role = role === 'Viewer' ? 'Viewer' : 'Admin';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
  const sh = database_().getSheetByName('Admins');
  const rows = sh.getDataRange().getValues();
  if (rows.slice(1).some(r=>String(r[0]).toLowerCase()===email)) throw new Error('That email is already listed.');
  const activeCount = rows.slice(1).filter(r=>String(r[2]).toLowerCase()==='true').length;
  if (activeCount >= APP.MAX_ADMINS) throw new Error('The company account limit is four authorised emails.');
  sh.appendRow([email,role,true,new Date()]);
  audit_(s.email,'Added authorised email',{email:email,role:role});
  return true;
}

function setAdminActive(token, email, active) {
  const s = requireSession_(token);
  if (getRole_(s.email) !== 'Owner') throw new Error('Only the owner can manage authorised accounts.');
  email = String(email||'').toLowerCase();
  if (email === s.email && !active) throw new Error('You cannot disable your own owner account.');
  const sh = database_().getSheetByName('Admins'), rows=sh.getDataRange().getValues();
  for (let i=1;i<rows.length;i++) if (String(rows[i][0]).toLowerCase()===email) {
    sh.getRange(i+1,3).setValue(!!active);
    audit_(s.email,active?'Enabled admin email':'Disabled admin email',{email:email});
    return true;
  }
  throw new Error('Account not found.');
}

function logout(token) {
  const s = getSession_(token);
  if (s) audit_(s.email,'Signed out',{});
  CacheService.getScriptCache().remove('tc_session_'+token);
  return true;
}

function database_() {
  const id=PropertiesService.getScriptProperties().getProperty('TC_DATABASE_ID');
  if (!id) throw new Error('Run setupSystem(ownerEmail) once from the Apps Script editor first.');
  return SpreadsheetApp.openById(id);
}
function ensureSheet_(ss,name,headers) {
  let sh=ss.getSheetByName(name);
  if (!sh) sh=ss.insertSheet(name);
  if (sh.getLastRow()===0) sh.appendRow(headers);
  sh.setFrozenRows(1);
  return sh;
}
function readRows_(sh) {
  if (!sh || sh.getLastRow()<2) return [];
  return sh.getRange(2,1,sh.getLastRow()-1,sh.getLastColumn()).getValues();
}
function clean_(v,max) { return String(v||'').replace(/[<>]/g,'').trim().slice(0,max); }
function dateText_(v) { return v instanceof Date ? v.toISOString() : String(v||''); }
function getSession_(token) {
  if (!token) return null;
  try { return JSON.parse(CacheService.getScriptCache().get('tc_session_'+token)||'null'); } catch(e) { return null; }
}
function requireSession_(token) {
  const s=getSession_(token);
  if (!s || s.expires<Date.now()) throw new Error('Your session expired. Please sign in again.');
  if (!isAuthorised_(s.email)) throw new Error('Your account is no longer authorised.');
  return s;
}
function isAuthorised_(email) {
  const sh=database_().getSheetByName('Admins');
  return readRows_(sh).some(r=>String(r[0]).toLowerCase()===email && String(r[2]).toLowerCase()==='true');
}
function getRole_(email) {
  const r=readRows_(database_().getSheetByName('Admins')).find(x=>String(x[0]).toLowerCase()===email);
  return r?String(r[1]):'';
}
function canEdit_(email) { return ['Owner','Admin'].indexOf(getRole_(email))>=0; }
function audit_(email,action,details) {
  database_().getSheetByName('Activity').appendRow([new Date(),email,action,JSON.stringify(details||{})]);
}
