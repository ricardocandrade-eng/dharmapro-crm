// ============================================================
// DHARMA PRO — ATRIBUIÇÃO META POR ad_id (referral CTWA)
// Criado em: 02/09/2026
//
// POR QUE EXISTE:
//   Até 01/09 a tradução ad_id → rótulo do CRM morava num MAPA_AD hardcoded
//   dentro do nó 0b da Renata (n8n). Anúncio novo = ad_id fora do mapa = o nó
//   dava `return` e o lead NÃO entrava na aba. Foi o que aconteceu com [AD005]
//   e [AD006], criados em 21/08: 14 das 19 conversas dos últimos 7 dias
//   sumiram, justamente as do anúncio que mais gasta.
//
//   Agora o nó manda o `ad_id` cru e QUEM resolve o nome é o DharmaPro, pela
//   Graph API — com o token que o Painel Ads já usa. Anúncio novo passa a
//   funcionar sozinho, sem deploy no n8n.
//
// GARANTIA: se a Graph API falhar, o lead entra do mesmo jeito, com
// utm_campaign = '(a resolver)' e utm_ad = 'ad:<id>'. Lead nunca se perde por
// causa de atribuição — `reconciliarAdIdsPendentes()` conserta depois.
//
// COLUNAS NOVAS na aba "Leads Meta Ads":
//   P (16) meta_ad_id   — o ad_id cru, como TEXTO (18 dígitos estouram o
//                         precision do Sheets se entrarem como número)
//   Q (17) ctwa_clid    — click id do clique-para-WhatsApp, p/ conciliação
//                         futura com a CAPI
// ============================================================

var COL_META_AD_ID   = 16;  // P
var COL_META_CTWA    = 17;  // Q
var CACHE_ADID_PREFIX = 'meta:ad:';
var PROP_ADID_MAP     = 'META_ADID_MAP_JSON';
var TTL_CACHE_ADID    = 21600; // 6h

/**
 * Garante as colunas P/Q na aba "Leads Meta Ads". Idempotente e barato.
 * Cria as colunas físicas se a planilha ainda não tiver 17.
 */
function _ensureHeaderAdIdMeta_(aba) {
  if (aba.getMaxColumns() < COL_META_CTWA) {
    aba.insertColumnsAfter(aba.getMaxColumns(), COL_META_CTWA - aba.getMaxColumns());
  }
  if (!String(aba.getRange(1, COL_META_AD_ID).getValue() || '').trim()) {
    aba.getRange(1, COL_META_AD_ID, 1, 2).setValues([['meta_ad_id', 'ctwa_clid']]);
    aba.getRange(1, COL_META_AD_ID, 1, 2).setFontWeight('bold');
  }
}

/**
 * ad_id → { campanha (rótulo CRM), anuncio (nome real), campanha_meta }.
 *
 * Três camadas, da mais barata pra mais cara:
 *   1. CacheService (6h) — a esmagadora maioria das chamadas para aqui.
 *   2. ScriptProperties — mapa permanente; sobrevive ao cache e a queda da API.
 *      Um ad_id resolvido uma vez nunca mais precisa da Graph.
 *   3. Graph API `/{ad_id}?fields=name,campaign{name}`.
 *
 * O nome da campanha passa pelo mesmo `_mapearCampanhaMetaParaCRM_()` do
 * dropdown, então o rótulo bate com a aba "Mapeamento Campanhas Meta" e com o
 * que o Painel Ads agrupa. Sem linha de mapeamento, cai no nome truncado — que
 * é o comportamento que já existe hoje, não uma regressão.
 *
 * @param {string} adId
 * @returns {{campanha:string, anuncio:string, campanha_meta:string}|null}
 */
