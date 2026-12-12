// GET ?sid=cs_... after Checkout -> {token, ...summary}. The app stores the token.
import {json, makeToken, stripe, summary} from '../../_lib/stripe.js';

export async function onRequestGet({request, env}) {
  const sid = new URL(request.url).searchParams.get('sid') || '';
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid)) return json({error: 'bad sid'}, 400);
  try {
    const s = await stripe(env, 'GET', 'checkout/sessions/' + sid);
    if (s.status !== 'complete' || !s.customer) return json({status: 'pending'});
    const customer = typeof s.customer === 'string' ? s.customer : s.customer.id;
    return json({token: await makeToken(env, customer), ...(await summary(env, customer))});
  } catch {
    return json({error: 'stripe'}, 503);
  }
}
