// POST {token, lang} -> {url} of the Stripe customer portal (cancel, change card, invoices).
import {json, locale, readToken, stripe} from '../../_lib/stripe.js';

export async function onRequestPost({request, env}) {
  let b;
  try { b = await request.json(); } catch { return json({error: 'bad json'}, 400); }
  const customer = await readToken(env, b?.token);
  if (!customer) return json({error: 'bad token'}, 401);
  try {
    const s = await stripe(env, 'POST', 'billing_portal/sessions', {customer, locale: locale(b.lang), return_url: new URL(request.url).origin + '/app/#/profile'});
    return json({url: s.url});
  } catch { return json({error: 'stripe'}, 503); }
}
