// POST {token} -> subscription summary (status, plan, trialEnd, periodEnd, cancelAtEnd).
import {json, readToken, summary} from '../../_lib/stripe.js';

export async function onRequestPost({request, env}) {
  let b;
  try { b = await request.json(); } catch { return json({error: 'bad json'}, 400); }
  const customer = await readToken(env, b?.token);
  if (!customer) return json({error: 'bad token'}, 401);
  try { return json(await summary(env, customer)); } catch { return json({error: 'stripe'}, 503); }
}
