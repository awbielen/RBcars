// Cloudflare Access auth: verify signed JWT before any request reaches a dashboard or API.
// Do not trust user-supplied headers such as Cf-Access-Authenticated-User-Email.
let certs = { domain: null, keys: null, until: 0 };
const decoder = new TextDecoder();
const encoder = new TextEncoder();
function decodeB64Url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Malformed JWT');
  const normal = value.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = atob(normal + '='.repeat((4 - normal.length % 4) % 4));
  return Uint8Array.from(bytes, c => c.charCodeAt(0));
}
async function signingKeys(domain, refresh = false) {
  if (!refresh && certs.domain === domain && Date.now() < certs.until) return certs.keys;
  const response = await fetch(`https://${domain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error('Cloudflare Access certificates unavailable');
  const body = await response.json();
  if (!Array.isArray(body.keys)) throw new Error('Invalid Cloudflare Access certificates');
  certs = { domain, keys: body.keys, until: Date.now() + 10 * 60 * 1000 };
  return body.keys;
}
async function accessEmail(request, env) {
  const domain = String(env.ACCESS_TEAM_DOMAIN || '').trim().toLowerCase()
    .replace(/^https:\/\//, '').replace(/\/$/, '');
  const audience = String(env.ACCESS_AUD || '').trim();
  if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain) || !audience) {
    throw new Error('ACCESS_TEAM_DOMAIN / ACCESS_AUD not configured');
  }
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || token.length > 10000) return null;
  try {
    const header = JSON.parse(decoder.decode(decodeB64Url(parts[0])));
    const payload = JSON.parse(decoder.decode(decodeB64Url(parts[1])));
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' ||
      payload.iss !== `https://${domain}` ||
      !(Array.isArray(payload.aud) ? payload.aud.includes(audience) : payload.aud === audience) ||
      typeof payload.email !== 'string' || !payload.email.includes('@') ||
      payload.exp <= now || (payload.nbf !== undefined && payload.nbf > now)) return null;
    let keys = await signingKeys(domain);
    let jwk = keys.find(key => key.kid === header.kid);
    if (!jwk) { keys = await signingKeys(domain, true); jwk = keys.find(key => key.kid === header.kid); }
    if (!jwk) return null;
    const verifyKey = await crypto.subtle.importKey('jwk', jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', verifyKey,
      decodeB64Url(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`));
    return valid ? payload.email.trim().toLowerCase() : null;
  } catch (error) {
    if (error.message.includes('certificates unavailable')) throw error;
    return null;
  }
}
export async function requireStaff(context) {
  try {
    if (!context.env.DB) return new Response('Brak powiązania bazy D1: DB.', { status: 503 });
    const email = await accessEmail(context.request, context.env);
    if (!email) return new Response('Wymagane logowanie Cloudflare Access.', { status: 401 });
    const staff = await context.env.DB.prepare(
      'SELECT id, full_name, email, role, active FROM staff WHERE email=? AND active=1'
    ).bind(email).first();
    if (!staff) return new Response('To konto nie ma dostępu do panelu RBcars.', { status: 403 });
    context.data.staff = staff;
    const response = await context.next();
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'no-referrer');
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    console.error('RBcars private auth error:', error.message);
    return new Response('Problem z autoryzacją lub połączeniem z bazą.', { status: 503 });
  }
}
