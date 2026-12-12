/* FormaOptima i18n: EN, DE, RU.
   Russian is the source language: every text in app.js and data.js is a key,
   and i18n/en.js, i18n/de.js map it to the translation.
   tr('Текст {0}', x) translates and fills {0}, {1}...; trq() does the same and
   escapes the result for use inside an onclick="f('...')" attribute.
   Language: ?lang=xx in the URL, else the saved choice, else the browser language, else English.
   Untranslated keys fall back to Russian and are collected in I18N.missing. */
'use strict';
const I18N = (() => {
  const list = ['en', 'de', 'ru'];
  const names = {en:'English', de:'Deutsch', ru:'Русский'};
  const locales = {en:'en-US', de:'de-DE', ru:'ru-RU'};
  const KEY = 'fo-lang';
  const ok = l => list.includes(l);
  let lang = new URLSearchParams(location.search).get('lang');
  if (ok(lang)) localStorage.setItem(KEY, lang);
  else lang = localStorage.getItem(KEY);
  if (!ok(lang)) lang = (navigator.languages || [navigator.language || '']).map(l => String(l).slice(0, 2).toLowerCase()).find(ok) || 'en';
  document.documentElement.lang = lang;
  const dicts = {}, missing = new Set();
  const SKIP = new Set(['id', 'clip', 'th', 'cam', 'inv', 'goals', 'from', 'g', '_ru']);

  // Translate the catalogue in data.js in place; originals stay in obj._ru
  // (the muscle map matches muscles by their Russian names).
  function walk(v) {
    if (Array.isArray(v)) { v.forEach((x, i) => { if (typeof x === 'string') v[i] = tr(x); else walk(x); }); return; }
    if (!v || typeof v !== 'object') return;
    for (const k of Object.keys(v)) {
      if (SKIP.has(k)) continue;
      const x = v[k];
      if (typeof x === 'string') { const t = tr(x); if (t !== x) { (v._ru = v._ru || {})[k] = x; v[k] = t; } }
      else if (Array.isArray(x) && x.every(s => typeof s === 'string')) { const t = x.map(s => tr(s)); if (t.some((s, i) => s !== x[i])) { (v._ru = v._ru || {})[k] = x; v[k] = t; } }
      else walk(x);
    }
  }
  return {
    list, names, lang, locale: locales[lang], missing,
    add(l, d) { dicts[l] = Object.assign(dicts[l] || {}, d); },
    get dict() { return dicts[lang] || {}; },
    set(l) { if (ok(l)) { localStorage.setItem(KEY, l); location.reload(); } },
    // Called once from app.js, after data.js is loaded.
    data() {
      if (lang === 'ru') return;
      [GOALS, SECTIONS, PROGRAMS, DEVICES, PARQ].forEach(walk);
      document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = tr(el.getAttribute('data-i18n')); });
      document.querySelectorAll('[data-i18n-label]').forEach(el => el.setAttribute('aria-label', tr(el.getAttribute('data-i18n-label'))));
      document.title = tr(document.title);
    },
  };
})();

function tr(s, ...a) {
  let r = s;
  if (I18N.lang !== 'ru' && s) {
    const d = I18N.dict;
    if (Object.prototype.hasOwnProperty.call(d, s)) r = d[s];
    else if (/[А-Яа-яЁё]/.test(s) && !I18N.missing.has(s)) { I18N.missing.add(s); console.debug('[i18n] missing ' + I18N.lang + ':', s); }
  }
  return a.length ? r.replace(/\{(\d+)\}/g, (m, i) => (a[i] ?? m)) : r;
}
function trq(s, ...a) { return tr(s, ...a).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;'); }

// Load only the dictionary for the chosen language (Russian needs none).
if (I18N.lang !== 'ru') document.write(`<script src="i18n/${I18N.lang}.js?v=1"><\/script>`);