function _resolverAnuncioMeta_(adId) {
  adId = String(adId || '').replace(/\D/g, '');
  if (!adId) return null;

  var cache = CacheService.getScriptCache();
  var hit = cache.get(CACHE_ADID_PREFIX + adId);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }

  var mapa = _getMapaAdIdPersistente_();
  if (mapa[adId]) {
    try { cache.put(CACHE_ADID_PREFIX + adId, JSON.stringify(mapa[adId]), TTL_CACHE_ADID); } catch (e) {}
    return mapa[adId];
  }

  try {
    var json = _metaApiGet_('/' + adId, { fields: 'name,campaign{name}' });
    var nomeAnuncio = String(json.name || '').trim();
    var nomeCamp    = String((json.campaign && json.campaign.name) || '').trim();
    var m = _mapearCampanhaMetaParaCRM_(nomeCamp, _getMapaCampanhasMeta_());

    var res = {
      campanha:      m.label,
      anuncio:       nomeAnuncio || ('ad:' + adId),
      campanha_meta: nomeCamp
    };
    mapa[adId] = res;
    _setMapaAdIdPersistente_(mapa);
    try { cache.put(CACHE_ADID_PREFIX + adId, JSON.stringify(res), TTL_CACHE_ADID); } catch (e) {}
    Logger.log('_resolverAnuncioMeta_: ' + adId + ' → ' + res.campanha + ' / ' + res.anuncio);
    return res;
  } catch (e) {
    Logger.log('_resolverAnuncioMeta_ falhou para ' + adId + ': ' + e.message);
    return null;
  }
}

/** Mapa permanente ad_id → resolução. Nunca lança. */
function _getMapaAdIdPersistente_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(PROP_ADID_MAP) || '{}';
    var p = JSON.parse(raw);
    return (p && typeof p === 'object') ? p : {};
  } catch (e) { return {}; }
}

function _setMapaAdIdPersistente_(mapa) {
  try {
    PropertiesService.getScriptProperties().setProperty(PROP_ADID_MAP, JSON.stringify(mapa || {}));
  } catch (e) { Logger.log('_setMapaAdIdPersistente_ falhou: ' + e.message); }
}

/**
 * Conserta as linhas que entraram com a Graph API fora do ar — as que ficaram
 * com utm_campaign '(a resolver)' ou utm_ad 'ad:<id>' mas têm ad_id na col P.
 * Rodar no editor quando quiser, ou pendurar num gatilho diário.
 * @returns {{ok:boolean, corrigidas:number, pendentes:number}}
 */
function reconciliarAdIdsPendentes() {
  var ss  = _getSpreadsheet_();
  var aba = ss.getSheetByName(CFG_META.ABA_LEADS_META);
  if (!aba) throw new Error('Aba "' + CFG_META.ABA_LEADS_META + '" não encontrada.');
  _ensureHeaderAdIdMeta_(aba);

  var ult = aba.getLastRow();
  if (ult < 2) return { ok: true, corrigidas: 0, pendentes: 0 };

  var faixa = aba.getRange(2, 1, ult - 1, COL_META_CTWA);
  var vals  = faixa.getValues();
  var corrigidas = 0, pendentes = 0;

  for (var i = 0; i < vals.length; i++) {
    var adId = String(vals[i][COL_META_AD_ID - 1] || '').replace(/\D/g, '');
    if (!adId) continue;
    var camp = String(vals[i][5] || '').trim();   // F
    var anun = String(vals[i][6] || '').trim();   // G
    var precisa = (!camp || camp === '(a resolver)' || anun.indexOf('ad:') === 0);
    if (!precisa) continue;

    var r = _resolverAnuncioMeta_(adId);
    if (!r) { pendentes++; continue; }
    aba.getRange(i + 2, 6).setValue(r.campanha);
    aba.getRange(i + 2, 7).setValue(r.anuncio);
    corrigidas++;
  }

  Logger.log('reconciliarAdIdsPendentes: ' + corrigidas + ' corrigida(s), ' + pendentes + ' ainda pendente(s).');
  return { ok: true, corrigidas: corrigidas, pendentes: pendentes };
}

/**
 * Teste manual — resolve um ad_id conhecido e mostra o resultado no log.
 * Use pra confirmar que o META_ACCESS_TOKEN alcança a conta antes de subir.
 */
function testeResolverAdId() {
  ['120252123106230454', '120251998518590454'].forEach(function(id) {
    Logger.log(id + ' → ' + JSON.stringify(_resolverAnuncioMeta_(id)));
  });
}
