/**
 * _planosRev18Setup.js - ONE-SHOT (rodar no editor Apps Script e depois remover).
 *
 * REV18 - alinha os combos FAST+ e PRO ao MAPA DE OFERTAS de 01/09/2026.
 *
 * POR QUE ISTO EXISTE (a Rev17 nao pegou este ponto)
 *   A Rev17 auditou a tabela de 01/09 pelo XLSX e concluiu "preco nenhum
 *   mudou" - o que e verdade DO XLSX: a aba `PLANOS_PRECOS_CLUSTERS_BL` veio
 *   byte-identica a de 11/08, 0 celulas diferentes nos 4 eixos. So que o PDF
 *   (`MAPA DE OFERTAS`) da mesma data conta outra historia, e foi ele que
 *   mudou de verdade:
 *
 *     - A coluna de movel deixou de ser "MOVEL OBRIGATORIO" e virou
 *       "MOVEL COMBO": nas familias VERO FAST+ e VERO PRO o movel deixou de
 *       ser obrigatorio.
 *     - Cada um desses planos passou a ter DUAS duplas de preco:
 *       "VALOR SEM MOVEL" e "VALOR COM MOVEL", e a versao COM movel custa
 *       +R$5 (boleto e recorrente).
 *     - GLOBOPLAY PREMIUM e YOUTUBE PREMIUM subiram de FAST+ CATEGORIA 02
 *       para CATEGORIA 03: 149,99 -> 159,99 sem movel, 164,99 com movel.
 *
 *   Os 18 planos abaixo sao todos "+ MOVEL 30GB/60GB" no CRM (PRODUTO_TIPO
 *   FIBRA_COMBO), ou seja, sao a coluna COM MOVEL - mas estao gravados com o
 *   valor da coluna SEM MOVEL. Resultado: 16 planos R$5 abaixo e 2 (GLOBOPLAY
 *   PREMIUM e YOUTUBE PREMIUM) R$15 abaixo do mapa de 01/09.
 *
 *   NAO afetados, e por isso ausentes desta tabela: VERO FAST puro,
 *   VERO FAST 700MB + MOVEL 20GB (as 3 variantes), VERO PRO MAX (as 4) e
 *   VERO ESSENCIAL - nesses o PDF preenche so um lado e o valor bate
 *   exatamente com o que ja esta no JSON.
 *
 * ⚠️ RISCO ACEITO PELO RICARDO (decisao de 02/09/2026)
 *   O XLSX e o PDF DISCORDAM. Esta revisao adota o PDF como fonte. A hipotese
 *   e que a aba do XLSX nao foi regerada neste workbook (byte-identica a de um
 *   mes antes, nos 4 eixos, e implausivel para uma reemissao real). Se a
 *   hipotese estiver errada, o CRM passa a cotar R$5-R$15 ACIMA da tabela e a
 *   venda pode travar no VeroHub.
 *   >>> CONFERIR no VeroHub, em JF, o plano
 *       `VERO FAST MAIS 800MB + DISNEY+ COM ANUNCIOS + MAIS CONECTADO 30GB`:
 *       se estiver 144,99 o PDF esta certo; se estiver 139,99, REVERTER
 *       (basta rodar `_reverterRev18()`).
 *
 * ORDEM DE EXECUCAO (no editor)
 *   1) _rev18DryRun()                  -> mostra os 18 diffs, nao grava nada
 *   2) _atualizarPlanosVeroJsonRev18() -> grava no Drive e invalida o cache
 *   3) avisar o Claude Code p/ remover este arquivo no push seguinte
 *   (se precisar desfazer: `_reverterRev18()`)
 *
 * O QUE NAO MUDA
 *   Vendas ja gravadas mantem o VALOR da linha - `getValorPlano` so e
 *   consultado em cadastro/edicao. A segmentacao das cidades (Rev17) nao e
 *   tocada aqui. A linha despublicada "... 30GB PROMO" (PUBLICAR=false) fica
 *   no preco antigo de proposito: e legado dormente.
 */

/** Colunas de preco no planos_vero.json (0-based). */
var _REV18_COLS_BOLETO = [2, 3, 4, 5, 15];   // ESPECIAIS, OURO, PRATA, PADRAO, ESSENCIAL
var _REV18_COLS_REC    = [9, 10, 11, 12, 16]; // ..._REC

/**
 * Extraido do MAPA DE OFERTAS de 01/09, coluna "VALOR COM MOVEL", conferido
 * nas 5 paginas de cluster (PADRAO/PRATA/OURO/ESPECIAIS/ESSENCIAL) - o valor
 * e o mesmo nos 5, e o recorrente e sempre boleto-10.
 * `deBol`/`deRec` sao guardas: a celula so e escrita se estiver exatamente
 * nesse valor hoje.
 */
