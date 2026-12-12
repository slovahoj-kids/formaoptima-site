// POST {plan: 'month'|'year', lang} -> {url} of a Stripe Checkout page (7-day trial).
import {LOOKUP, json, locale, stripe} from '../../_lib/stripe.js';

export async function onRequestPost({request, env}) {
  let b;
  try { b = await request.json(); } catch { return json({error: 'bad json'}, 400); }
  const lk = LOOKUP[b?.plan];
  if (!lk) return json({error: 'bad plan'}, 400);
  const origin = new URL(request.url).origin;
  try {
    const prices = await stripe(env, 'GET', 'prices', {'lookup_keys[]': lk, active: true, limit: 1});
    const price = prices.data?.[0];
    if (!price) return json({error: 'price missing'}, 503);
    const s = await stripe(env, 'POST', 'checkout/sessions', {
      mode: 'subscription',
      line_items: [{price: price.id, quantity: 1}],
      subscription_data: {trial_period_days: Number(env.TRIAL_DAYS || 7)},
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      automatic_tax: env.STRIPE_TAX === '1' ? {enabled: true} : undefined,
      locale: locale(b.lang),
      success_url: origin + '/app/#/paid?sid={CHECKOUT_SESSION_ID}',
      cancel_url: origin + '/app/#/profile',
    });
    return json({url: s.url});
  } catch (e) {
    return json({error: e.message === 'not configured' ? 'not configured' : 'stripe'}, 503);
  }
}
