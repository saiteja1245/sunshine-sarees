const json = (data, status = 200) => Response.json(data, {
  status,
  headers: {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
class RequestError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const fail = (status, message, code) => { throw new RequestError(status, message, code); };
const query = (db, statement, ...params) => db.prepare(statement).bind(...params);
const asText = (value, max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const addrFields = 'id, name, phone, line1, line2, city, region, postal_code, country';
const customerEmailFields = `COALESCE(contact_email,email) AS email,
  CASE WHEN contact_email IS NULL THEN email_verified ELSE 1 END AS email_verified,
  contact_email IS NOT NULL AS email_contact_only`;
const checkoutOrigin = 'https://sunshinesarees.in';
const orderIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

const sessionCookie = '__Host-sunshine_session';
const uiOrigin = 'https://sunshinesarees.in';
const googleCookie = '__Host-sunshine_google';
const googleCallbackPath = '/api/auth/google/callback';
const phonePattern = /^[1-9]\d{7,14}$/;
const encoder = new TextEncoder();

async function sha(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}

function cookieValue(request,name) {
  const prefix = name+'=';
  return (request.headers.get('cookie') || '').split(/;\s*/).find(part => part.startsWith(prefix))?.slice(prefix.length);
}

function browserToken(request) {
  const token = cookieValue(request,sessionCookie);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function setAuthCookie(response,name,value,maxAge) {
  response.headers.append('Set-Cookie',name+'='+value+'; Path=/; Max-Age='+maxAge+'; Secure; HttpOnly; SameSite=Lax');
}

// Grant manager tools only to a fresh sign-in that verified the chosen mailbox.
// Profile contact fields, linked phones and sessions predating this change do not qualify.
const managerDigest='62017d5253c5ddfa5c56dc5df9a441b78aa62110e3cda3efdffbd9a33fe4c2de';
async function sessionStatement(db,accountId,phone='',verifiedLogin='') {
  const token = crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,'');
  const permitted=verifiedLogin && await sha(verifiedLogin.toLowerCase())===managerDigest;
  const statement = query(db,`INSERT INTO customer_sessions(token_hash,user_id,phone,expires_at,owner_login)
    VALUES(?,?,?,unixepoch()+2592000,EXISTS(SELECT 1 FROM email_identities WHERE user_id=? AND email=?))`,
    await sha(token),accountId,phone,accountId,permitted?verifiedLogin:null);
  return {token,statement};
}

async function identity(request,db) {
  const token = browserToken(request);
  if (!token) return null;
  return query(db,`SELECT sessions.user_id AS id, sessions.owner_login, mobile.phone, email.email
    FROM customer_sessions sessions
    LEFT JOIN mobile_identities mobile ON mobile.user_id=sessions.user_id
    LEFT JOIN email_identities email ON email.user_id=sessions.user_id
    WHERE sessions.token_hash=? AND sessions.expires_at>unixepoch()`,await sha(token)).first();
}

function mobileNumber(value) {
  const number = asText(value,32).replace(/[ ()-]/g,'');
  if (/^[6-9]\d{9}$/.test(number)) return '91'+number;
  if (/^91[6-9]\d{9}$/.test(number)) return number;
  if (number.startsWith('+') && phonePattern.test(number.slice(1))) return number.slice(1);
  return '';
}

async function msg91(env,url,data,otpChannel) {
  const response = await fetch(url,{
    method:'POST',headers:{authkey:env.MSG91_AUTH_KEY.trim(),Accept:'application/json','Content-Type':'application/json'},
    body:JSON.stringify(data),signal:AbortSignal.timeout(10_000)
  });
  if (otpChannel) {
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.type!=='success' || !asText(result.message,250)) {
      const message = asText(result?.message,500);
      const knownReasons = [
        [/authkey|invalid auth|authentication|unauthorized/i,'authentication'],
        [/widget.+(?:not found|invalid)|invalid.+widget/i,'widget_id'],
        [/captcha/i,'captcha'],
        [/exist|user not found/i,'user_validation'],
        [/credit|balance/i,'credits'],
        [/whitelist|denied ip|ip (?:not|blocked|restricted)/i,'ip_restriction'],
        [/disabled|channel|template|sender|flow|domain/i,'channel_configuration'],
        [/invalid (?:email|mobile|identifier)/i,'invalid_recipient']
      ];
      const category = knownReasons.find(([pattern]) => pattern.test(message))?.[1] ||
        (result ? 'provider_rejection':'invalid_provider_response');
      console.error('MSG91 OTP send rejected',otpChannel,response.status,category);
      return null;
    }
    return result;
  }
  if (!response.ok) throw new Error('SMS provider request failed.');
  return response.json();
}

function otpAvailable(env) {
  return Boolean(env.MSG91_AUTH_KEY && env.MSG91_WIDGET_ID && env.OTP_RATE_LIMIT_SECRET);
}

async function rateLimit(env,key,limit,minutes) {
  const digest = await sha(env.OTP_RATE_LIMIT_SECRET+'|'+key);
  const row = await query(env.DB,`INSERT INTO verification_limits(key,requests,resets_at)
    VALUES(?,1,unixepoch()+?) ON CONFLICT(key) DO UPDATE SET
      requests=CASE WHEN resets_at<=unixepoch() THEN 1 ELSE requests+1 END,
      resets_at=CASE WHEN resets_at<=unixepoch() THEN unixepoch()+? ELSE resets_at END
    RETURNING requests`,digest,minutes*60,minutes*60).first();
  if (row.requests>limit) fail(429,'Too many requests. Try again later.');
}

async function startVerification(request,env,user) {
  if (!otpAvailable(env)) fail(503,'Verification codes are not available yet.');
  const data = await readJson(request);
  if (!['email','phone'].includes(data.channel) || !['signin','link','history'].includes(data.intent)) {
    fail(400,'Choose how to receive your code.');
  }
  const linking = data.intent === 'link' || data.intent === 'history';
  if (linking) await customer(env.DB,user);
  else if (user) fail(409,'Sign out before signing in to another account.');
  const email = data.channel === 'email';
  const target = email ? asText(data.value,254).toLowerCase() : mobileNumber(data.value);
  if (email ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target) : !target) {
    fail(400,email?'Enter a valid email address.':'Enter a mobile number with its country code, such as +91.');
  }
  if ('profileKey' in data && (data.intent!=='link' || email || user.phone ||
      data.profileKey!==await sha('profile:'+user.id) ||
      !await query(env.DB,'SELECT 1 FROM customers WHERE id=? AND pending_mobile=?',user.id,target).first())) {
    fail(409,'Your saved number changed. Check the number before requesting a code.','profile_changed');
  }
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  await rateLimit(env,'ip:'+ip,12,15);
  await rateLimit(env,'target:'+target,3,15);
  await rateLimit(env,'channel:'+data.channel,100,15);
  await env.DB.batch([
    query(env.DB,'DELETE FROM verification_challenges WHERE expires_at<=unixepoch()'),
    query(env.DB,'DELETE FROM verification_limits WHERE resets_at<=unixepoch()'),
    query(env.DB,'DELETE FROM customer_sessions WHERE expires_at<=unixepoch()')
  ]);
  const response = await msg91(env,'https://api.msg91.com/api/v5/widget/sendOtp',{
    widgetId:env.MSG91_WIDGET_ID.trim(),identifier:target
  },data.channel).catch(error => {
    console.error('MSG91 OTP send failed',data.channel,error?.name==='TimeoutError'?'provider_timeout':'network_error');
    return null;
  });
  const providerRequest = response?.type==='success' && asText(response.message,250);
  if (!providerRequest) fail(502,'Could not send a code. Try again shortly.');
  const id = crypto.randomUUID();
  await query(env.DB,`INSERT INTO verification_challenges(id,channel,target,user_id,provider_request,expires_at,history_session)
    VALUES(?,?,?,?,?,unixepoch()+300,?)`,id,data.channel,target,linking?user.id:null,providerRequest,
    data.intent==='history'?await sha(browserToken(request)):null).run();
  return json({challengeId:id});
}

async function verifiedIdentity(db,challenge) {
  const {channel,target,user_id:linkTo} = challenge;
  const email = channel==='email';
  const table = email ? 'email_identities' : 'mobile_identities';
  const field = email ? 'email' : 'phone';
  const find = () => query(db,`SELECT user_id FROM ${table} WHERE ${field}=?`,target).first();
  const existing = await find();
  if (existing) {
    if (linkTo && existing.user_id!==linkTo) fail(409,'This contact is already linked to another account.');
    return existing.user_id;
  }

  // Recover a previously verified email only when it identifies one unambiguous account.
  let priorId;
  if (email) {
    const matches = await query(db,`SELECT id FROM customers WHERE email_verified=1 AND lower(trim(email))=? LIMIT 2`,target).all();
    if (matches.results.length>1) fail(409,'This email matches multiple accounts. Contact Sunshine Sarees for help.');
    priorId = matches.results[0]?.id;
    if (linkTo && priorId && priorId!==linkTo) fail(409,'This email is already linked to another account.');
  }
  const accountId = linkTo || priorId || 'customer:'+crypto.randomUUID();
  await query(db,`INSERT OR IGNORE INTO ${table}(${field},user_id) VALUES(?,?)`,target,accountId).run();
  const saved = await find();
  if (!saved || (linkTo && saved.user_id!==linkTo)) fail(409,'This contact or account is already linked.');
  return saved.user_id;
}

async function linkVerifiedEmail(db,userId,email) {
  // A verified delivery contact does not take over an existing email sign-in.
  const isLoginEmail = 'EXISTS (SELECT 1 FROM email_identities WHERE email=? AND user_id=?)';
  const [,login,contact] = await db.batch([
    query(db,`INSERT OR IGNORE INTO email_identities(email,user_id)
      SELECT ?,? WHERE NOT EXISTS (
        SELECT 1 FROM customers WHERE email_verified=1 AND lower(trim(email))=? AND id<>?
      )`,email,userId,email,userId),
    query(db,`UPDATE customers SET email=?,email_verified=1,contact_email=NULL,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND ${isLoginEmail} RETURNING id`,email,userId,email,userId),
    query(db,`UPDATE customers SET contact_email=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND NOT ${isLoginEmail} RETURNING id`,email,userId,email,userId)
  ]);
  if (!login.results.length && !contact.results.length) fail(409,'Create your Sunshine Sarees account first.');
  return contact.results.length>0;
}

async function finishVerification(request,env,user) {
  if (!otpAvailable(env)) fail(503,'Verification codes are not available yet.');
  const {challengeId,code,confirmHistory} = await readJson(request);
  if (confirmHistory===true && !user) fail(401,'Sign in to continue.');
  if (typeof challengeId !== 'string' || !/^[a-f0-9-]{36}$/.test(challengeId) ||
      typeof code !== 'string' || !/^\d{4,8}$/.test(code)) fail(400,'Enter the verification code.');
  await rateLimit(env,'verify:'+ (request.headers.get('cf-connecting-ip') || 'unknown'),30,15);
  const challenge = await query(env.DB,`UPDATE verification_challenges SET attempts=attempts+1
    WHERE id=? AND expires_at>unixepoch() AND used=0 AND attempts<5 AND user_id IS ? AND history_session IS ?
    RETURNING *`,challengeId,user?.id ?? null,confirmHistory===true?await sha(browserToken(request)):null).first();
  if (!challenge) fail(400,'This code has expired. Request a new one.');
  const response = await msg91(env,'https://api.msg91.com/api/v5/widget/verifyOtp',{
    widgetId:env.MSG91_WIDGET_ID.trim(),reqId:challenge.provider_request,otp:code
  }).catch(()=>null);
  if (response?.type!=='success') fail(400,'The code could not be verified.');
  const claimed = await query(env.DB,`UPDATE verification_challenges SET used=1
    WHERE id=? AND used=0 AND expires_at>unixepoch()`,challengeId).run();
  if (!claimed.meta.changes) fail(400,'Request another verification code.');
  if (challenge.history_session) return showVerifiedHistory(env.DB,user,challenge);
  if (challenge.user_id && challenge.channel==='email') {
    const contactOnly = await linkVerifiedEmail(env.DB,challenge.user_id,challenge.target);
    return json({verified:true,contactOnly});
  }
  const accountId = await verifiedIdentity(env.DB,challenge);
  if (challenge.channel==='email') {
    await query(env.DB,`UPDATE customers SET email=?,email_verified=1,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
      challenge.target,accountId).run();
  }
  if (challenge.user_id) return json({verified:true});

  const {token,statement} = await sessionStatement(env.DB,accountId,challenge.channel==='phone'?challenge.target:'',challenge.channel==='email'?challenge.target:'');
  const [, profile] = await env.DB.batch([
    statement,
    query(env.DB,'SELECT name FROM customers WHERE id=?',accountId)
  ]);
  const name = profile.results[0]?.name;
  const responseBody = json({verified:true,hasProfile:profile.results.length>0,name:name || ''});
  setAuthCookie(responseBody,sessionCookie,token,2592000);
  return responseBody;
}

async function signOut(request,db) {
  const token = browserToken(request);
  if (token) await query(db,'DELETE FROM customer_sessions WHERE token_hash=?',await sha(token)).run();
  const response = json({signedOut:true});
  setAuthCookie(response,sessionCookie,'',0);
  return response;
}

function googleAvailable(env,request) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim() || '';
  return new URL(request.url).origin===uiOrigin &&
    /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId) &&
    Boolean(env.GOOGLE_CLIENT_SECRET?.trim());
}

function googleRedirect(location) {
  return new Response(null,{status:303,headers:{
    Location:location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'
  }});
}

function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

function decodeBase64Url(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid token encoding.');
  return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),character=>character.charCodeAt(0));
}

function googleReturn(value) {
  if (value==='/#checkout') return value;
  if(typeof value==='string'&&/^\/#\/studio\/try-on\/\d{1,25}$/.test(value))return value;
  const prefix = '/#/order-confirmation/';
  if (value?.startsWith(prefix) && orderIdPattern.test(value.slice(prefix.length))) return value;
  return '/#account';
}

async function startGoogle(request,env,user) {
  if (!googleAvailable(env,request)) return googleRedirect('/?google_signin=unavailable#account');

  const form = new URLSearchParams(new TextDecoder().decode(await body(request,1024)));
  const returnTo = googleReturn(form.get('returnTo'));
  if (user) return googleRedirect(returnTo==='/#account' ? '/?google_signin=success' : returnTo);
  const random = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const [state,verifier,nonce] = [random(),random(),random()];
  const expires = Math.floor(Date.now()/1000)+600;
  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(verifier))));
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search = new URLSearchParams({
    client_id:env.GOOGLE_CLIENT_ID.trim(),redirect_uri:uiOrigin+googleCallbackPath,
    response_type:'code',scope:'openid email profile',access_type:'online',
    state,nonce,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'
  });
  const response = googleRedirect(auth.href);
  setAuthCookie(response,googleCookie,[state,verifier,nonce,expires,encodeURIComponent(returnTo)].join('.'),600);
  return response;
}

class GoogleSignInError extends Error {
  constructor(stage,reason) {
    super('Google sign-in could not be completed.');
    this.stage = stage;
    this.reason = reason;
  }
}

async function googleResponse(url,options,stage) {
  let response;
  try {
    response = await fetch(url,{...options,redirect:'manual'});
  } catch(error) {
    const reason = ['TimeoutError','AbortError'].includes(error?.name) ? 'timeout' : 'request_failed';
    throw new GoogleSignInError(stage,reason);
  }
  const payload = await response.json().catch(()=>null);
  if (!response.ok) {
    const known = ['invalid_client','unauthorized_client','invalid_grant','invalid_request'];
    const reason = known.includes(payload?.error) ? payload.error : 'http_'+response.status;
    throw new GoogleSignInError(stage,reason);
  }
  if (!payload || typeof payload!=='object') throw new GoogleSignInError(stage,'invalid_json');
  return payload;
}

async function googleClaims(env,code,verifier,nonce) {
  const clientId = env.GOOGLE_CLIENT_ID.trim();
  const form = new URLSearchParams({code,client_id:clientId,client_secret:env.GOOGLE_CLIENT_SECRET.trim(),
    redirect_uri:uiOrigin+googleCallbackPath,grant_type:'authorization_code',code_verifier:verifier});
  const {id_token:token} = await googleResponse('https://oauth2.googleapis.com/token',{
    method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},
    body:form.toString(),signal:AbortSignal.timeout(10_000)
  },'token_exchange');
  if (typeof token!=='string' || token.length>8192) throw new GoogleSignInError('id_token','missing_token');
  const parts = token.split('.');
  if (parts.length!==3) throw new GoogleSignInError('id_token','invalid_encoding');
  const [headerPart,claimsPart,signature] = parts;
  const decode = part => JSON.parse(new TextDecoder().decode(decodeBase64Url(part)));
  const header = decode(headerPart);
  const claims = decode(claimsPart);
  const now = Math.floor(Date.now()/1000);
  if (header.alg!=='RS256' || typeof header.kid!=='string' ||
      !['https://accounts.google.com','accounts.google.com'].includes(claims.iss) ||
      claims.aud!==clientId || (claims.azp!==undefined && claims.azp!==clientId) ||
      claims.nonce!==nonce || !Number.isInteger(claims.exp) || claims.exp<=now ||
      !Number.isInteger(claims.iat) || claims.iat>now+60 ||
      typeof claims.sub!=='string' || !/^[A-Za-z0-9._-]{1,255}$/.test(claims.sub)) {
    throw new GoogleSignInError('id_token','invalid_claims');
  }
  const {keys} = await googleResponse('https://www.googleapis.com/oauth2/v3/certs',{
    headers:{Accept:'application/json'},signal:AbortSignal.timeout(5_000)
  },'signing_keys');
  const jwk = Array.isArray(keys) && keys.find(key => key?.kid===header.kid && key.kty==='RSA' && key.use==='sig');
  if (!jwk) throw new GoogleSignInError('signing_keys','key_missing');
  const algorithm = 'RSASSA-PKCS1-v1_5';
  let verified;
  try {
    const key = await crypto.subtle.importKey('jwk',jwk,{name:algorithm,hash:'SHA-256'},false,['verify']);
    verified = await crypto.subtle.verify(algorithm,key,decodeBase64Url(signature),encoder.encode(headerPart+'.'+claimsPart));
  } catch { throw new GoogleSignInError('id_token','verification_failed'); }
  if (!verified) throw new GoogleSignInError('id_token','invalid_signature');
  return claims;
}

async function googleCustomer(db,claims,email) {
  const existing = await query(db,'SELECT user_id FROM google_identities WHERE subject=?',claims.sub).first();
  if (existing) return existing.user_id;
  const accountId = 'customer:'+crypto.randomUUID();
  const name = asText(claims.name,100);
  const loginEmail = email.endsWith('@gmail.com') || asText(claims.hd,253) ? email : '';
  // Google has verified this exact Gmail login. Reuse an existing verified
  // sign-in identity only, never a delivery email or an unrelated Google ID.
  const [,,,,identity] = await db.batch([
    query(db,`INSERT OR IGNORE INTO google_identities(subject,user_id)
      SELECT ?,e.user_id FROM email_identities e JOIN customers c ON c.id=e.user_id
      WHERE e.email=? AND c.email_verified=1 AND lower(trim(c.email))=lower(e.email)
      AND NOT EXISTS (SELECT 1 FROM google_identities WHERE user_id=e.user_id)`,
      claims.sub,claims.email_verified===true && email.endsWith('@gmail.com') ? email : null),
    query(db,`INSERT OR IGNORE INTO google_identities(subject,user_id)
      SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM email_identities WHERE email=?)
      AND NOT EXISTS (SELECT 1 FROM customers WHERE lower(trim(email))=? OR lower(trim(contact_email))=?)`,
      claims.sub,accountId,email,email,email),
    query(db,`INSERT INTO email_identities(email,user_id)
      SELECT ?,user_id FROM google_identities WHERE subject=? AND user_id=? AND ?<>''`,loginEmail,claims.sub,accountId,loginEmail),
    query(db,`INSERT INTO customers(id,email,email_verified,name)
      SELECT user_id,?,?,? FROM google_identities WHERE subject=? AND user_id=? AND ?<>''`,
      loginEmail,loginEmail?1:0,name,claims.sub,accountId,name),
    query(db,'SELECT user_id FROM google_identities WHERE subject=?',claims.sub)
  ]);
  return identity.results[0]?.user_id;
}

async function finishGoogle(request,env,user) {
  const params = new URL(request.url).searchParams;
  const [state,verifier,nonce,expires,encodedReturn] = (cookieValue(request,googleCookie) || '').split('.');
  let returnTo = '/#account';
  try { returnTo = googleReturn(decodeURIComponent(encodedReturn || '')); } catch { /* Use the account panel. */ }
  const finish = (result,location=returnTo) => {
    const response = googleRedirect(result ? '/?google_signin='+result+(returnTo==='/#checkout'?'#checkout':'#account') : location);
    setAuthCookie(response,googleCookie,'',0);
    return response;
  };
  if (!googleAvailable(env,request)) return finish('unavailable');
  if (user) return finish('',returnTo==='/#account' ? '/?google_signin=success' : returnTo);
  const validPart = part => /^[A-Za-z0-9_-]{43}$/.test(part || '');
  if (![state,verifier,nonce].every(validPart) || !/^\d{10}$/.test(expires || '') ||
      Number(expires)<=Math.floor(Date.now()/1000) || params.get('state')!==state) return finish('retry');
  if (params.get('error')==='access_denied') return finish('cancelled');
  const code = params.get('code');
  if (!code || code.length>2048 || params.has('error')) return finish('retry');
  let stage = 'id_token';
  try {
    const claims = await googleClaims(env,code,verifier,nonce);
    const email = typeof claims.email==='string' ? claims.email.trim().toLowerCase() : '';
    if (claims.email_verified!==true || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return finish('email');
    stage = 'customer_account';
    const accountId = await googleCustomer(env.DB,claims,email);
    if (!accountId) return finish('existing');
    stage = 'customer_session';
    const {token,statement} = await sessionStatement(env.DB,accountId,'',email);
    const [,,profile] = await env.DB.batch([
      query(env.DB,'DELETE FROM customer_sessions WHERE expires_at<=unixepoch()'),
      statement,query(env.DB,'SELECT 1 FROM customers WHERE id=?',accountId)
    ]);
    const destination = returnTo==='/#account' && profile.results.length ? '/?google_signin=success' : returnTo;
    const response = finish('',destination);
    setAuthCookie(response,sessionCookie,token,2592000);
    return response;
  } catch(error) {
    const details = error instanceof GoogleSignInError ? [error.stage,error.reason] : [stage,'unexpected_error'];
    console.error('Sunshine Sarees Google sign-in failed',...details);
    return finish('retry');
  }
}

function confirmationConfig(env) {
  return {
    email:Boolean(env.RESEND_API_KEY && env.ORDER_FROM_EMAIL),
    sms:Boolean(env.MSG91_AUTH_KEY && env.MSG91_ORDER_TEMPLATE_ID)
  };
}

async function body(request, max = 16_384) {
  const reader = request.body?.getReader();
  if (!reader) fail(400,'Missing request body.');
  const chunks = [];
  let length = 0;
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    length += value.length;
    if (length > max) {
      await reader.cancel();
      fail(413,'Request is too large.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk,offset);
    offset += chunk.length;
  }
  return bytes;
}

function parseJson(bytes) {
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { fail(400,'Invalid JSON.'); }
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    fail(415,'Expected application/json.');
  }
  const data = parseJson(await body(request));
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400,'Invalid request.');
  return data;
}

function writeOrigin(request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    fail(403,'Open the store again and retry.');
  }
}

async function customer(db, user) {
  if (!user) fail(401,'Sign in to continue.');
  const customer = await query(db,`SELECT id,name,${customerEmailFields} FROM customers WHERE id = ?`,user.id).first();
  if (!customer) fail(409,'Create your Sunshine Sarees account first.');
  return customer;
}

// A grant is one-way. Only records present at verification are included.
// Never follow another account's links or match by shipping or contact details.
const visibleOrder = `(customer_id=? OR (status IN ('paid','cod_confirmed') AND EXISTS (
  SELECT 1 FROM account_history_links h WHERE h.viewer_id=? AND h.source_id=orders.customer_id
  AND orders.id IN (SELECT value FROM json_each(h.order_ids))
)))`;
const visibleAddress = `(customer_id=? OR EXISTS (
  SELECT 1 FROM account_history_links h WHERE h.viewer_id=? AND h.source_id=addresses.customer_id
  AND addresses.id IN (SELECT value FROM json_each(h.address_ids))
))`;

async function showVerifiedHistory(db,user,challenge) {
  const login = challenge.channel==='phone' ? 'mobile_identities WHERE phone=?' : 'email_identities WHERE email=?';
  const source = await query(db,`SELECT id FROM customers WHERE id=(SELECT user_id FROM ${login})`,challenge.target).first();
  if (!source) fail(404,'No earlier account uses this sign-in. Try the mobile number or email you originally used to log in.');
  if (source.id===user.id) fail(409,'This is your current login. Try a different mobile number or email.');
  const grant = await query(db,`INSERT INTO account_history_links(id,viewer_id,source_id,channel,order_ids,address_ids)
    SELECT ?,?,?,?,
      (SELECT json_group_array(id) FROM orders WHERE customer_id=? AND status IN ('paid','cod_confirmed')),
      (SELECT json_group_array(id) FROM addresses WHERE customer_id=?)
    WHERE EXISTS (SELECT 1 FROM customer_sessions WHERE user_id=? AND token_hash=? AND expires_at>unixepoch())
    AND EXISTS (SELECT 1 FROM ${login} AND user_id=?)
    ON CONFLICT(viewer_id,source_id) DO UPDATE SET order_ids=excluded.order_ids,
      address_ids=excluded.address_ids,channel=excluded.channel,created_at=CURRENT_TIMESTAMP
    RETURNING json_array_length(order_ids) AS orders,json_array_length(address_ids) AS addresses`,
    crypto.randomUUID(),user.id,source.id,challenge.channel,source.id,source.id,user.id,challenge.history_session,
    challenge.target,source.id).first();
  if (!grant) fail(409,'Your sign-in changed. Please start again.');
  return json({verified:true,history:grant});
}

async function removeHistory(db,user,id) {
  await customer(db,user);
  await query(db,'DELETE FROM account_history_links WHERE id=? AND (viewer_id=? OR source_id=?)',id,user.id,user.id).run();
  return json({removed:true});
}


function customerReturn(row) {
  if (!row) return null;
  const submission = row.customer_request && JSON.parse(row.customer_request);
  return {
    kind:row.kind, state:row.state, updated:row.updated, refund:row.refund,
    note:row.decision_note,
    ...(submission ? {reason:row.reason,items:submission.items,details:submission.details,photoCount:submission.photoCount} : {})
  };
}

async function account(db, user, env, request) {
  if (!user) return json({signedIn:false,otpReady:otpAvailable(env),googleReady:googleAvailable(env,request)});
  const profile = await query(db,`SELECT name,pending_mobile,${customerEmailFields} FROM customers WHERE id = ?`,user.id).first();
  if (!profile) return json({signedIn:true,profile:null,email:user.email,phone:user.phone});
  // Only mobile_identities can supply the verified phone used by checkout and login.
  const details = {signedIn:true,profile,phone:user.phone,otpReady:otpAvailable(env),
    profileKey:await sha('profile:'+user.id)};
  const view = new URL(request.url).searchParams.get('view');
  if (view==='profile') return json(details);
  // Only the Orders section needs the full list. Use the same scope for items.
  const allOrders = view==='orders';
  const orderWindow = `FROM orders WHERE ${visibleOrder} ORDER BY created_at DESC,id DESC${allOrders?'':' LIMIT 50'}`;
  const [addresses,orders,items,links,cases] = await db.batch([
    query(db,`SELECT ${addrFields},customer_id<>? AS earlier FROM addresses WHERE ${visibleAddress} ORDER BY earlier,rowid DESC`,user.id,user.id,user.id),
    query(db,`SELECT id,total,shipping,status,method,delivery_json,created_at,customer_id<>? AS earlier,
      ${allOrders?"subtotal,coupon,discount,EXISTS (SELECT 1 FROM shipments WHERE order_id=orders.id AND stage='delivered') AS delivered,":''}
      CASE WHEN status = 'pending' AND expires_at > unixepoch() THEN payment_url END AS payment_url
      ${orderWindow}`,user.id,user.id,user.id),
    query(db,`SELECT order_id,product_id,title,variant_index,variant_name,quantity,amount FROM order_items WHERE order_id IN
      (SELECT id ${orderWindow}) ORDER BY rowid`,user.id,user.id),
    query(db,`SELECT id,channel,created_at,viewer_id=? AS received,json_array_length(order_ids) AS orders,
      json_array_length(address_ids) AS addresses FROM account_history_links
      WHERE viewer_id=? OR source_id=? ORDER BY created_at DESC`,user.id,user.id,user.id),
    ...(allOrders ? [query(db,`SELECT r.* FROM boutique_returns r JOIN orders o ON o.id=r.order_id
      WHERE o.customer_id=?`,user.id)] : [])
  ]);
  const requests = new Map((cases?.results || []).map(row=>[row.order_id,customerReturn(row)]));
  const byOrder = new Map();
  for (const line of items.results) {
    if (!byOrder.has(line.order_id)) byOrder.set(line.order_id,[]);
    byOrder.get(line.order_id).push(line);
  }
  const history = orders.results.map(({delivery_json,...order})=>({
    ...order,delivery:JSON.parse(delivery_json),items:byOrder.get(order.id) || [],returnCase:requests.get(order.id)
  }));
  return json({...details,manager:managesShop(env,user),addresses:addresses.results,orders:history,historyLinks:links.results});
}

async function setProfile(request, db, user) {
  if (!user) fail(401,'Sign in to continue.');
  const data = await readJson(request);
  const name = asText(data.name,100);
  if (!name) fail(400,'Enter your name.');
  if ('profileKey' in data || 'mobile' in data) {
    if (data.profileKey!==await sha('profile:'+user.id)) fail(409,'Your login changed. Reopen My account.');
    const changed = () => fail(409,'Your profile changed on another device. Review the details and save again.','profile_changed');
    if (typeof data.previousName!=='string' || typeof data.previousMobile!=='string' ||
        Boolean(user.phone)!==Boolean(data.verifiedMobile)) changed();
    if (user.phone && ('mobile' in data || data.previousMobile!==user.phone)) changed();
    let mobile = null;
    if (!user.phone) {
      if (typeof data.mobile!=='string' || data.mobile.length>32) fail(400,'Enter a valid mobile number.');
      if (data.mobile.trim()) {
        mobile = mobileNumber(data.mobile);
        if (!mobile || (mobile.startsWith('91') && !/^91[6-9]\d{9}$/.test(mobile))) {
          fail(400,'Enter a 10-digit Indian mobile number or include the country code with +.');
        }
      }
    }
    // Compare and update atomically so an older tab cannot undo a newer edit or verification.
    const saved = await query(db,`UPDATE customers SET name=?,pending_mobile=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND name=? AND pending_mobile IS ?
      AND (SELECT phone FROM mobile_identities WHERE user_id=customers.id) IS ?
      RETURNING name,pending_mobile`,name,mobile,user.id,data.previousName,
      user.phone?null:(data.previousMobile || null),user.phone ?? null).first();
    if (!saved) changed();
    return json({status:'saved',...saved});
  }
  // Initial registration and older name-only forms never modify a saved mobile number.
  const verifiedEmail = user.email || '';
  await query(db,`INSERT INTO customers(id,email,email_verified,name) VALUES(?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,
      email=CASE WHEN excluded.email_verified=1 THEN excluded.email ELSE customers.email END,
      email_verified=MAX(customers.email_verified,excluded.email_verified),updated_at=CURRENT_TIMESTAMP`,
    user.id,verifiedEmail,verifiedEmail?1:0,name).run();
  return json({status:'saved',name});
}

async function setAddress(request, db, user, id) {
  await customer(db,user);
  if (request.method === 'DELETE') {
    const deleted = await query(db,'DELETE FROM addresses WHERE id = ? AND customer_id = ?',id,user.id).run();
    if (!deleted.meta.changes) fail(404,'Address not found.');
    return json({status:'removed'});
  }
  const data = await readJson(request);
  const phone = asText(data.phone,25).replace(/[+ ()-]/g,'');
  const name = asText(data.name,100);
  const line1 = asText(data.line1,160);
  const line2 = asText(data.line2,160);
  const city = asText(data.city,80);
  const region = asText(data.region,80);
  const postal = asText(data.postal_code,10);
  if (!name || !/^\d{10,13}$/.test(phone) || !line1 || !city || !region || !/^[1-9]\d{5}$/.test(postal)) {
    fail(400,'Enter the recipient, phone, street, city, state and a valid six-digit PIN code.');
  }
  if (id) {
    const updated = await query(db,`UPDATE addresses SET name=?,phone=?,line1=?,line2=?,city=?,region=?,postal_code=?
      WHERE id = ? AND customer_id = ?`,name,phone,line1,line2,city,region,postal,id,user.id).run();
    if (!updated.meta.changes) fail(404,'Address not found.');
  } else {
    id = crypto.randomUUID();
    const added = await query(db,`INSERT INTO addresses(id,customer_id,name,phone,line1,line2,city,region,postal_code)
      SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM addresses WHERE customer_id=?) < 12`,
      id,user.id,name,phone,line1,line2,city,region,postal,user.id).run();
    if (!added.meta.changes) fail(409,'Remove an old address before adding another.');
  }
  return json({id,status:'saved'});
}

function paymentConfig(env) {
  const codes = (env.DELIVERY_PIN_CODES || '').split(/[\s,]+/).filter(code => /^[1-9]\d{5}$/.test(code));
  const allIndia = env.DELIVERY_PIN_CODES === '*';
  const fee = /^\d{1,7}$/.test(env.SHIPPING_FEE_PAISE || '') ? Number(env.SHIPPING_FEE_PAISE) : null;
  const live = env.CHECKOUT_MODE === 'live' && /^rzp_live_[a-zA-Z0-9]+$/.test(env.RAZORPAY_KEY_ID || '');
  const test = env.CHECKOUT_MODE === 'test' && /^rzp_test_[a-zA-Z0-9]+$/.test(env.RAZORPAY_KEY_ID || '');
  const codLimit = env.COD_MAX_PAISE==='unlimited' ? Infinity
    : /^\d{1,8}$/.test(env.COD_MAX_PAISE || '') ? Number(env.COD_MAX_PAISE) : 0;
  const accountConfirmation = env.ORDER_CONFIRMATION_MODE === 'account';
  const confirmations = confirmationConfig(env);
  const canConfirm = accountConfirmation || (confirmations.email && confirmations.sms);
  const delivery = fee !== null && (allIndia || codes.length>0);
  const cod = env.COD_ENABLED==='true' && !test && Boolean(delivery && otpAvailable(env) && canConfirm && codLimit);
  const online = test || (live && otpAvailable(env) && canConfirm);
  return {cod,codLimit,enabled:Boolean(online && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET && delivery),
    test,fee,codes,allIndia,accountConfirmation,catalogStock:env.CHECKOUT_STOCK_MODE==='catalog'};
}

async function razorpay(env, path, data) {
  const response = await fetch('https://api.razorpay.com/v1'+path,{
    method:data ? 'POST':'GET',
    headers:{Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),
      'Content-Type':'application/json'},
    body:data ? JSON.stringify(data):undefined,
    signal:AbortSignal.timeout(10_000)
  });
  if (!response.ok) {
    const payload = await response.json().catch(()=>null);
    const error = new Error('Payment provider rejected the request.');
    error.providerStatus = response.status;
    error.providerAmountLimit = /amount exceeds maximum amount allowed|amount must be less than or equal to/i
      .test(asText(payload?.error?.description,200));
    throw error;
  }
  return response.json();
}

function cartLines(items) {
  if (!Array.isArray(items) || !items.length || items.length > 20) fail(400,'Check the items in your cart.');
  const lines = new Map();
  for (const item of items) {
    const {productId,variantIndex,quantity} = item || {};
    if (typeof productId !== 'string' || !/^\d{1,30}$/.test(productId) ||
        !Number.isInteger(variantIndex) || variantIndex < 0 || variantIndex > 100 ||
        !Number.isInteger(quantity) || quantity < 1 || quantity > 10) fail(400,'Remove and re-add this item from its product page.');
    const key = productId+':'+variantIndex;
    const count = quantity+(lines.get(key)?.quantity || 0);
    if (count > 10) fail(400,'The maximum is 10 per item.');
    lines.set(key,{productId,variantIndex,quantity:count});
  }
  return Array.from(lines.values());
}

async function catalogAsset(env,path) {
  const data=await rawCatalog(env,path);
  return typeof applyShopChanges==='function'?applyShopChanges(path,data,await productChanges(env.DB)):data;
}
async function rawCatalog(env,path) {
  const response = await env.ASSETS?.fetch(new Request(new URL(path,uiOrigin)));
  if (!response?.ok) fail(503,'Catalogue prices are temporarily unavailable. Try again shortly.');
  return response.json();
}

async function catalogLines(env,items) {
  const edits=typeof applyShopChanges==='function'?await productChanges(env.DB):null;
  const adjusted=async(path)=>edits?applyShopChanges(path,await rawCatalog(env,path),edits):rawCatalog(env,path);
  const products = await adjusted('/data/products.json');
  const buckets = new Map();
  return Promise.all(items.map(async item => {
    const product = products[item.productId];
    const bucket = product?.[7];
    if (product?.[4]!==true || !Number.isInteger(bucket) || bucket<0) {
      fail(409,'One or more items in your cart are not available for online purchase.','item_unavailable');
    }
    if (!buckets.has(bucket)) buckets.set(bucket,adjusted(`/data/details/${bucket}.json`));
    const details = await buckets.get(bucket);
    const variant = details[item.productId]?.variants?.[item.variantIndex];
    const amount = Math.round(variant?.price*100);
    if (variant?.available!==true || !Number.isSafeInteger(amount) || amount<=0) {
      fail(409,'One or more items in your cart are not available for online purchase.','item_unavailable');
    }
    return {product_id:item.productId,variant_index:item.variantIndex,quantity:item.quantity,
      title:product[1],variant_name:variant.name==='Default Title'?'':variant.name,amount};
  }));
}

async function inventoryLines(db,items) {
  const rows = await db.batch(items.map(item => query(db,`
    SELECT product_id,variant_index,title,variant_name,amount,? AS quantity FROM inventory
    WHERE product_id=? AND variant_index=? AND enabled=1 AND stock>=?`,
  item.quantity,item.productId,item.variantIndex,item.quantity)));
  if (rows.some(row => row.results.length !== 1)) fail(409,'One or more items in your cart are not available for online purchase.','item_unavailable');
  return rows.map(row => row.results[0]);
}

async function quote(env, user, data, config) {
  const db = env.DB;
  const method = data.method === 'cod' ? 'cod' : 'online';
  if (method==='cod' ? !config.cod : !config.enabled) fail(503,'This payment method is not available.');
  const verifyOnlineContacts = method==='online' && !config.test && !config.accountConfirmation;
  if ((method==='cod' || verifyOnlineContacts) && !user?.phone) fail(409,'Verify your mobile number in My account before ordering.','phone_required');
  const profile = await customer(db,user);
  const address = await query(db,`SELECT ${addrFields} FROM addresses WHERE id=? AND ${visibleAddress}`,
    asText(data.addressId,40),user.id,user.id).first();
  if (!address) fail(404,'Choose a saved delivery address.','address_required');
  if (verifyOnlineContacts && !profile.email_verified) fail(409,'Verify your email in My account before ordering.','email_required');
  const serviceable = serves(config,address.postal_code);
  if (address.country!=='IN' || !serviceable) fail(409,'Delivery is unavailable for this PIN code.','pin_unavailable');
  const items = cartLines(data.items);
  const lines = config.catalogStock ? await catalogLines(env,items) : await inventoryLines(db,items);
  const subtotal = lines.reduce((sum,line) => sum+line.amount*line.quantity,0);
  const {coupon,discount,terms} = typeof shopOffer==='function'
    ? await shopOffer(db,data.coupon,subtotal)
    : promotion(data.coupon,subtotal);
  const total = subtotal-discount+config.fee;
  if (method==='cod' && total>config.codLimit) fail(409,'Cash on delivery is unavailable for this order total.','cod_limit');
  return {profile,address,method,lines,subtotal,coupon,discount,terms,shipping:config.fee,total};
}

function safePaymentUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['rzp.io','razorpay.com','rzp.in'].includes(url.hostname)
      ? url.href : null;
  } catch { return null; }
}

function saveOrderConfirmation(db, orderId) {
  return query(db,`INSERT INTO order_confirmations
    (order_id,ordered_at,name,email,mobile,address,ordered_items,total_rupees,payment_method,status)
    SELECT o.id,o.created_at,
      COALESCE(NULLIF(json_extract(o.delivery_json,'$.name'),''),c.name,''),
      NULLIF(o.email,''),
      COALESCE(NULLIF(json_extract(o.delivery_json,'$.phone'),''),NULLIF(o.phone,'')),
      trim(
        COALESCE(json_extract(o.delivery_json,'$.line1'),'') ||
        COALESCE(', ' || NULLIF(json_extract(o.delivery_json,'$.line2'),''),'') ||
        COALESCE(', ' || NULLIF(json_extract(o.delivery_json,'$.city'),''),'') ||
        COALESCE(', ' || NULLIF(json_extract(o.delivery_json,'$.region'),''),'') ||
        COALESCE(', ' || NULLIF(json_extract(o.delivery_json,'$.postal_code'),''),'') ||
        COALESCE(', ' || NULLIF(json_extract(o.delivery_json,'$.country'),''),''), ', '),
      COALESCE((SELECT group_concat(item,char(10)) FROM (
        SELECT quantity || ' × ' || title || CASE WHEN variant_name <> '' THEN ' (' || variant_name || ')' ELSE '' END AS item
        FROM order_items WHERE order_id=o.id ORDER BY rowid
      )),''),
      o.total/100.0,o.method,o.status
    FROM orders o JOIN customers c ON c.id=o.customer_id
    WHERE o.id=? AND o.status IN ('paid','cod_confirmed')
      AND NOT EXISTS (SELECT 1 FROM order_confirmations WHERE order_id=o.id)
    ON CONFLICT(order_id) DO NOTHING`,orderId);
}

async function applyLink(env, order, link, ctx) {
  const db = env.DB;
  if (!link || link.reference_id !== order.id || link.currency !== 'INR' || link.amount !== order.total ||
      typeof link.id !== 'string' || !/^plink_[a-zA-Z0-9]+$/.test(link.id) ||
      (order.provider_link_id && order.provider_link_id !== link.id)) return false;
  const paymentUrl = safePaymentUrl(link.short_url);
  const paid = link.status === 'paid' && link.amount_paid === order.total;
  const lastPayment = paid && link.payments?.find(p => p.status === 'captured' && p.amount === order.total);
  let status = paid ? 'paid' : ['cancelled','expired'].includes(link.status) ? link.status : null;
  if (!status && paymentUrl && link.status === 'created') status = 'pending';
  if (!status) return false;
  const update = query(db,`UPDATE orders SET status=?,provider_link_id=?,provider_payment_id=COALESCE(?,provider_payment_id),
    payment_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('creating','pending')`,
    status,link.id,lastPayment?.payment_id ?? null,paymentUrl,order.id);
  if (paid) {
    const [transition] = await db.batch([update,saveOrderConfirmation(db,order.id)]);
    if (transition.meta.changes) scheduleUpdate(env,ctx,order.id,'paid');
  } else {
    await update.run();
  }
  return true;
}

async function existingOrder(db, user, requestKey) {
  return query(db,'SELECT * FROM orders WHERE customer_id=? AND request_key=?',user.id,requestKey).first();
}

const orderStatus = order => ({
  id:order.id,status:order.status,
  payment_url:order.status==='pending' && order.expires_at>Math.floor(Date.now()/1000)
    ? safePaymentUrl(order.payment_url) : null
});

const orderResponse = order => json(orderStatus(order));
const invoiceMoney = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const invoiceDate = new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'});
const htmlEntities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character=>htmlEntities[character]);

async function ownedOrder(db,user,id) {
  if (!user) fail(401,'Sign in to continue.');
  const order = await query(db,`SELECT * FROM orders WHERE id=? AND ${visibleOrder}`,id,user.id,user.id).first();
  if (!order) fail(404,'Order not found.');
  return order;
}

async function orderLines(db,id) {
  const {results} = await query(db,`SELECT product_id,title,variant_name,quantity,amount
    FROM order_items WHERE order_id=? ORDER BY rowid`,id).all();
  return results;
}

async function orderDetails(db,user,id) {
  const order = await ownedOrder(db,user,id);
  const items = await orderLines(db,id);
  const returnCase = order.customer_id===user.id
    ? customerReturn(await query(db,'SELECT * FROM boutique_returns WHERE order_id=?',id).first()) : null;
  return json({...orderStatus(order),coupon:order.coupon,discount:order.discount,subtotal:order.subtotal,shipping:order.shipping,total:order.total,
    delivery:JSON.parse(order.delivery_json),items,returnCase});
}

async function downloadInvoice(db,user,id,asJson) {
  const order = await ownedOrder(db,user,id);
  const paid = order.status==='paid';
  if (!paid && order.status!=='cod_confirmed') fail(409,'The invoice is available after the order is confirmed.');
  const items = await orderLines(db,id);
  const delivery = JSON.parse(order.delivery_json);
  const reference = order.id.slice(0,8).toUpperCase();
  if (asJson) return json({
    id:order.id,reference,created_at:order.created_at,paid,
    delivery,email:order.email,phone:order.phone,items,
    coupon:order.coupon,discount:order.discount,subtotal:order.subtotal,shipping:order.shipping,total:order.total
  });
  const title = paid ? 'Order receipt' : 'Order summary';
  const amount = paise => invoiceMoney.format(paise/100);
  const orderedAt = invoiceDate.format(new Date(order.created_at.replace(' ','T')+'Z'));
  const address = [delivery.name,delivery.line1,delivery.line2,
    [delivery.city,delivery.region,delivery.postal_code].filter(Boolean).join(', '),
    delivery.country==='IN'?'India':delivery.country,delivery.phone || order.phone,order.email].filter(Boolean);

  const document = `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sunshine Sarees ${title} ${reference}</title><style>
  * { box-sizing: border-box; }
  body { max-width: 820px; margin: 0 auto; padding: 24px; color: #281d23; font: 15px/1.5 system-ui,sans-serif; }
  header { border-bottom: 2px solid #47263a; padding-bottom: 16px; margin-bottom: 24px; }
  h1,h2 { font-family: Georgia,serif; margin: 0 0 8px; }
  h1 { font-size: 30px; } h2 { font-size: 20px; }
  p { margin: 4px 0; }
  address { font-style: normal; margin: 0 0 24px; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; margin: 0 0 22px; }
  th,td { padding: 10px 8px; border-bottom: 1px solid #e6dde2; text-align: left; vertical-align: top; }
  th { background: #f6f1f4; }
  td:first-child { overflow-wrap: anywhere; }
  .number { text-align: right; white-space: nowrap; }
  .totals { width: min(100%,320px); margin-left: auto; }
  .grand-total td { font-weight: 700; border-top: 2px solid #47263a; }
  footer { color: #5f535a; overflow-wrap: anywhere; font-size: 13px; }
  @page { size: A4; margin: 16mm; }
  @media print { body { max-width: none; padding: 0; } tr { break-inside: avoid; } }
  @media (max-width: 480px) { body { padding: 14px; } th,td { padding: 7px 4px; font-size: 13px; } }
</style></head><body>
<header><h1>Sunshine Sarees</h1><h2>${title}</h2><p>Order ${reference} · ${escapeHtml(orderedAt)}</p>
<p>${paid?'Payment received online':'Cash on delivery · Payment due on delivery'}</p></header>
<h2>Delivery details</h2><address>${address.map(line=>`<div>${escapeHtml(line)}</div>`).join('')}</address>
<h2>Items ordered</h2>
<table><thead><tr><th scope="col">Item</th><th scope="col" class="number">Qty</th><th scope="col" class="number">Unit price</th><th scope="col" class="number">Total</th></tr></thead>
<tbody>${items.map(item=>`<tr><td>${escapeHtml(item.title)}${item.variant_name?`<br><small>${escapeHtml(item.variant_name)}</small>`:''}</td>
<td class="number">${item.quantity}</td><td class="number">${amount(item.amount)}</td><td class="number">${amount(item.amount*item.quantity)}</td></tr>`).join('')}</tbody></table>
<table class="totals" aria-label="Order totals"><tbody>
<tr><td>Subtotal</td><td class="number">${amount(order.subtotal)}</td></tr>
${order.discount?`<tr><td>Discount (${escapeHtml(order.coupon)})</td><td class="number">−${amount(order.discount)}</td></tr>`:''}
<tr><td>Delivery</td><td class="number">${amount(order.shipping)}</td></tr>
<tr><td>GST</td><td class="number">Not charged</td></tr>
<tr class="grand-total"><td>${paid?'Total paid':'Total due on delivery'}</td><td class="number">${amount(order.total)}</td></tr>
</tbody></table>
<footer><p>sunshinesarees.in</p><p>Order ID ${escapeHtml(order.id)}</p></footer>
</body></html>`;

  return new Response(document,{headers:{
    'Content-Type':'text/html; charset=utf-8',
    'Content-Disposition':`attachment; filename="Sunshine-Sarees-Order-${reference}.html"`,
    'Cache-Control':'private, no-store',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer'
  }});
}

async function checkout(request, env, user, path, ctx) {
  if (!user) fail(401,'Sign in to continue.');
  const data = await readJson(request);
  const config = paymentConfig(env);
  if (path==='/api/checkout/quote') {
    const {lines,subtotal,shipping,total,coupon,discount,terms} = await quote(env,user,data,config);
    return json({lines,subtotal,shipping,total,coupon,discount,terms});
  }
  const key = asText(data.requestKey,50);
  if (!/^[a-f0-9-]{36}$/.test(key)) fail(400,'Invalid checkout request.');
  const existing = await existingOrder(env.DB,user,key);
  if (existing) return orderResponse(existing);
  const order = await quote(env,user,data,config);
  if (data.expectedTotal !== order.total) fail(409,'The total changed. Review the updated cart and try again.','total_changed');
  const activeOrder = await query(env.DB,`SELECT id FROM orders WHERE customer_id=?
    AND status IN ('creating','pending') LIMIT 1`,user.id).first();
  if (order.method==='online' && activeOrder) fail(409,'An order is already awaiting payment. Open your account to resume or refresh it.');
  const id = crypto.randomUUID();
  const expires = Math.floor(Date.now()/1000)+1800;
  const {profile,address,method,lines,subtotal,shipping,total,coupon,discount} = order;
  const channels=updateOptions(env);
  const emailUpdates=channels.email && profile.email_verified && Boolean(profile.email);
  const smsUpdates=channels.sms && user.phone && data.updates?.sms===true;
  try {
    await env.DB.batch([
      query(env.DB,`INSERT INTO orders(id,customer_id,request_key,email,phone,method,delivery_json,subtotal,shipping,total,status,expires_at,reserve_stock,coupon,discount,update_email,update_sms)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,user.id,key,profile.email_verified?profile.email:'',
      user.phone || address.phone.replace(/^([6-9]\d{9})$/,'91$1'),method,JSON.stringify(address),
      subtotal,shipping,total,method==='cod'?'cod_confirmed':'creating',expires,config.catalogStock?0:1,coupon,discount,emailUpdates?1:0,smsUpdates?1:0),
      ...lines.map(line => query(env.DB,`INSERT INTO order_items(order_id,product_id,variant_index,title,variant_name,quantity,amount)
        VALUES(?,?,?,?,?,?,?)`,id,line.product_id,line.variant_index,line.title,line.variant_name,line.quantity,line.amount)),
      ...(method==='cod' ? [saveOrderConfirmation(env.DB,id)] : [])
    ]);
  } catch (error) {
    const duplicate = await existingOrder(env.DB,user,key);
    if (duplicate) return orderResponse(duplicate);
    if (String(error.message).includes('inventory_unavailable')) fail(409,'An item became unavailable. Review your cart.','item_unavailable');
    if (String(error.message).includes('orders_one_active_customer') || String(error.message).includes('orders.customer_id')) fail(409,'An order already awaits payment.');
    throw error;
  }

  if (method==='cod') {
    scheduleUpdate(env,ctx,id,'confirmed');
    return orderResponse(await existingOrder(env.DB,user,key));
  }
  try {
    const link = await razorpay(env,'/payment_links',{
      amount:total,currency:'INR',accept_partial:false,expire_by:expires,
      reference_id:id,description:'Sunshine Sarees order',
      notify:{sms:false,email:false},reminder_enable:false,
      callback_url:checkoutOrigin+'/order-confirmation/?order='+id,callback_method:'get'
    });
    if (!await applyLink(env,{id,total},link,ctx)) fail(502,'Payment is still being prepared. Check your order history.');
  } catch (error) {
    if ([400,401,403,422].includes(error.providerStatus)) {
      await query(env.DB,`UPDATE orders SET status='cancelled',updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='creating'`,id).run();
      return json({
        code:'payment_link_rejected',
        error:error.providerAmountLimit
          ? 'This order total exceeds Razorpay’s payment limit for Sunshine Sarees. No payment was taken.'
          : 'The payment provider could not create this checkout. No payment was taken.'
      },502);
    }
    fail(502,'Payment is still being prepared. Check your order history before retrying.');
  }
  return orderResponse(await existingOrder(env.DB,user,key));
}

async function refreshOrder(env,user,id,ctx) {
  const order = await ownedOrder(env.DB,user,id);
  if (!['creating','pending'].includes(order.status)) return orderResponse(order);
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) fail(503,'Payment status is temporarily unavailable.');
  try {
    const link = order.provider_link_id
      ? await razorpay(env,'/payment_links/'+encodeURIComponent(order.provider_link_id))
      : (await razorpay(env,'/payment_links?reference_id='+encodeURIComponent(id))).payment_links?.find(item => item.reference_id===id);
    if (link) await applyLink(env,order,link,ctx);
    else if (order.expires_at+300 < Math.floor(Date.now()/1000)) {
      await query(env.DB,`UPDATE orders SET status='expired',updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='creating' AND provider_link_id IS NULL`,id).run();
    }
  } catch { fail(502,'Payment status could not be refreshed. Try again shortly.'); }
  return orderResponse(await query(env.DB,'SELECT * FROM orders WHERE id=?',id).first());
}

const checkAmount = 100;
const checkReference = /^chk_[0-9a-f-]{36}$/;

function paymentCheckReady(env) {
  return /^rzp_live_[a-zA-Z0-9]+$/.test(env.RAZORPAY_KEY_ID || '') &&
    Boolean(env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
}

async function paymentCheckAccess(request,env) {
  const key = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{48})$/)?.[1];
  if (!key || !env.SAREE_PAYMENT_CHECK_TOKEN) fail(404,'This payment check is unavailable.');
  const [available, supplied] = await Promise.all([sha(env.SAREE_PAYMENT_CHECK_TOKEN),sha(key)]);
  if (available!==supplied) fail(404,'This payment check is unavailable.');
  return supplied;
}

async function applyPaymentCheck(db,check,link,allowPaid) {
  if (!link || link.reference_id!==check.id || link.currency!=='INR' || link.amount!==checkAmount ||
      typeof link.id!=='string' || !/^plink_[a-zA-Z0-9]+$/.test(link.id) ||
      (check.provider_link_id && check.provider_link_id!==link.id)) return;
  const paymentUrl = safePaymentUrl(link.short_url);
  let status;
  if (allowPaid && link.status==='paid' && link.amount_paid===checkAmount) status='paid';
  else if (['expired','cancelled'].includes(link.status)) status=link.status;
  else if (link.status==='created' && paymentUrl) status='ready';
  if (!status) return;
  await query(db,`UPDATE payment_checks SET status=?,provider_link_id=?,payment_url=?
    WHERE id=? AND status IN ('creating','ready','failed') AND (provider_link_id IS NULL OR provider_link_id=?)`,
    status,link.id,paymentUrl,check.id,link.id).run();
}

function paymentCheckState(check) {
  const expired = check?.status==='ready' && check.expires_at<=Math.floor(Date.now()/1000);
  return json({amount:checkAmount,status:expired?'expired':(check?.status || 'available'),
    payment_url:!expired && check?.status==='ready'?safePaymentUrl(check.payment_url):null});
}

async function paymentCheck(request,env) {
  const hash = await paymentCheckAccess(request,env);
  if (!paymentCheckReady(env)) return json({amount:checkAmount,status:'configuration_required'});
  const get = () => query(env.DB,'SELECT * FROM payment_checks WHERE access_hash=?',hash).first();
  const current = await get();
  if (request.method==='GET') return paymentCheckState(current);
  if (current && current.status!=='failed') {
    if (current.status==='creating') {
      try {
        const previous = await razorpay(env,'/payment_links?reference_id='+encodeURIComponent(current.id));
        const link = previous.payment_links?.find(entry=>entry.reference_id===current.id);
        if (link) await applyPaymentCheck(env.DB,current,link,false);
      } catch { /* Preserve the original reference when Razorpay is unreachable. */ }
    }
    return paymentCheckState(await get());
  }

  const id = current?.id || 'chk_'+crypto.randomUUID();
  const expires = Math.floor(Date.now()/1000)+1800;
  const result = current
    ? await query(env.DB,`UPDATE payment_checks SET status='creating',expires_at=? WHERE id=? AND status='failed'`,expires,id).run()
    : await query(env.DB,`INSERT OR IGNORE INTO payment_checks(id,access_hash,status,expires_at) VALUES(?,?,'creating',?)`,id,hash,expires).run();
  if (!result.meta.changes) return paymentCheckState(await get());

  try {
    const link = await razorpay(env,'/payment_links',{
      upi_link:'true',amount:checkAmount,currency:'INR',accept_partial:false,expire_by:expires,
      reference_id:id,description:'Sunshine Sarees INR 1 payment verification',
      notify:{sms:false,email:false},reminder_enable:false
    });
    await applyPaymentCheck(env.DB,{id},link,false);
  } catch (error) {
    if ([400,401,403,422].includes(error.providerStatus)) {
      await query(env.DB,`UPDATE payment_checks SET status='failed' WHERE id=? AND status='creating'`,id).run();
      return json({amount:checkAmount,status:'failed',provider_status:error.providerStatus});
    }
  }
  return paymentCheckState(await get());
}

async function webhook(request,env,ctx) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) fail(503,'Webhook is unavailable.');
  const signature = (request.headers.get('x-razorpay-signature') || '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(signature)) fail(401,'Invalid signature.');
  const raw = await body(request,262_144);
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(env.RAZORPAY_WEBHOOK_SECRET),
    {name:'HMAC',hash:'SHA-256'},false,['verify']);
  const bytes = Uint8Array.from(signature.match(/../g),value => parseInt(value,16));
  if (!await crypto.subtle.verify('HMAC',key,bytes,raw)) fail(401,'Invalid signature.');
  const event = parseJson(raw);
  if (!['payment_link.paid','payment_link.cancelled','payment_link.expired'].includes(event?.event)) return json({received:true});
  const link = event.payload?.payment_link?.entity;
  if (!link || typeof link.reference_id !== 'string') return json({received:true});
  if (checkReference.test(link.reference_id)) {
    const check = await query(env.DB,'SELECT id,provider_link_id FROM payment_checks WHERE id=?',link.reference_id).first();
    if (check) await applyPaymentCheck(env.DB,check,link,event.event==='payment_link.paid');
    return json({received:true});
  }
  const order = await query(env.DB,'SELECT id,total,provider_link_id FROM orders WHERE id=?',link.reference_id).first();
  if (order) await applyLink(env,order,link,ctx);
  return json({received:true});
}

async function api(request, env, path, ctx) {
  const method = request.method;
  if (path === '/api/razorpay/webhook' && method === 'POST') return webhook(request,env,ctx);
  if (method !== 'GET') writeOrigin(request);
  if (!env.DB) fail(503,'Customer accounts are temporarily unavailable.');
  if (path === '/api/payment-check' && ['GET','POST'].includes(method)) return paymentCheck(request,env);
  const user = await identity(request,env.DB);
  if (path.startsWith('/api/admin/')) return adminApi(request,env,user,path,ctx);
  if (method==='GET' && (path==='/api/storefront'||path.startsWith('/api/catalog-image/'))) return shopPublic(env,path);
  if (path.startsWith('/api/studio/')) return studioApi(request,env,user,path);
  const returns = path.match(/^\/api\/shop\/returns\/([a-f0-9-]{36})$/);
  if (returns && method==='POST') return requestReturn(request,env,user,returns[1],ctx);
  if (path.startsWith('/api/shop/')) return shoppingApi(request,env,user,path,ctx);
  if (path === '/api/auth/google/start' && method === 'POST') return startGoogle(request,env,user);
  if (path === googleCallbackPath && method === 'GET') return finishGoogle(request,env,user);
  if (path === '/api/auth/send' && method === 'POST') return startVerification(request,env,user);
  if (path === '/api/auth/verify' && method === 'POST') return finishVerification(request,env,user);
  if (path === '/api/auth/signout' && method === 'POST') return signOut(request,env.DB);
  if (path === '/api/account/session' && method === 'GET') {
    const profile = user && await query(env.DB,'SELECT name FROM customers WHERE id=?',user.id).first();
    return json({signedIn:Boolean(user),name:profile?.name || '',otpReady:otpAvailable(env),
      googleReady:!user && googleAvailable(env,request)});
  }
  const historyLink = path.match(/^\/api\/account\/history\/([a-f0-9-]{36})$/);
  if (historyLink && method === 'DELETE') return removeHistory(env.DB,user,historyLink[1]);
  if (path === '/api/account' && method === 'GET') return account(env.DB,user,env,request);
  if (path === '/api/account' && method === 'PUT') return setProfile(request,env.DB,user);
  if (path === '/api/addresses' && method === 'POST') return setAddress(request,env.DB,user);
  const address = path.match(/^\/api\/addresses\/([a-f0-9-]{36})$/);
  if (address && ['PUT','DELETE'].includes(method)) return setAddress(request,env.DB,user,address[1]);
  if (path === '/api/checkout/status' && method === 'GET') {
    const config = paymentConfig(env);
    const active = (config.enabled || config.cod) && (config.catalogStock ? Boolean(env.ASSETS)
      : Boolean(await query(env.DB,'SELECT 1 AS active FROM inventory WHERE enabled=1 AND stock>0 LIMIT 1').first()));
    return json({enabled:active,online:active && config.enabled,cod:active && config.cod,
      mode:active && config.enabled ? (config.test ? 'test':'live') : null,accountConfirmation:active && config.accountConfirmation,updates:updateOptions(env)});
  }
  if (['/api/checkout/quote','/api/checkout/order'].includes(path) && method === 'POST') return checkout(request,env,user,path,ctx);
  const detail = path.match(/^\/api\/orders\/([a-f0-9-]{36})$/);
  if (detail && method==='GET') return orderDetails(env.DB,user,detail[1]);
  const invoice = path.match(/^\/api\/orders\/([a-f0-9-]{36})\/invoice$/);
  if (invoice && method==='GET') return downloadInvoice(env.DB,user,invoice[1],new URL(request.url).searchParams.get('format')==='json');
  const order = path.match(/^\/api\/orders\/([a-f0-9-]{36})\/refresh$/);
  if (order && method === 'POST') return refreshOrder(env,user,order[1],ctx);
  fail(404,'This endpoint is unavailable.');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method==='GET' && (path==='/order-confirmation/' || path==='/order-confirmation'
      || (path==='/' && url.searchParams.has('payment_return')))) {
      const orderId = url.searchParams.get('order') || url.searchParams.get('razorpay_payment_link_reference_id') || '';
      const confirmation = '/#/order-confirmation'+(orderIdPattern.test(orderId)?'/'+orderId:'');
      return new Response(null,{status:303,headers:{
        Location:confirmation,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'
      }});
    }
    if (!path.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Storefront assets are unavailable.',{status:503});
    }
    try { return await api(request,env,path,ctx); }
    catch (error) {
      if (error instanceof RequestError) {
        if (path==='/api/checkout/quote') {
          // Log the rule only. Requests can contain delivery and customer data.
          console.warn('Checkout quote declined', error.code || 'validation', error.status);
        }
        return json({error:error.message,code:error.code},error.status);
      }
      console.error('Sunshine Sarees API request failed', error?.name);
      return json({error:'Something went wrong. Try again shortly.'},500);
    }
  }
};