var _REV18_PRECOS = [
  { nome: "VERO FAST PLUS 800MB + DISNEY+ ADS + MÓVEL 30GB", deBol: 139.99, deRec: 129.99, paraBol: 144.99, paraRec: 134.99 },
  { nome: "VERO FAST PLUS 800MB + HBO MAX ADS + MÓVEL 30GB", deBol: 147.99, deRec: 137.99, paraBol: 152.99, paraRec: 142.99 },
  { nome: "VERO FAST PLUS 800MB + GLOBOPLAY ADS + MÓVEL 30GB", deBol: 147.99, deRec: 137.99, paraBol: 152.99, paraRec: 142.99 },
  { nome: "VERO FAST PLUS 800MB + DISNEY+ PADRÃO + MÓVEL 30GB", deBol: 149.99, deRec: 139.99, paraBol: 154.99, paraRec: 144.99 },
  { nome: "VERO FAST PLUS 800MB + HBO MAX + MÓVEL 30GB", deBol: 149.99, deRec: 139.99, paraBol: 154.99, paraRec: 144.99 },
  { nome: "VERO FAST PLUS 800MB + PRIME VIDEO + MÓVEL 30GB", deBol: 149.99, deRec: 139.99, paraBol: 154.99, paraRec: 144.99 },
  { nome: "VERO FAST PLUS 800MB + APPLE TV + MÓVEL 30GB", deBol: 149.99, deRec: 139.99, paraBol: 154.99, paraRec: 144.99 },
  { nome: "VERO FAST PLUS 800MB + TELECINE + MÓVEL 30GB", deBol: 149.99, deRec: 139.99, paraBol: 154.99, paraRec: 144.99 },
  { nome: "VERO FAST PLUS 800MB + GLOBOPLAY PREMIUM + MÓVEL 30GB", deBol: 149.99, deRec: 139.99, paraBol: 164.99, paraRec: 154.99 },
  { nome: "VERO FAST PLUS 800MB + YOUTUBE PREMIUM + MÓVEL 30GB", deBol: 149.99, deRec: 139.99, paraBol: 164.99, paraRec: 154.99 },
  { nome: "VERO FAST PLUS 800MB + DISNEY+ PREMIUM + MÓVEL 30GB", deBol: 159.99, deRec: 149.99, paraBol: 164.99, paraRec: 154.99 },
  { nome: "VERO FAST PLUS 800MB + PREMIERE + MÓVEL 30GB", deBol: 159.99, deRec: 149.99, paraBol: 164.99, paraRec: 154.99 },
  { nome: "VERO PRO GAME 850MB + MÓVEL 60GB", deBol: 159.99, deRec: 149.99, paraBol: 164.99, paraRec: 154.99 },
  { nome: "VERO PRO TECH 850MB + MÓVEL 60GB", deBol: 159.99, deRec: 149.99, paraBol: 164.99, paraRec: 154.99 },
  { nome: "VERO PRO ONE 850MB + MÓVEL 60GB", deBol: 159.99, deRec: 149.99, paraBol: 164.99, paraRec: 154.99 },
  { nome: "VERO PRO FILMS 850MB + MÓVEL 60GB", deBol: 219.99, deRec: 209.99, paraBol: 224.99, paraRec: 214.99 },
  { nome: "VERO PRO SPORTS 850MB + MÓVEL 60GB", deBol: 209.99, deRec: 199.99, paraBol: 214.99, paraRec: 204.99 },
  { nome: "VERO PRO LIVE 850MB + MÓVEL 60GB", deBol: 259.99, deRec: 249.99, paraBol: 264.99, paraRec: 254.99 }
];

var _REV18_META_TEXTO =
  'Última atualização: 02/09/2026 — Rev18: combos VERO FAST+ e VERO PRO alinhados ao ' +
  'MAPA DE OFERTAS de 01/09/2026, que separou "VALOR SEM MÓVEL" de "VALOR COM MÓVEL" ' +
  '(o móvel deixou de ser obrigatório nessas duas famílias) e cobra +R$5 na versão com ' +
  'móvel. 16 planos +R$5 e 2 (GLOBOPLAY PREMIUM e YOUTUBE PREMIUM, que subiram de FAST+ ' +
  'CAT02 para CAT03) +R$15. ⚠️ O XLSX da mesma data NÃO reflete isso — veio byte-idêntico ' +
  'ao de 11/08 nos 4 eixos; adotamos o PDF por decisão do Ricardo. Segmentação das cidades ' +
  'permanece como na Rev17 (ESSENCIAL em 47 cidades). Base: Rev17.';

function _rev18Num_(v) {
  if (v === null || v === undefined) return null;
  var s = String(v).trim().replace(',', '.');
  if (s === '') return null;
  var n = parseFloat(s);
  return isNaN(n) ? null : Math.round(n * 100) / 100;
}

/** (1) Dry-run: lista os 18 diffs e as guardas, sem gravar. */
function _rev18DryRun() {
  return _rev18Aplicar_(true, false);
}

/** (2) Aplica os precos do PDF de 01/09 no planos_vero.json do Drive. */
function _atualizarPlanosVeroJsonRev18() {
  return _rev18Aplicar_(false, false);
}

/** Desfaz a Rev18 (volta aos precos do XLSX / Rev17). */
function _reverterRev18() {
  return _rev18Aplicar_(false, true);
}

