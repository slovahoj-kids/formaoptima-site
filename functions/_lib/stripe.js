// Shared helpers for the subscription API (Cloudflare Pages Functions).
// Secret: STRIPE_SECRET_KEY (Pages > Settings > Variables and secrets). Never in the repo.
// Prices are found by lookup key, so no price ids live in code: fo_month, fo_year.

export const LOOKUP = {month: 'fo_month', year: 'fo_year'};
const LOCALES = {en: 'en', de: 'de', ru: 'ru'};
export const locale = l => LOCALES[l] || 'auto';

export const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'},
});

// Form-encode nested params the way the Stripe API expects (a[b][0]=c).
export function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out); else out.append(key, String(v));
  }
  return out;
}

export async function stripe(env, method, path, params) {
  if (!env.STRIPE_SECRET_KEY) throw new Error('not configured');
  const url = 'https://api.stripe.com/v1/' + path + (method === 'GET' && params ? '?' + form(params) : '');
  const r = await fetch(url, {
    method,
    headers: {authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'content-type': 'application/x-www-form-urlencoded', 'stripe-version': '2025-03-31.basil'},
    body: method === 'GET' ? undefined : form(params || {}),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || 'stripe ' + r.status);
  return data;
}

// The app keeps a signed token instead of an account: base64url(customerId).hmac
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function key(env) {
  const secret = env.TOKEN_SECRET || env.STRIPE_SECRET_KEY;
  return crypto.subtle.importKey('raw', enc.encode('fo-token:' + secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
}
export async function makeToken(env, customer) {
  const body = b64u(enc.encode(customer));
  return body + '.' + b64u(await crypto.subtle.sign('HMAC', await key(env), enc.encode(body)));
}
export async function readToken(env, token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const want = b64u(await crypto.subtle.sign('HMAC', await key(env), enc.encode(body)));
  if (want.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff) return null;
  return new TextDecoder().decode(Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
}

// Short summary of the customer's best subscription.
export async function summary(env, customer) {
  const list = await stripe(env, 'GET', 'subscriptions', {customer, status: 'all', limit: 10});
  const rank = {active: 4, trialing: 3, past_due: 2};
  const sub = (list.data || []).sort((a, b) => (rank[b.status] || 0) - (rank[a.status] || 0))[0];
  if (!sub) return {status: 'none'};
  const item = sub.items?.data?.[0];
  const lk = item?.price?.lookup_key;
  return {
    status: sub.status,
    plan: lk === LOOKUP.year ? 'year' : lk === LOOKUP.month ? 'month' : '',
    trialEnd: sub.trial_end || null,
    periodEnd: item?.current_period_end || sub.current_period_end || null,
    cancelAtEnd: !!sub.cancel_at_period_end,
  };
}

export const isPremium = s => ['active', 'trialing'].includes(s?.status);
