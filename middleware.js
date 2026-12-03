// 관리자 로그인 보호 (Vercel Routing Middleware, 서버에서 실행).
// 환경변수(Vercel > Settings > Environment Variables): ADMIN_ID, ADMIN_PASSWORD, SESSION_SECRET
// 비밀번호·비밀키는 저장소에 두지 않는다. 설정이 없으면 모두 차단(fail closed).
export const config = { matcher: '/((?!_vercel).*)' };

const COOKIE = 'adm';
const DAYS = 30;
const enc = new TextEncoder();
const OPEN = [/^\/login(\/|$)/, /^\/api\/(login|logout)$/, /^\/field\/manifest\.webmanifest$/, /^\/field\/icon-\d+\.png$/];

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
async function same(a, b) { // 길이·내용 모두 상수시간 비교(해시 후 비교)
  const [x, y] = await Promise.all([hmac('cmp', a), hmac('cmp', b)]);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
const cookieOf = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).map((s) => s.split(/=(.*)/s)).find((p) => p[0] === name)?.[1];
const safeNext = (n) => (typeof n === 'string' && /^\/(?![/\\])[\w\-./?=&%~가-힣]*$/.test(n) && !n.startsWith('/login') && !n.startsWith('/api/') ? n : '/');
const page = (status, text) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
const go = (url, extra) => new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store', ...extra } });

export default async function middleware(req) {
  const { ADMIN_ID, ADMIN_PASSWORD, SESSION_SECRET } = (typeof process !== 'undefined' && process.env) || {};
  const url = new URL(req.url); const path = url.pathname;
  if (!ADMIN_ID || !ADMIN_PASSWORD || !SESSION_SECRET || SESSION_SECRET.length < 16)
    return page(503, '관리자 설정이 필요합니다. (Vercel 환경변수 ADMIN_ID, ADMIN_PASSWORD, SESSION_SECRET)');

  if (path === '/api/logout') return go('/login/', { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` });

  if (path === '/api/login') {
    if (req.method !== 'POST') return go('/login/');
    let f; try { f = await req.formData(); } catch (e) { return go('/login/?e=1'); }
    const ok = (await same(String(f.get('id') || ''), ADMIN_ID)) & (await same(String(f.get('pw') || ''), ADMIN_PASSWORD));
    const next = safeNext(String(f.get('next') || '/'));
    if (!ok) { await new Promise((r) => setTimeout(r, 1000)); return go('/login/?e=1&next=' + encodeURIComponent(next)); }
    const exp = Math.floor(Date.now() / 1000) + DAYS * 86400;
    const tok = exp + '.' + (await hmac(SESSION_SECRET, 'adm.' + exp));
    return go(next, { 'set-cookie': `${COOKIE}=${tok}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax` });
  }

  if (OPEN.some((r) => r.test(path))) return; // 통과

  const t = cookieOf(req, COOKIE) || '';
  const [exp, sig] = t.split('.');
  if (exp && sig && Number(exp) > Date.now() / 1000 && (await same(sig, await hmac(SESSION_SECRET, 'adm.' + exp)))) return; // 통과
  return go('/login/?next=' + encodeURIComponent(safeNext(path + url.search)));
}