function _rev18Aplicar_(dryRun, reverter) {
  var file = DriveApp.getFileById(CONFIG.TABELA_JSON_FILE_ID);
  var dados = JSON.parse(file.getBlob().getDataAsString());

  if (dados.length !== 84 || dados[1].length !== 17) {
    throw new Error('ABORTADO: esperava 84 linhas x 17 cols, achei ' +
                    dados.length + ' x ' + dados[1].length + '.');
  }

  var porNome = {}, i;
  for (i = 2; i < dados.length; i++) porNome[dados[i][0]] = dados[i];

  var alterados = [], jaOk = [], divergentes = [], naoAchados = [];

  for (i = 0; i < _REV18_PRECOS.length; i++) {
    var p = _REV18_PRECOS[i];
    var deBol   = reverter ? p.paraBol : p.deBol;
    var deRec   = reverter ? p.paraRec : p.deRec;
    var paraBol = reverter ? p.deBol   : p.paraBol;
    var paraRec = reverter ? p.deRec   : p.paraRec;

    var r = porNome[p.nome];
    if (!r) { naoAchados.push(p.nome); continue; }

    // 1a passada: so confere. So grava se as 10 celulas estiverem no valor esperado.
    var ok = true, jaNoAlvo = true, c, atual;
    for (c = 0; c < _REV18_COLS_BOLETO.length; c++) {
      atual = _rev18Num_(r[_REV18_COLS_BOLETO[c]]);
      if (atual !== paraBol) jaNoAlvo = false;
      if (atual !== deBol) ok = false;
    }
    for (c = 0; c < _REV18_COLS_REC.length; c++) {
      atual = _rev18Num_(r[_REV18_COLS_REC[c]]);
      if (atual !== paraRec) jaNoAlvo = false;
      if (atual !== deRec) ok = false;
    }
    if (jaNoAlvo) { jaOk.push(p.nome); continue; }
    if (!ok) {
      divergentes.push(p.nome + ': esperava boleto ' + deBol + ' / rec ' + deRec +
                       ', achei boleto ' + _rev18Num_(r[2]) + ' / rec ' + _rev18Num_(r[9]));
      continue;
    }

    // 2a passada: grava preservando o tipo de cada celula
    // (boleto e Number no JSON, recorrente e String).
    if (!dryRun) {
      for (c = 0; c < _REV18_COLS_BOLETO.length; c++) {
        var ib = _REV18_COLS_BOLETO[c];
        r[ib] = (typeof r[ib] === 'string') ? String(paraBol) : paraBol;
      }
      for (c = 0; c < _REV18_COLS_REC.length; c++) {
        var ir = _REV18_COLS_REC[c];
        r[ir] = (typeof r[ir] === 'number') ? paraRec : String(paraRec);
      }
    }
    alterados.push(p.nome + ': ' + deBol + '/' + deRec + ' -> ' + paraBol + '/' + paraRec);
  }

  Logger.log(reverter ? '=== REVERTENDO a Rev18 ===' : '=== Rev18 (precos do PDF 01/09) ===');
  Logger.log(alterados.length + ' planos alterados:');
  for (i = 0; i < alterados.length; i++) Logger.log('   ' + alterados[i]);
  Logger.log(jaOk.length + ' ja no valor alvo: ' + JSON.stringify(jaOk));
  Logger.log(divergentes.length + ' DIVERGENTES (nao tocados): ' + JSON.stringify(divergentes));
  Logger.log(naoAchados.length + ' NAO encontrados: ' + JSON.stringify(naoAchados));
  Logger.log('Esperado: 18 alterados, 0 divergentes, 0 nao encontrados.');

  if (dryRun) {
    Logger.log('>>> DRY-RUN: nada foi gravado. <<<');
    return { dryRun: true, alterados: alterados, jaOk: jaOk,
             divergentes: divergentes, naoAchados: naoAchados };
  }

  if (alterados.length) {
    dados[0][0] = reverter ? _REV18_META_REVERT_ : _REV18_META_TEXTO;
  }
  var conteudo = JSON.stringify(dados, null, 2);
  file.setContent(conteudo);
  try { CacheService.getScriptCache().remove(CONFIG.CACHE_PREFIX + 'tabela_v1'); } catch (e) {}
  var msg = 'OK ' + (reverter ? 'REVERT Rev18' : 'Rev18') + ' - ' + dados.length +
            ' linhas, ' + conteudo.length + ' chars, ' + alterados.length +
            ' planos alterados. Cache invalidado.';
  Logger.log(msg);
  return msg;
}

var _REV18_META_REVERT_ =
  'Última atualização: 02/09/2026 — Rev18 REVERTIDA: os combos VERO FAST+ e VERO PRO ' +
  'voltaram aos preços do XLSX de 01/09 (iguais aos de 11/08). O MAPA DE OFERTAS em PDF ' +
  'da mesma data cobrava +R$5 na versão com móvel, mas o VeroHub confirmou o preço do ' +
  'XLSX. Segmentação das cidades permanece como na Rev17. Base: Rev17.';
