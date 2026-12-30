/* Bourbon Films | cookies, consentimento e medição opcional.
   Nada opcional é gravado no aparelho nem carregado de terceiros antes de a pessoa autorizar.
   Três grupos: necessários (sempre), métricas (medição própria e GA4) e marketing (Meta Pixel e Google Ads).
   GA4 e Google Ads só existem se um identificador for salvo na Central Bourbon, em Integrações. */
(function () {
  'use strict';
  if (window.bfConsent) return;
  var K = 'bf-consent-v1', VERSAO = 1, VALIDADE = 365 * 864e5;
  var API = 'https://firestore.googleapis.com/v1/projects/bourbon-films/databases/(default)/documents';
  var CHAVE = 'AIzaSyAkk31IuRuf9A9u-c4L9BtM7Wrxpw2KHzs'; /* pública por natureza: quem protege são as regras do Firestore */
  var PADRAO = { pixel: '880805848416367', ga4: '', ads: '', adsRotulo: '' };
  var cfg = PADRAO, cfgP = null, ouvintes = [], carregado = {}, caixa = null, aberturaManual = null;

  /* ---------- escolha guardada ---------- */
  function ler() {
    try {
      var c = JSON.parse(localStorage.getItem(K) || 'null');
      if (!c || c.v !== VERSAO || typeof c.metricas !== 'boolean' || typeof c.marketing !== 'boolean') return null;
      var idade = Date.now() - Date.parse(c.em);
      return idade >= -864e5 && idade < VALIDADE ? c : null;
    } catch (e) { return null; }
  }
  var escolha = ler();
  function codigo() {
    var a = 'abcdefghjkmnpqrstuvwxyz23456789', s = '';
    crypto.getRandomValues(new Uint8Array(16)).forEach(function (b) { s += a[b % a.length]; });
    return s;
  }
  function interno() { try { return localStorage.getItem('bf-interno') === '1'; } catch (e) { return false; } }
  function portal() { return !!(document.body && document.body.dataset.portal); }

  /* ---------- configuração pública (identificadores das ferramentas) ---------- */
  function valida(d) {
    var f = (d && d.fields) || {}, t = function (n) { return (f[n] && f[n].stringValue) || ''; };
    return {
      pixel: f.pixelAtivo && f.pixelAtivo.booleanValue === false ? '' : PADRAO.pixel,
      ga4: /^G-[A-Z0-9]{6,14}$/.test(t('ga4')) ? t('ga4') : '',
      ads: /^AW-\d{8,13}$/.test(t('ads')) ? t('ads') : '',
      adsRotulo: /^[\w-]{6,40}$/.test(t('adsRotulo')) ? t('adsRotulo') : ''
    };
  }
  function config() {
    if (!cfgP) cfgP = fetch(API + '/site/medicao?key=' + CHAVE, { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return (cfg = valida(d)); })
      .catch(function () { return cfg; });
    return cfgP;
  }
  function ferramentas(c, e) {
    var l = [];
    if (e.metricas) { l.push('proprio'); if (c.ga4) l.push('ga4'); }
    if (e.marketing) { if (c.pixel) l.push('meta'); if (c.ads) l.push('ads'); }
    return l;
  }

  /* ---------- registro da escolha (sem nome, e-mail ou IP) ---------- */
  function campo(v) { return typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }; }
  function gravar(colecao, id, dados) {
    var campos = {}; Object.keys(dados).forEach(function (k) { campos[k] = campo(dados[k]); });
    return fetch(API + ':commit?key=' + CHAVE, {
      method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{ update: { name: API.split('/v1/')[1] + '/' + colecao + '/' + id, fields: campos }, updateTransforms: [{ fieldPath: 'em', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] })
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function registrar() {
    var e = escolha; if (!e || e.reg || interno()) return;
    gravar('consentimentos', e.id, { v: e.v, metricas: e.metricas, marketing: e.marketing, acao: e.acao, anterior: e.ant || '', f: (e.f || []).join(','), p: location.pathname.slice(0, 80) })
      .then(function (ok) { if (ok && escolha === e) { e.reg = 1; salvar(e); } });
  }
  function salvar(e) { try { localStorage.setItem(K, JSON.stringify(e)); } catch (x) {} }

  /* ---------- aplicar, carregar e retirar ferramentas ---------- */
  function script(src) { var s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); }
  function meta() {
    if (!cfg.pixel) return;
    if (carregado.meta) { window.fbq('consent', 'grant'); return; }
    carregado.meta = 1;
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    window.fbq('consent', 'grant');
    window.fbq('set', 'autoConfig', false, cfg.pixel); /* sem leitura automática de botões e formulários */
    window.fbq('init', cfg.pixel); window.fbq('track', 'PageView');
    script('https://connect.facebook.net/en_US/fbevents.js');
  }
  function sinaisGoogle(e) {
    var s = function (b) { return b ? 'granted' : 'denied'; };
    return { analytics_storage: s(e.metricas), ad_storage: s(e.marketing), ad_user_data: s(e.marketing), ad_personalization: s(e.marketing) };
  }
  function google(e) {
    var ga = e.metricas && permitida('ga4') && cfg.ga4, ads = e.marketing && permitida('ads') && cfg.ads;
    if (!ga && !ads) return;
    if (!window.gtag) {
      window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', sinaisGoogle({}));
      window.gtag('js', new Date());
      script('https://www.googletagmanager.com/gtag/js?id=' + (ga || ads));
    }
    window.gtag('consent', 'update', sinaisGoogle(e));
    if (ga) { window['ga-disable-' + ga] = false; if (!carregado.ga4) { carregado.ga4 = 1; window.gtag('config', ga, { allow_google_signals: !!e.marketing, allow_ad_personalization_signals: !!e.marketing, cookie_expires: 34128000 }); } }
    if (ads && !carregado.ads) { carregado.ads = 1; window.gtag('config', ads); }
  }
  function permitida(n) { return !!escolha && (escolha.f || []).indexOf(n) >= 0; }
  function apagarCookies(re) {
    var host = location.hostname.replace(/^www\./, '');
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim(); if (!re.test(n)) return;
      ['', ';domain=' + host, ';domain=.' + host].forEach(function (d) { document.cookie = n + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/' + d; });
    });
  }
  function limpar(e) {
    if (!e.metricas) {
      try { ['bf-origem-v1', 'bf-v'].forEach(function (k) { localStorage.removeItem(k); }); ['bf-s', 'bf-sc'].forEach(function (k) { sessionStorage.removeItem(k); }); } catch (x) {}
      if (cfg.ga4) window['ga-disable-' + cfg.ga4] = true;
      apagarCookies(/^_ga/);
    }
    if (!e.marketing) { if (window.fbq) window.fbq('consent', 'revoke'); apagarCookies(/^(_fbp|_fbc|_gcl)/); }
    if (window.gtag) window.gtag('consent', 'update', sinaisGoogle(e));
  }
  function aplicar() {
    var e = escolha; if (!e) return;
    limpar(e);
    ouvintes.forEach(function (f) { try { f(e); } catch (x) {} });
    if (portal() || interno() || (!e.metricas && !e.marketing)) return;
    config().then(function (c) {
      if (escolha !== e) return;
      if (e.marketing && permitida('meta')) meta();
      google(e);
      /* ferramenta nova desde a última escolha: não carrega e pergunta de novo */
      var novas = ferramentas(c, e).filter(function (n) { return !permitida(n); });
      if (novas.length) mostrar(false);
    });
  }
  function definir(metricas, marketing, acao) {
    var ant = escolha ? escolha.id : '';
    escolha = { v: VERSAO, id: codigo(), metricas: !!metricas, marketing: !!marketing, acao: acao, em: new Date().toISOString() };
    if (ant) escolha.ant = ant;
    escolha.f = ferramentas(cfg, escolha);
    salvar(escolha); fechar(); aplicar(); registrar();
  }

  /* ---------- eventos repassados às ferramentas autorizadas (nunca com dados pessoais) ---------- */
  var MAPA = { whatsapp: ['Contact', 'clique_whatsapp'], filme: [null, 'filme_iniciado'], montar_abriu: [null, 'briefing_aberto'], envio: ['Lead', 'generate_lead'], contato: ['Contact', 'clique_email'] };
  function evento(t, x) {
    var m = MAPA[t]; if (!m || !escolha || interno()) return;
    if (escolha.marketing && carregado.meta && m[0]) window.fbq('track', m[0]);
    if (escolha.metricas && carregado.ga4) window.gtag('event', m[1], t === 'filme' ? { filme: String(x || '').slice(0, 20) } : {});
    if (escolha.marketing && carregado.ads && t === 'envio' && cfg.adsRotulo) window.gtag('event', 'conversion', { send_to: cfg.ads + '/' + cfg.adsRotulo });
  }

  /* ---------- aviso ---------- */
  var CSS = '.bf-ck{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:95;width:min(400px,calc(100vw - 32px));max-height:calc(100dvh - 96px);overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:18px;border-radius:18px;background:rgba(22,22,23,.94);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border:1px solid rgba(255,255,255,.14);box-shadow:0 18px 50px -12px rgba(0,0,0,.8);color:#F5F5F7;font:400 14px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;letter-spacing:-.01em;animation:bfck .35s cubic-bezier(.22,1,.36,1)}' +
    '.bf-ck[hidden],.bf-ck [hidden]{display:none!important}.has-nle .bf-ck{bottom:calc(60px + env(safe-area-inset-bottom))}' +
    '@keyframes bfck{from{opacity:0;transform:translateY(12px)}}' +
    '.bf-ck *{box-sizing:border-box}.bf-ck p,.bf-ck h2,.bf-ck fieldset{margin:0;padding:0;border:0}.bf-ck p{color:#D2D2D7;text-wrap:pretty}' +
    '.bf-ck h2{font-size:16px;font-weight:600;line-height:1.3;color:#F5F5F7}.bf-ck h2:focus{outline:none}' +
    '.bf-ck a{color:#F5F5F7;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(255,255,255,.35)}' +
    '.bf-ck-b{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}' +
    '.bf-ck button{-webkit-appearance:none;appearance:none;min-height:44px;padding:0 10px;border:0;border-radius:999px;background:rgba(255,255,255,.14);color:#F5F5F7;font:500 14px/1.2 inherit;font-family:inherit;letter-spacing:-.01em;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:background-color .15s}' +
    '.bf-ck button:hover{background:rgba(255,255,255,.22)}.bf-ck button:active{background:rgba(255,255,255,.28)}' +
    '.bf-ck button:focus-visible,.bf-ck a:focus-visible,.bf-ck input:focus-visible+i{outline:2px solid #F5A020;outline-offset:2px}.bf-ck a{border-radius:3px}' +
    '.bf-ck .bf-ck-t{background:none;color:#F5F5F7;grid-column:1/-1;min-height:44px;margin:-2px 0 -8px;border:0}.bf-ck .bf-ck-t:hover{background:rgba(255,255,255,.08)}' +
    '.bf-ck .bf-ck-s{grid-column:1/-1;background:#F5F5F7;color:#000}.bf-ck .bf-ck-s:hover{background:#fff}' +
    '.bf-ck label,.bf-ck-l{display:grid;grid-template-columns:1fr auto;gap:2px 14px;align-items:center;padding:12px 0;border-top:1px solid rgba(255,255,255,.1);cursor:pointer}.bf-ck-l{cursor:default}.bf-ck fieldset{margin-top:12px}' +
    '.bf-ck b{font-weight:600;color:#F5F5F7}.bf-ck label span,.bf-ck-l span{grid-column:1;color:#A1A1A6;font-size:13px;line-height:1.4}.bf-ck-l em{font-style:normal;color:#A1A1A6;font-size:13px;grid-row:1;grid-column:2}' +
    '.bf-ck input{position:absolute;opacity:0;width:1px;height:1px}.bf-ck i{grid-column:2;grid-row:1/span 2;width:46px;height:28px;border-radius:999px;background:rgba(255,255,255,.2);position:relative;transition:background-color .2s}' +
    '.bf-ck i::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .2s}.bf-ck input:checked+i{background:#F5A020}.bf-ck input:checked+i::after{transform:translateX(18px)}' +
    '.bf-ck-h{display:flex;justify-content:space-between;align-items:center;gap:12px}.bf-ck .bf-ck-x{width:44px;padding:0;margin:-10px -10px -10px 0;background:none;font-size:22px;line-height:1}' +
    '@media (max-width:600px){.bf-ck{left:10px;right:10px;width:auto;bottom:calc(10px + env(safe-area-inset-bottom));padding:14px;border-radius:16px}.has-nle .bf-ck{bottom:calc(46px + env(safe-area-inset-bottom))}.bf-ck-on .wpp-fab,.bf-ck-on .bf-dev{visibility:hidden}.bf-ck-b{margin-top:12px}}' +
    '.nav-open .bf-ck{visibility:hidden}' +
    '.bf-ck-pref{-webkit-appearance:none;appearance:none;background:none;border:0;padding:0;font:inherit;letter-spacing:inherit;color:inherit;cursor:pointer;text-align:left}.bf-ck-pref:hover{text-decoration:underline}.bf-ck-pref:focus-visible{outline:2px solid #F5A020;outline-offset:3px;border-radius:3px}' +
    '@media (prefers-reduced-motion:reduce){.bf-ck{animation:none}.bf-ck *,.bf-ck i::after{transition:none!important}}@media (prefers-reduced-transparency:reduce){.bf-ck{background:#161617;-webkit-backdrop-filter:none;backdrop-filter:none}}@media (forced-colors:active){.bf-ck button,.bf-ck i{border:1px solid ButtonText}}@media print{.bf-ck{display:none}}';
  function estilo() { if (document.getElementById('bf-ck-css')) return; var s = document.createElement('style'); s.id = 'bf-ck-css'; s.textContent = CSS; document.head.appendChild(s); }
  function montar() {
    estilo();
    caixa = document.createElement('section'); caixa.className = 'bf-ck'; caixa.setAttribute('aria-label', 'Preferências de cookies'); caixa.lang = 'pt-BR';
    /* texto fixo, sem dados de fora: não há entrada do visitante neste HTML */
    caixa.innerHTML =
      '<div data-n="1"><p>Utilizamos cookies para melhorar sua experiência e compreender como nosso trabalho chega até você. <a href="/cookies.html">Saiba mais</a></p>' +
      '<div class="bf-ck-b"><button type="button" data-a="todos">Aceitar todos</button><button type="button" data-a="necessarios">Apenas necessários</button><button type="button" class="bf-ck-t" data-a="abrir">Personalizar</button></div></div>' +
      '<div data-n="2" hidden><div class="bf-ck-h"><h2 tabindex="-1">Preferências de cookies</h2><button type="button" class="bf-ck-x" data-a="fechar" aria-label="Fechar sem alterar">×</button></div>' +
      '<fieldset><legend style="position:absolute;clip-path:inset(50%)">Escolha o que autoriza</legend>' +
      '<div class="bf-ck-l"><b>Necessários</b><em>Sempre ativos</em><span>Fazem o site, os formulários e a área do cliente funcionarem.</span></div>' +
      '<label><b>Métricas</b><input type="checkbox" role="switch" data-c="metricas"><i aria-hidden="true"></i><span>Por onde você chegou, páginas vistas e filmes assistidos.</span></label>' +
      '<label><b>Marketing</b><input type="checkbox" role="switch" data-c="marketing"><i aria-hidden="true"></i><span>Mede o resultado dos nossos anúncios e permite mostrá-los de novo a quem já visitou.</span></label></fieldset>' +
      '<div class="bf-ck-b" style="margin-top:4px"><button type="button" class="bf-ck-s" data-a="salvar">Salvar escolhas</button><button type="button" data-a="todos">Aceitar todos</button><button type="button" data-a="necessarios">Apenas necessários</button></div>' +
      '<p style="margin-top:12px;font-size:13px">Isto não autoriza contato comercial. <a href="/cookies.html">Política de cookies</a></p></div>';
    caixa.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'todos') definir(true, true, 'todos');
      else if (a === 'necessarios') definir(false, false, 'necessarios');
      else if (a === 'salvar') definir(caixa.querySelector('[data-c=metricas]').checked, caixa.querySelector('[data-c=marketing]').checked, 'personalizado');
      else if (a === 'abrir') nivel(2);
      else if (a === 'fechar') { if (escolha) fechar(); else nivel(1); }
    });
    caixa.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !caixa.querySelector('[data-n="2"]').hidden) { ev.stopPropagation(); if (escolha) fechar(); else nivel(1); } });
    document.body.appendChild(caixa);
  }
  function nivel(n) {
    caixa.querySelector('[data-n="1"]').hidden = n !== 1; caixa.querySelector('[data-n="2"]').hidden = n !== 2;
    if (n === 2) {
      ['metricas', 'marketing'].forEach(function (c) { caixa.querySelector('[data-c=' + c + ']').checked = !!(escolha && escolha[c]); });
      caixa.querySelector('h2').focus({ preventScroll: true });
    } else if (document.activeElement === document.body) caixa.querySelector('[data-a=abrir]').focus({ preventScroll: true });
  }
  function mostrar(manual) {
    if (!manual && (window.parent !== window || portal())) return;
    config(); if (!caixa) montar();
    caixa.hidden = false; document.documentElement.classList.add('bf-ck-on');
    if (manual) { aberturaManual = document.activeElement; nivel(2); }
    else { caixa.querySelector('[data-n="1"]').hidden = false; caixa.querySelector('[data-n="2"]').hidden = true; }
  }
  function fechar() {
    if (!caixa || caixa.hidden) return;
    caixa.hidden = true; document.documentElement.classList.remove('bf-ck-on');
    if (aberturaManual && aberturaManual.focus) aberturaManual.focus({ preventScroll: true }); aberturaManual = null;
  }

  /* páginas sem o site.js (briefing.html): mesma medição própria, mesma autorização */
  function medir(t) {
    evento(t);
    if (!escolha || !escolha.metricas || interno()) return;
    var s = '', c = 'direto', r = 'direto', d = new Date(), z = function (n) { return String(n).padStart(2, '0'); };
    try { s = sessionStorage.getItem('bf-s') || codigo().slice(0, 10); sessionStorage.setItem('bf-s', s); c = sessionStorage.getItem('bf-sc') || 'direto'; } catch (x) {}
    try { if (document.referrer) { var h = new URL(document.referrer).hostname; r = h === location.hostname ? 'interno' : h.replace(/^www\./, ''); } } catch (x) {}
    gravar('eventos', codigo(), { t: t, p: location.pathname.slice(0, 80), r: r.slice(0, 80), dv: innerWidth < 768 ? 'm' : 'd', dia: d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()), x: '', c: c.slice(0, 20), s: s.slice(0, 12), i: false, v: false });
  }

  window.bfConsent = {
    tem: function (c) { return !!(escolha && escolha[c]); },
    escolha: function () { return escolha ? JSON.parse(JSON.stringify(escolha)) : null; },
    aoMudar: function (f) { ouvintes.push(f); if (escolha) f(escolha); },
    abrir: function () { mostrar(true); },
    evento: evento, medir: medir, gravar: gravar, codigo: codigo, config: config
  };

  function iniciar() {
    estilo();
    document.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('[data-bf-cookies]')) mostrar(true); });
    addEventListener('storage', function (ev) { if (ev.key === K) { escolha = ler(); if (escolha) { fechar(); aplicar(); } } });
    if (escolha) { aplicar(); registrar(); }
    else { limpar({ metricas: false, marketing: false }); setTimeout(function () { if (!escolha) mostrar(false); }, 700); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
