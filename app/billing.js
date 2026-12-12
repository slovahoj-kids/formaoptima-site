/* FormaOptima subscription (Stripe Checkout + customer portal) via /api/sub/* (Cloudflare Pages Functions).
   Loaded after app.js; uses its helpers (tr, trq, modal, toast, S, save, V, render, I18N).
   No accounts: after payment the app keeps a signed token in S.sub.token on this device. */
'use strict';
(() => {
  const PRICE = {month: '14,99 €', year: '79,99 €'};
  const PAYWALL_ON = false; // true = premium features locked without an active subscription (turn on at launch)
  const api = (path, body) => fetch('/api/sub/' + path, body ? {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)} : {})
    .then(r => r.json()).catch(() => ({error: 'net'}));
  const day = t => t ? new Date(t * 1000).toLocaleDateString(I18N.locale) : '';
  const premium = () => ['active', 'trialing'].includes(S.sub?.status);
  window.isPremium = () => !PAYWALL_ON || premium();

  window.subLabel = () => {
    const s = S.sub?.status;
    if (s === 'trialing') return tr('пробный период до {0}', day(S.sub.trialEnd));
    if (s === 'active') return S.sub.cancelAtEnd ? tr('до {0}', day(S.sub.periodEnd)) : tr('активна');
    if (s === 'past_due') return tr('проблема с оплатой');
    return tr('7 дней бесплатно');
  };

  window.buy = async plan => {
    toast(tr('Открываем оплату…'));
    const r = await api('checkout', {plan, lang: I18N.lang});
    if (r.url) location.href = r.url;
    else toast(r.error === 'not configured' ? tr('Оплата ещё настраивается, попробуйте позже') : tr('Не удалось открыть оплату, попробуйте ещё раз'), 4000);
  };

  window.manageSub = async () => {
    const r = await api('portal', {token: S.sub?.token, lang: I18N.lang});
    if (r.url) location.href = r.url; else toast(tr('Не удалось открыть управление подпиской'), 4000);
  };

  window.paywall = () => {
    if (S.sub?.token && S.sub.status && S.sub.status !== 'none') return modal(`<h2 style="margin-top:0">FormaOptima Premium</h2>
      <div class="kv"><span>${tr('Статус')}</span><span>${subLabel()}</span><span>${tr('Тариф')}</span><span>${S.sub.plan === 'year' ? tr('Год') : tr('Месяц')}</span></div>
      <button class="btn" onclick="manageSub()">${tr('Управлять подпиской')}</button>
      <p class="note">${tr('Отмена, смена карты и счета — на защищённой странице Stripe.')}</p>`);
    modal(`<h2 style="margin-top:0">FormaOptima Premium</h2>
      <ul style="margin:8px 0 0 18px;font-size:14px;line-height:1.8"><li>${tr('Проверка техники камерой и голосовые поправки')}</li><li>${tr('Все программы и упражнения')}</li><li>${tr('Питание и бот-помощник')}</li></ul>
      <div class="row" style="gap:10px;margin-top:12px">
        <button class="card grow" style="margin:0;text-align:center" onclick="buy('month')"><b>${tr('Месяц')}</b><div class="sub">${tr('{0} в месяц', PRICE.month)}</div></button>
        <button class="card grow" style="margin:0;text-align:center;border-color:var(--red)" onclick="buy('year')"><b>${tr('Год')}</b><div class="sub">${tr('{0} в год · выгода 55%', PRICE.year)}</div></button>
      </div>
      <p class="note">${tr('7 дней бесплатно, списание только после пробного периода. Отменить можно в любой момент.')}</p>
      <p class="note">${tr('Оплата через Stripe: мы не видим и не храним данные карты.')}</p>`);
  };

  // Return from Stripe Checkout: #/paid?sid=cs_...
  V.paid = () => {
    const sid = (location.hash.split('sid=')[1] || '').split('&')[0];
    setTimeout(async () => {
      const r = sid ? await api('verify?sid=' + encodeURIComponent(sid)) : {error: 'no sid'};
      if (r.token) {
        S.sub = {token: r.token, status: r.status, plan: r.plan, trialEnd: r.trialEnd, periodEnd: r.periodEnd, cancelAtEnd: r.cancelAtEnd, checked: Date.now()};
        save();
        toast(tr('Подписка оформлена, спасибо!'), 4000);
        location.hash = '#/today';
      } else {
        const el = document.getElementById('paidMsg');
        if (el) el.textContent = tr('Не удалось подтвердить оплату. Если деньги списаны, напишите нам, мы всё исправим.');
      }
    }, 0);
    return `<h1>${tr('Оплата')}</h1><div class="card"><p id="paidMsg" class="sub">${tr('Проверяем оплату…')}</p></div>`;
  };

  // Refresh the status at most once every 12 hours (renewals, cancellations, failed payments).
  if (S.sub?.token && Date.now() - (S.sub.checked || 0) > 12 * 3600e3) {
    api('status', {token: S.sub.token}).then(r => {
      if (r.status) { Object.assign(S.sub, r, {checked: Date.now()}); save(); }
    });
  }

  if (location.hash.startsWith('#/paid')) render();
})();
