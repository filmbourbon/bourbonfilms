/* Bourbon Films | cookies, consentimento e medição opcional.
   Nada opcional é gravado no aparelho nem carregado de terceiros antes de a pessoa autorizar.
   A contagem de visitas soma totais no banco, sem cookie, sem código por pessoa e sem ligar uma página à outra. Dá para desligar.
   Três grupos: necessários (sempre), métricas (medição própria e GA4) e marketing (Meta Pixel e Google Ads).
   GA4 e Google Ads só existem se um identificador for salvo na Central Bourbon, em Integrações. */
(function () {
  'use strict';
  if (window.bfConsent) return;
  var K = 'bf-consent-v1', VERSAO = 1, VALIDADE = 365 * 864e5;
  var API = 'https://firestore.googleapis.com/v1/projects/bourbon-films/databases/(default)/documents';
  var CHAVE = 'AIzaSyAkk31IuRuf9A9u-c4L9BtM7Wrxpw2KHzs'; /* pública por natureza: quem protege são as regras do Firestore */
  var PADRAO = { pixel: '880805848416367', ga4: '', ads: '', adsRotulo: '' };
  var cfg = PADRAO, cfgP = null, ouvintes = [], carregado = {}, caixa = null, aberturaManual = null, aberta = false;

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
      /* ferramenta nova desde a última escolha: não carrega para quem já escolheu e não pergunta de novo.
         Só passa a valer quando a pessoa rever as preferências. */
    });
  }
  function definir(metricas, marketing, acao) {
    var ant = escolha ? escolha.id : '';
    escolha = { v: VERSAO, id: codigo(), metricas: !!metricas, marketing: !!marketing, acao: acao, em: new Date().toISOString() };
    if (ant) escolha.ant = ant;
    escolha.f = ferramentas(cfg, escolha);
    salvar(escolha); fechar(); esquecerEspera(); aplicar();
    /* se a lista de ferramentas ainda estava chegando, completa o registro antes de guardar */
    var e = escolha; config().then(function (c) { if (escolha !== e) return; e.f = ferramentas(c, e); salvar(e); aplicar(); registrar(); });
  }

  /* ---------- contagem anônima de visitas ----------
     Soma 1 em totais do dia (páginas, canal, campanha, região pelo fuso horário, tipo de aparelho). Nada é gravado no aparelho,
     não existe identificador e um acesso não pode ser ligado a outro. Por isso conta visitas, e não pessoas.
     Não roda em aparelho da equipe, robô, área do cliente, com sinal de privacidade do navegador ou se a pessoa desligou. */
  var SEM = 'bf-sem-contagem';
  function contagemDesligada() { try { return localStorage.getItem(SEM) === '1'; } catch (e) { return false; } }
  function slug(v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, ''); }
  /* mesma tabela de canais do site.js */
  function canal(q, ref) {
    var g = function (n) { return (q.get(n) || '').toLowerCase(); }, s = g('utm_source'), m = g('utm_medium');
    if (g('gclid') || (/google/.test(s) && /cpc|ppc|paid|ads/.test(m))) return 'google-ads';
    if (g('ref')) return 'indicacao';
    if (s) return /insta|^ig$/.test(s) ? 'instagram' : /face|^fb$|meta/.test(s) ? 'facebook' : /youtube|^yt$/.test(s) ? 'youtube' : /whats|^wa$/.test(s) ? 'whatsapp' : /mail|newsletter/.test(s) || /e-?mail/.test(m) ? 'email' : /google/.test(s) ? 'google' : /parceir|partner/.test(s + m) ? 'parceiro' : 'campanha';
    if (g('fbclid')) return 'facebook';
    if (!ref) return 'direto';
    return /(^|\.)instagram\.com$/.test(ref) ? 'instagram' : /(^|\.)google\.[a-z.]+$/.test(ref) ? 'google' : /(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(ref) ? 'facebook' : /(^|\.)(youtube\.com|youtu\.be)$/.test(ref) ? 'youtube' : /whatsapp|(^|\.)wa\.me$/.test(ref) ? 'whatsapp' : /mail\.|outlook|gmail/.test(ref) ? 'email' : /bing\.|duckduckgo|yahoo|ecosia|search\.brave/.test(ref) ? 'busca-outros' : /linkedin/.test(ref) ? 'linkedin' : 'site-externo';
  }
  function regiao() {
    var f = ''; try { f = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    var c = f.split('/').pop(), M = { Fortaleza: 'pb-ce-rn-pi-ma', Recife: 'pe', Noronha: 'pe', Maceio: 'al-se', Bahia: 'ba', Sao_Paulo: 'sul-sudeste-go-df', Belem: 'pa-ap', Santarem: 'pa-ap', Araguaina: 'to', Manaus: 'am-rr-ro-ac', Boa_Vista: 'am-rr-ro-ac', Porto_Velho: 'am-rr-ro-ac', Rio_Branco: 'am-rr-ro-ac', Eirunepe: 'am-rr-ro-ac', Cuiaba: 'mt-ms', Campo_Grande: 'mt-ms' };
    return M[c] || (/^America\//.test(f) ? 'exterior-americas' : /^Europe\//.test(f) || f === 'Atlantic/Madeira' || f === 'Atlantic/Azores' ? 'exterior-europa' : f && f !== 'UTC' ? 'exterior-outros' : 'desconhecida');
  }
  function podeContar() {
    return !(portal() || interno() || contagemDesligada() || window.parent !== window || navigator.webdriver || /bot|crawl|spider|headless|lighthouse|preview/i.test(navigator.userAgent) || navigator.globalPrivacyControl || navigator.doNotTrack === '1' || !/(^|\.)bourbonfilms\.com\.br$/.test(location.hostname));
  }
  /* cada item soma 1 no total do dia: [dimensão, chave] */
  function somar(l) {
    var d = new Date(Date.now() - 108e5), dia = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); /* dia de Brasília */
    fetch(API + ':commit?key=' + CHAVE, {
      method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: l.map(function (x) { return { update: { name: API.split('/v1/')[1] + '/audiencia/' + dia + '_' + x[0] + '_' + x[1], fields: { dia: campo(dia), d: campo(x[0]), k: campo(x[1]) } }, updateMask: { fieldPaths: ['dia', 'd', 'k'] }, updateTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }] }; }) })
    }).catch(function () {});
  }
  /* interações, também só em totais: quantos cliques, sem saber de quem */
  var ACOES = { whatsapp: 'whatsapp', filme: 'filme', montar_abriu: 'briefing-aberto', envio: 'pedido-enviado', contato: 'email' };
  function contarAcao(t, x) {
    if (!ACOES[t] || !podeContar()) return;
    var l = [['ac', ACOES[t]]]; if (t === 'filme' && /^[\w-]{1,40}$/.test(x || '')) l.push(['fi', String(x)]);
    somar(l);
  }
  function contar() {
    if (!podeContar()) return;
    var nav = (performance.getEntriesByType('navigation')[0] || {}).type || 'navigate', ref = '';
    try { if (document.referrer) ref = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch (e) {}
    var pg = /não encontrada/i.test(document.title) ? 'pagina-inexistente' : slug(location.pathname.replace(/\.html$/, '').replace(/^\/index$/, '/')) || 'inicio';
    var l = [['tot', 'paginas'], ['pg', pg]];
    /* visita: chegada de fora do site. Recarregar, voltar ou trocar de página aqui dentro não conta como outra */
    if (nav === 'navigate' && ref !== location.hostname.replace(/^www\./, '')) {
      var q = new URLSearchParams(location.search), bruta = q.get('utm_campaign') || '', cp = bruta.indexOf('@') < 0 && !/\d{7}/.test(bruta) ? slug(bruta) : '';
      l.push(['tot', 'visitas'], ['or', canal(q, ref)], ['rg', regiao()], ['dv', Math.min(screen.width, screen.height) < 600 ? 'celular' : navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 1100 ? 'tablet' : 'computador'], ['en', pg]);
      if (ref) l.push(['rf', slug(ref)]);
      if (cp) l.push(['cp', cp]);
    }
    somar(l);
  }

  /* ---------- eventos repassados às ferramentas autorizadas (nunca com dados pessoais) ---------- */
  var MAPA = { whatsapp: ['Contact', 'clique_whatsapp'], filme: [null, 'filme_iniciado'], montar_abriu: [null, 'briefing_aberto'], envio: ['Lead', 'generate_lead'], contato: ['Contact', 'clique_email'] };
  function evento(t, x) {
    contarAcao(t, x);
    var m = MAPA[t]; if (!m || !escolha || interno()) return;
    if (escolha.marketing && carregado.meta && m[0]) window.fbq('track', m[0]);
    if (escolha.metricas && carregado.ga4) window.gtag('event', m[1], t === 'filme' ? { filme: String(x || '').slice(0, 20) } : {});
    if (escolha.marketing && carregado.ads && t === 'envio' && cfg.adsRotulo) window.gtag('event', 'conversion', { send_to: cfg.ads + '/' + cfg.adsRotulo });
  }

  /* ---------- janela de escolha ----------
     Janela modal nativa: o fundo fica inerte e o foco não escapa. Fechar no X ou no Esc vale como "apenas necessários". */
  var CSS = '.bf-ck{position:fixed;inset:0;margin:auto;width:min(500px,calc(100vw - 32px));height:fit-content;max-width:none;max-height:calc(100dvh - 48px);overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:0;border:1px solid rgba(255,255,255,.16);border-radius:28px;background:#161617;color:#F5F5F7;color-scheme:dark;box-shadow:0 40px 120px -20px #000;font:400 17px/1.47 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;letter-spacing:-.015em;text-align:left}' +
    '.bf-ck:not([open]),.bf-ck [hidden]{display:none!important}' +
    '.bf-ck[open]{animation:bfck .6s cubic-bezier(.22,1,.36,1)}' +
    '.bf-ck::backdrop{background:rgba(0,0,0,.5);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);animation:bfckf .6s ease-out}' +
    '.bf-ck-velho{z-index:200;display:block;box-shadow:0 0 0 100vmax rgba(0,0,0,.55)}' +
    '@keyframes bfck{from{opacity:0;transform:translateY(20px) scale(.98)}}@keyframes bfckf{from{opacity:0}}' +
    '.bf-ck-on{overflow:hidden;scrollbar-gutter:stable}' +
    '.bf-ck *{box-sizing:border-box}.bf-ck p,.bf-ck h2,.bf-ck fieldset{margin:0;padding:0;border:0}' +
    '.bf-ck-f{position:relative;height:210px;overflow:hidden;background:#0A0A0A url(/assets/img/logo.svg) 50% 42%/56px no-repeat}' +
    '.bf-ck-f img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 40%;opacity:0;transition:opacity .3s}.bf-ck-f img.bf-ck-ok{opacity:1}' +
    '.bf-ck-f::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(22,22,23,.18) 0%,rgba(22,22,23,.12) 35%,rgba(22,22,23,.7) 78%,#161617)}' +
    '.bf-ck-c{padding:28px 32px 28px}.bf-ck-f+.bf-ck-c{padding-top:8px}' +
    '.bf-ck h2{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:30px;font-weight:600;line-height:1.14;letter-spacing:-.022em;color:#F5F5F7;text-wrap:balance}' +
    '.bf-ck h2:focus{outline:none}' +
    '.bf-ck p{margin-top:12px;color:#D2D2D7;text-wrap:pretty}.bf-ck [data-n="1"] h2{font-size:28px;line-height:1.15}.bf-ck [data-n="1"] p{margin-top:8px}.bf-ck [data-n="1"] .bf-ck-b{grid-template-columns:1fr;grid-auto-rows:1fr}.bf-ck .bf-ck-m{font-size:14px;line-height:1.5;color:#A1A1A6}' +
    '.bf-ck a{color:#F5F5F7;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(255,255,255,.4);border-radius:3px}' +
    '.bf-ck-b{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:22px}' +
    '.bf-ck button{-webkit-appearance:none;appearance:none;min-height:52px;padding:0 16px;border:0;border-radius:999px;background:#F5F5F7;color:#000;font:600 17px/1.2 inherit;font-family:inherit;letter-spacing:-.015em;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:background-color .15s,transform .15s}' +
    '.bf-ck button:hover{background:#fff}.bf-ck button:active{transform:scale(.98)}' +
    '.bf-ck button:focus-visible,.bf-ck a:focus-visible,.bf-ck input:focus-visible+i{outline:3px solid #F5A020;outline-offset:3px}' +
    '.bf-ck .bf-ck-t{grid-column:1/-1;background:rgba(255,255,255,.1);color:#F5F5F7;font-weight:500}.bf-ck .bf-ck-t:hover{background:rgba(255,255,255,.18)}' +
    '.bf-ck .bf-ck-s{grid-column:1/-1}.bf-ck .bf-ck-g{background:rgba(255,255,255,.1);color:#F5F5F7;font-weight:500}.bf-ck .bf-ck-g:hover{background:rgba(255,255,255,.18)}' +
    '.bf-ck .bf-ck-d{min-height:44px;padding:0 16px;background:rgba(255,255,255,.1);color:#F5F5F7;font-weight:500;font-size:15px}.bf-ck .bf-ck-d:hover{background:rgba(255,255,255,.18)}' +
    '.bf-ck .bf-ck-x{position:absolute;z-index:1;top:14px;right:14px;width:44px;min-height:44px;padding:0;display:grid;place-items:center;background:rgba(22,22,23,.78);color:#F5F5F7}.bf-ck .bf-ck-x:hover{background:#3A3A3C}' +
    '.bf-ck-x svg{width:16px;height:16px;stroke:currentColor;stroke-width:2;stroke-linecap:round;fill:none}' +
    '.bf-ck [data-n="2"] h2{font-size:26px;padding-right:52px}' +
    '.bf-ck fieldset{margin-top:14px;min-width:0}' +
    '.bf-ck label,.bf-ck-l{display:grid;grid-template-columns:1fr auto;gap:3px 18px;align-items:center;padding:15px 0;border-top:1px solid rgba(255,255,255,.12);cursor:pointer}.bf-ck-l{cursor:default}' +
    '.bf-ck b{font-weight:600;color:#F5F5F7}.bf-ck label span,.bf-ck-l span{grid-column:1/-1;color:#A1A1A6;font-size:15px;line-height:1.42}' +
    '.bf-ck-l em{font-style:normal;color:#A1A1A6;font-size:15px}' +
    '.bf-ck input{position:absolute;opacity:0;width:1px;height:1px}' +
    '.bf-ck i{width:52px;height:32px;border-radius:999px;background:#6E6E73;position:relative;transition:background-color .2s}' +
    '.bf-ck i::after{content:"";position:absolute;left:3px;top:3px;width:26px;height:26px;border-radius:50%;background:#fff;transition:transform .2s}' +
    '.bf-ck input:checked+i{background:#F5A020}.bf-ck input:checked+i::after{transform:translateX(20px)}' +
    '@media (max-width:600px){.bf-ck{border-radius:26px;max-height:calc(100dvh - 32px - env(safe-area-inset-top) - env(safe-area-inset-bottom))}.bf-ck-f{height:190px}.bf-ck-c{padding:24px 20px 20px}.bf-ck [data-n="1"] h2{font-size:25px}.bf-ck-b{margin-top:20px}.bf-ck label,.bf-ck-l{padding:12px 0}.bf-ck [data-n="2"] h2{font-size:23px}.bf-ck .bf-ck-g{padding:0 6px;font-size:15px;min-height:48px;letter-spacing:-.02em}.bf-ck [data-n="2"] .bf-ck-b{gap:8px;margin-top:8px;padding:10px 0 16px}}' +
    '@media (max-width:600px) and (max-height:660px){.bf-ck-f{height:140px}.bf-ck-c{padding-bottom:16px}.bf-ck p{line-height:1.4}.bf-ck [data-n="1"] button:not(.bf-ck-x){min-height:48px}.bf-ck-b{gap:8px;margin-top:16px}}' +
    '@media (max-width:400px){.bf-ck [data-n="1"] button:not(.bf-ck-x){font-size:16px;padding:0 8px;letter-spacing:-.02em}}' +
    '@media (max-width:359px){.bf-ck{font-size:16px}.bf-ck button{font-size:15px;padding:0 10px}}' +
    '@media (max-height:560px){.bf-ck-f{display:none}.bf-ck-f+.bf-ck-c{padding-top:24px}.bf-ck [data-n="1"] h2{padding-right:44px}}' +
    '@media (min-width:601px) and (max-height:560px){.bf-ck{width:min(660px,calc(100vw - 32px))}.bf-ck [data-n="1"] .bf-ck-b{grid-template-columns:1fr 1fr;margin-top:16px}.bf-ck button{font-size:15px;min-height:48px;padding:0 10px}.bf-ck-f+.bf-ck-c{padding-bottom:18px}}' +
    '.bf-ck .bf-ck-n{margin-top:2px;padding-top:12px;border-top:1px solid rgba(255,255,255,.12)}.bf-ck [data-n="2"] .bf-ck-c{padding-bottom:0}.bf-ck [data-n="2"] .bf-ck-b{position:sticky;bottom:0;margin:14px 0 0;padding:12px 0 22px;background:#161617}.bf-ck .bf-ck-g{white-space:nowrap}' +
    '.bf-ck-pref{-webkit-appearance:none;appearance:none;background:none;border:0;padding:0;font:inherit;letter-spacing:inherit;color:inherit;cursor:pointer;text-align:left}.bf-ck-pref:hover{text-decoration:underline}.bf-ck-pref:focus-visible{outline:2px solid #F5A020;outline-offset:3px;border-radius:3px}' +
    '@media (prefers-reduced-motion:reduce){.bf-ck[open],.bf-ck::backdrop{animation:none}.bf-ck *,.bf-ck i::after{transition:none!important}.bf-ck button:active{transform:none}}' +
    '@media (forced-colors:active){.bf-ck button,.bf-ck i{border:1px solid ButtonText}.bf-ck input:checked+i{background:Highlight;forced-color-adjust:none}}@media print{.bf-ck{display:none!important}}';
  function estilo() { if (document.getElementById('bf-ck-css')) return; var s = document.createElement('style'); s.id = 'bf-ck-css'; s.textContent = CSS; document.head.appendChild(s); }
  /* Fotos reais dos bastidores da Bourbon, sorteadas a cada apresentação. O sorteio não guarda nada: não há código nem histórico.
     A foto não muda enquanto a janela está aberta. Se não carregar, fica a marca sobre fundo escuro.
     Para incluir outra: salvar em assets/img/aviso (900x500) e somar 1 em FOTOS. */
  var FOTOS = 6, foto = '/assets/img/aviso/f' + (1 + Math.floor(Math.random() * FOTOS)) + '.webp', pronta = null;
  function preparar() {
    if (pronta || (navigator.connection && navigator.connection.saveData)) return;
    pronta = new Image(); pronta.decoding = 'async'; pronta.src = foto;
  }
  function colocarFoto() {
    var i = caixa.querySelector('.bf-ck-f img');
    if (navigator.connection && navigator.connection.saveData) { i.remove(); return; }
    i.onload = function () { i.className = 'bf-ck-ok'; }; i.onerror = function () { i.remove(); };
    i.src = foto; if (i.complete && i.naturalWidth) i.className = 'bf-ck-ok';
  }
  function montar() {
    estilo();
    caixa = document.createElement('dialog'); caixa.className = 'bf-ck'; caixa.lang = 'pt-BR';
    caixa.setAttribute('aria-labelledby', 'bf-ck-1');
    /* texto fixo, sem dados de fora: não há entrada do visitante neste HTML */
    caixa.innerHTML =
      '<div data-n="1"><div class="bf-ck-f"><img width="900" height="500" alt="" decoding="async"></div>' +
      '<div class="bf-ck-c"><h2 id="bf-ck-1" tabindex="-1" autofocus>Sua experiência</h2><p id="bf-ck-d">Utilizamos cookies para melhorar sua experiência, compreender nossa audiência e direcionar nossos anúncios.</p>' +
      '<div class="bf-ck-b"><button type="button" data-a="todos">Aceitar todos e continuar</button><button type="button" data-a="necessarios">Continuar apenas com os necessários</button><button type="button" class="bf-ck-t" data-a="abrir">Personalizar</button></div></div></div>' +
      '<div data-n="2" hidden><div class="bf-ck-c"><h2 id="bf-ck-2" tabindex="-1">Preferências de cookies</h2>' +
      '<fieldset aria-labelledby="bf-ck-2">' +
      '<div class="bf-ck-l"><b>Necessários</b><em>Sempre ativos</em><span>Fazem o site, os formulários e a área do cliente funcionarem.</span></div>' +
      '<div class="bf-ck-l"><b>Contagem de visitas</b><button type="button" class="bf-ck-d" data-a="contagem"></button><span data-ct aria-live="polite"></span></div>' +
      '<label><b>Métricas</b><input type="checkbox" role="switch" data-c="metricas"><i aria-hidden="true"></i><span>O caminho da sua visita: por onde chegou, páginas e filmes assistidos.</span></label>' +
      '<label><b>Marketing</b><input type="checkbox" role="switch" data-c="marketing"><i aria-hidden="true"></i><span>Envia dados da visita a empresas como a Meta, para medir nossos anúncios e mostrá-los de novo a quem já visitou.</span></label></fieldset>' +
      '<p class="bf-ck-m bf-ck-n">Recusar não limita o site. Você pode mudar depois, no rodapé. <a href="/cookies.html">Política de cookies</a></p>' +
      '<div class="bf-ck-b"><button type="button" class="bf-ck-s" data-a="salvar">Salvar escolhas</button><button type="button" class="bf-ck-g" data-a="todos">Aceitar todos</button><button type="button" class="bf-ck-g" data-a="necessarios">Apenas necessários</button></div>' +
      '</div></div>' +
      '<button type="button" class="bf-ck-x" data-a="fechar"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14"/></svg></button>';
    caixa.addEventListener('click', function (ev) {
      if (ev.target === caixa && aberturaManual) { fechar(); return; } /* toque no fundo: só quando a pessoa abriu pelo rodapé */
      var b = ev.target.closest('[data-a]'); if (!b || Date.now() - abertaEm < 500) return; /* toque que já estava a caminho da página não vira escolha */ var a = b.dataset.a;
      if (a === 'todos') definir(true, true, 'todos');
      else if (a === 'necessarios') definir(false, false, 'necessarios');
      else if (a === 'salvar') definir(caixa.querySelector('[data-c=metricas]').checked, caixa.querySelector('[data-c=marketing]').checked, 'personalizado');
      else if (a === 'abrir') nivel(2);
      else if (a === 'contagem') { try { if (contagemDesligada()) localStorage.removeItem(SEM); else localStorage.setItem(SEM, '1'); } catch (x) {} rotuloContagem(); }
      else if (a === 'fechar') sair();
    });
    caixa.addEventListener('cancel', function (ev) { ev.preventDefault(); sair(); });
    caixa.addEventListener('close', function () { if (aberta) dispensar(); });
    caixa.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); if (!caixa.showModal) sair(); } });
    document.body.appendChild(caixa);
    colocarFoto();
  }
  /* X e Esc: das preferências volta ao início se ainda não houve escolha; do início, segue só com os necessários */
  function sair() { if (!aberturaManual && !caixa.querySelector('[data-n="2"]').hidden) nivel(1); else dispensar(); }
  function dispensar() {
    if (aberturaManual) { fechar(); return; }
    if (!escolha) { definir(false, false, 'necessarios'); return; }
    fechar();
  }
  function rotuloContagem() {
    var off = contagemDesligada(), b = caixa.querySelector('[data-a=contagem]');
    b.textContent = off ? 'Ligar' : 'Desligar'; b.setAttribute('aria-label', (off ? 'Ligar' : 'Desligar') + ' contagem de visitas');
    caixa.querySelector('[data-ct]').textContent = off ? 'Desligada neste aparelho.' : 'Soma acessos por página, canal, região aproximada e aparelho. Sem cookies e sem identificar você.';
  }
  function nivel(n, semFoco) {
    caixa.querySelector('[data-n="1"]').hidden = n !== 1; caixa.querySelector('[data-n="2"]').hidden = n !== 2;
    caixa.setAttribute('aria-labelledby', 'bf-ck-' + n); if (n === 1) caixa.setAttribute('aria-describedby', 'bf-ck-d'); else caixa.removeAttribute('aria-describedby'); caixa.scrollTop = 0;
    caixa.querySelector('.bf-ck-x').setAttribute('aria-label', aberturaManual ? 'Fechar sem alterar' : n === 2 ? 'Voltar' : 'Fechar e seguir só com os necessários');
    if (n === 2) rotuloContagem();
    if (n === 2) ['metricas', 'marketing'].forEach(function (c) { caixa.querySelector('[data-c=' + c + ']').checked = !!(escolha && escolha[c]); });
    if (!semFoco) caixa.querySelector('#bf-ck-' + n).focus({ preventScroll: true });
  }
  function mostrar(manual) {
    /* as páginas de política ficam livres para leitura: ali a janela só abre pelo botão */
    if (!manual && (window.parent !== window || portal() || /^\/(cookies|privacidade)(\.html)?$/.test(location.pathname))) return;
    config(); if (!caixa) montar();
    if (aberta) return;
    aberturaManual = manual ? document.activeElement || document.body : null;
    nivel(manual ? 2 : 1, true);
    aberta = true; abertaEm = manual ? 0 : Date.now(); document.documentElement.classList.add('bf-ck-on');
    if (caixa.showModal) caixa.showModal();
    else { caixa.setAttribute('open', ''); caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true'); caixa.classList.add('bf-ck-velho'); }
    caixa.scrollTop = 0; caixa.querySelector(manual ? '#bf-ck-2' : '#bf-ck-1').focus({ preventScroll: true });
  }
  /* Primeiro o conteúdo, depois a pergunta: abre com 8 segundos de página visível ou 25% de rolagem, o que vier antes.
     Espera a rolagem parar e não interrompe quem está vendo um filme, digitando ou com o menu aberto. */
  var ESPERA = 8000, TRECHO = .25, relogio = null, abertaEm = 0;
  function ocupado() {
    var a = document.activeElement, h = document.documentElement;
    return h.classList.contains('nav-open') || !!document.querySelector('dialog[open],[aria-modal="true"]:not([hidden]) iframe') || !!document.fullscreenElement ||
      !!(a && (a.tagName === 'IFRAME' || a.isContentEditable || /^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range)$/.test(a.type))));
  }
  /* o tempo segue de uma página para outra na mesma aba (bf-espera, só um número, apagado na escolha ou ao fechar a aba) */
  function lerEspera() { try { return Math.min(ESPERA, Math.max(0, Number(sessionStorage.getItem('bf-espera')) || 0)); } catch (e) { return 0; } }
  function esquecerEspera() { try { sessionStorage.removeItem('bf-espera'); } catch (e) {} }
  function agendar() {
    if (relogio || aberta) return;
    var visto = lerEspera(), aqui = 0, passo = 200, rolouEm = 0, pronto = visto >= ESPERA;
    function rolou() {
      rolouEm = Date.now(); var h = document.documentElement, t = h.scrollHeight - innerHeight, r = t > 40 ? scrollY / t : 0;
      if (r >= TRECHO / 2) preparar();
      if (r >= TRECHO) { pronto = true; visto = ESPERA; }
    }
    addEventListener('scroll', rolou, { passive: true });
    relogio = setInterval(function () {
      if (document.hidden) return;
      visto = Math.min(ESPERA, visto + passo); aqui += passo;
      if (!escolha && aqui % 1000 === 0) try { sessionStorage.setItem('bf-espera', visto); } catch (e) {}
      if (visto >= ESPERA - 3000) preparar();
      if (visto >= ESPERA) pronto = true;
      if (!escolha && (!pronto || aqui < 1200 || Date.now() - rolouEm < 250 || ocupado())) return;
      clearInterval(relogio); relogio = null; removeEventListener('scroll', rolou);
      if (!escolha) { try { sessionStorage.setItem('bf-espera', visto); } catch (e) {} mostrar(false); }
    }, passo);
  }
  function fechar() {
    if (!aberta) return;
    aberta = false; if (caixa.close) caixa.close(); else caixa.removeAttribute('open');
    document.documentElement.classList.remove('bf-ck-on');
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
    estilo(); contar();
    document.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('[data-bf-cookies]')) mostrar(true); });
    addEventListener('storage', function (ev) { if (ev.key === K) { escolha = ler(); if (escolha) { fechar(); aplicar(); } } });
    if (escolha) { aplicar(); registrar(); }
    else { limpar({ metricas: false, marketing: false }); agendar(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
