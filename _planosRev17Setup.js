/**
 * _planosRev17Setup.js - ONE-SHOT (rodar no editor Apps Script e depois remover).
 * Substitui o _planosRev16Setup.js (ja executado).
 *
 * ORIGEM: tabela Vero `260901_TABELA_DE_PRECOS_PORTFOLIO_B2C.xlsx` +
 *         `260901_MAPA_OFERTAS_VERO_PORTFOLIO_B2C_2.0.pdf` (01/09/2026),
 *         guardados em `tabela-ofertas/`.
 *
 * O QUE A TABELA 01/09 MUDA -- e o que NAO muda
 *
 *   NAO MUDA NADA DE PRECO. A aba `PLANOS_PRECOS_CLUSTERS_BL` da tabela nova e
 *   **byte-identica** a da tabela de 11/08 (Rev15/Rev16): 0 celulas diferentes
 *   em toda a aba, cobrindo os 4 eixos (REDE VERO e REDE EPON, com e sem
 *   pagamento recorrente), as 5 segmentacoes e os 33 planos. Movel
 *   (`B2C_MOVEL`, `VERO CONTROLE MAIS`) e `COMPOSICAO_BL` idem: 0 diferencas.
 *   Nenhum plano novo, nenhum plano removido, mesmo conjunto de 358 cidades,
 *   nenhuma mudanca de SISTEMA (NG/Adapter).
 *   => O `planos_vero.json` NAO precisa de revisao de dados. A unica escrita
 *      nele aqui e a linha 0 (metadata), para o "ultima atualizacao" nao
 *      seguir dizendo 13/08 e alguem achar que a tabela nova ficou de fora.
 *
 *   O QUE MUDA E A SEGMENTACAO DAS CIDADES: 29 cidades entram em ESSENCIAL
 *   (a quinta segmentacao, criada em 11/08) - o cluster sai de 18 para 47.
 *   Nenhuma delas e Juiz de Fora; a operacao de JF continua PADRAO e
 *   inalterada. Entram 4 cidades de MG: CORONEL FABRICIANO, GOVERNADOR
 *   VALADARES, LAVRAS e PERDOES.
 *
 *   Efeito por cidade (todos os precos abaixo sao boleto):
 *     - 11 vindas de ESPECIAIS -> ganham so os 4 planos VERO ESSENCIAL
 *       (69,99 / 89,99 / 89,99 / 109,99). NENHUM preco existente muda:
 *       a coluna ESSENCIAL e igual a ESPECIAIS para todo plano pre-existente.
 *     -  9 vindas de OURO   -> +4 planos e -R$1 nos 6 VERO FAST de 700MB.
 *     -  4 vindas de PRATA  -> +4 planos e -R$4/-R$5 nos 7 VERO FAST.
 *     -  5 vindas de PADRAO -> +4 planos e -R$5/-R$6 nos 7 VERO FAST.
 *   As demais categorias (FAST+, PRO, PRO MAX) tem preco unico em todos os
 *   clusters, entao nao mudam em cidade nenhuma.
 *
 *   30a cidade: SAO JOAO DEL REI (OURO -> ESPECIAIS). Essa NAO e mudanca da
 *   tabela nova - as tabelas de 11/08 e de 01/09 ja diziam ESPECIAIS. E drift
 *   acumulado: o `cidades_vero.json` foi gerado da tabela de 15/05 e a Fase 2
 *   da Rev15 so corrigiu as 18 cidades ESSENCIAL, deixando essa para tras.
 *   Vai junto porque e correcao na direcao da tabela vigente.
 *
 * ORDEM DE EXECUCAO (no editor)
 *   PRE-REQUISITO OBRIGATORIO: rodar ANTES o UPDATE das 30 cidades no Supabase
 *   (SQL no fim deste comentario; `agente-ia-vero/supabase/seed/cidades_seed.sql`
 *   ja esta atualizado no git). A ordem importa: a Renata cacheia a lista de
 *   planos por SEGMENTACAO (`no5_montar_payload:227`) mas busca por CIDADE
 *   (`:238`), lendo a segmentacao do SUPABASE - nao do DharmaPro. Se o CRM
 *   virar ESSENCIAL antes do Supabase, a primeira dessas cidades a popular o
 *   cache grava a lista ESSENCIAL sob a chave da segmentacao ANTIGA, e toda
 *   cidade daquele cluster passa a receber VERO ESSENCIAL R$69,99 - plano que
 *   nao existe la.
 *
 *   1) _rev17DryRun()                 -> confere as 30 cidades, nao grava nada
 *   2) _atualizarSegmentacaoRev17()   -> grava aba CIDADES + cidades_vero.json
 *   3) _rev17MetadataDryRun()         -> confere que so a linha 0 muda
 *   4) _atualizarPlanosVeroJsonRev17()-> grava so a metadata do planos_vero.json
 *   5) avisar o Claude Code p/ remover este arquivo no push seguinte
 *
 * SQL do pre-requisito (SQL editor do Supabase, rodar ANTES do passo 2):
 *   UPDATE cidades SET segmentacao = 'ESSENCIAL' WHERE cidade IN (
 *     'AMERICANA','BOTUCATU','CACHOEIRINHA','CAPÃO DA CANOA',
 *     'CORONEL FABRICIANO','DOIS IRMÃOS','DOURADOS','ESTEIO','ESTÂNCIA VELHA',
 *     'FRANCISCO BELTRÃO','GOVERNADOR VALADARES','ITAPEMA','IVOTI','LAVRAS',
 *     'MARMELEIRO','NOVA SANTA RITA','NOVO HAMBURGO','OSÓRIO','PEDERNEIRAS',
 *     'PERDÕES','PORTO BELO','PORTÃO','PRESIDENTE VENCESLAU','RENASCENÇA',
 *     'SANTA BARBARA D OESTE','SAPUCAIA DO SUL','SÃO LEOPOLDO','TIJUCAS',
 *     'XANGRI-LA');
 *   UPDATE cidades SET segmentacao = 'ESPECIAIS' WHERE cidade = 'SÃO JOÃO DEL REI';
 *
 * PENDENCIA DE DECISAO (nao implementada aqui - ver CLAUDE.md):
 *   O PDF de 01/09 tirou o MESH do nome dos 6 planos VERO PRO e criou uma
 *   variacao "+1o MESH por mais R$5,00" (159,99 -> 164,99 etc). O XLSX nao tem
 *   essa coluna e segue nomeando o PRO com MESH a 159,99, ou seja os dois
 *   documentos discordam sobre o que ja esta incluso no preco atual. O VeroHub
 *   ja tem os dois lados como codigos distintos (5738-5743 com MESH,
 *   5795-5800 "RH" sem MESH). O preco-base nao muda em nenhuma leitura, entao
 *   nada aqui esta errado hoje - o que falta e decidir se entram 6 linhas
 *   novas "+ MESH" a +R$5.
 */

/** 30 mudancas de segmentacao. `de` e usado como guarda: se a cidade ja
 *  estiver diferente do esperado, a linha NAO e tocada e entra no log. */
var _REV17_SEGMENTACAO = [
  { cidade: 'AMERICANA',             de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'BOTUCATU',              de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'CACHOEIRINHA',          de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'CAPÃO DA CANOA',        de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'CORONEL FABRICIANO',    de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'DOIS IRMÃOS',           de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'DOURADOS',              de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'ESTEIO',                de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'ESTÂNCIA VELHA',        de: 'PRATA',     para: 'ESSENCIAL' },
  { cidade: 'FRANCISCO BELTRÃO',     de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'GOVERNADOR VALADARES',  de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'ITAPEMA',               de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'IVOTI',                 de: 'PRATA',     para: 'ESSENCIAL' },
  { cidade: 'LAVRAS',                de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'MARMELEIRO',            de: 'PADRÃO',    para: 'ESSENCIAL' },
  { cidade: 'NOVA SANTA RITA',       de: 'PADRÃO',    para: 'ESSENCIAL' },
  { cidade: 'NOVO HAMBURGO',         de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'OSÓRIO',                de: 'PADRÃO',    para: 'ESSENCIAL' },
  { cidade: 'PEDERNEIRAS',           de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'PERDÕES',               de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'PORTO BELO',            de: 'PRATA',     para: 'ESSENCIAL' },
  { cidade: 'PORTÃO',                de: 'PRATA',     para: 'ESSENCIAL' },
  { cidade: 'PRESIDENTE VENCESLAU',  de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'RENASCENÇA',            de: 'PADRÃO',    para: 'ESSENCIAL' },
  { cidade: 'SANTA BARBARA D OESTE', de: 'ESPECIAIS', para: 'ESSENCIAL' },
  { cidade: 'SAPUCAIA DO SUL',       de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'SÃO JOÃO DEL REI',      de: 'OURO',      para: 'ESPECIAIS' },
  { cidade: 'SÃO LEOPOLDO',          de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'TIJUCAS',               de: 'OURO',      para: 'ESSENCIAL' },
  { cidade: 'XANGRI-LA',             de: 'PADRÃO',    para: 'ESSENCIAL' }
];

/** Nova linha 0 do planos_vero.json. Os 17 campos espelham a linha 0 atual;
 *  so o texto do campo 0 muda. */
var _REV17_META_TEXTO =
  'Última atualização: 02/09/2026 — Rev17: nenhuma mudança de preço. ' +
  'A aba PLANOS_PREÇOS_CLUSTERS_BL da tabela Vero de 01/09/2026 é byte-idêntica ' +
  'à de 11/08 (0 células diferentes em todos os eixos/clusters/planos); Móvel e ' +
  'COMPOSIÇÃO_BL idem. O que a tabela de 01/09 mudou foi a segmentação das ' +
  'cidades: 29 entram em ESSENCIAL (18 → 47), nenhuma delas Juiz de Fora — ' +
  'aplicado no cidades_vero.json / aba CIDADES, não aqui. Base: Rev16.';

function _rev17Norm_(s) {
  return String(s == null ? '' : s)
           .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
           .toUpperCase().replace(/\s+/g, ' ').trim();
}

/** (1) Dry-run da segmentacao: mostra o que seria alterado, sem gravar. */
function _rev17DryRun() {
  return _rev17AplicarSegmentacao_(true);
}

/** (2) Grava SEGMENTACAO na aba CIDADES e no cidades_vero.json do Drive. */
function _atualizarSegmentacaoRev17() {
  return _rev17AplicarSegmentacao_(false);
}

function _rev17AplicarSegmentacao_(dryRun) {
  var alvo = {}, i;
  for (i = 0; i < _REV17_SEGMENTACAO.length; i++) {
    var m = _REV17_SEGMENTACAO[i];
    alvo[_rev17Norm_(m.cidade)] = { de: _rev17Norm_(m.de), para: m.para, cidade: m.cidade };
  }

  // -- a) aba CIDADES (fonte de getOfertasCidade / getValorPlano / dropdown) --
  // Layout: col 2 SISTEMA, col 3 SEGMENTACAO, col 6 CIDADE (0-based).
  var sh = _getSpreadsheet_().getSheetByName('CIDADES');
  var vals = sh.getDataRange().getValues();
  var alteradas = [], jaOk = [], divergentes = [], naoAchadas = [];
  var vistos = {};
  for (var r = 0; r < vals.length; r++) {
    var nome = _rev17Norm_(vals[r][6]);
    if (!nome || !alvo[nome]) continue;
    vistos[nome] = true;
    var atual = String(vals[r][3] || '').trim();
    if (_rev17Norm_(atual) === _rev17Norm_(alvo[nome].para)) { jaOk.push(vals[r][6]); continue; }
    if (_rev17Norm_(atual) !== alvo[nome].de) {
      // nao e o valor que esperavamos encontrar -> nao toca, so reporta
      divergentes.push(vals[r][6] + ': esperado ' + alvo[nome].de + ', achei ' + atual);
      continue;
    }
    alteradas.push({ linha: r + 1, cidade: vals[r][6], de: atual, para: alvo[nome].para });
    if (!dryRun) sh.getRange(r + 1, 4).setValue(alvo[nome].para); // col D = indice 3
  }
  for (var k in alvo) if (!vistos[k]) naoAchadas.push(k);

  Logger.log('=== aba CIDADES ===');
  Logger.log(alteradas.length + ' alteradas: ' + JSON.stringify(alteradas));
  Logger.log(jaOk.length + ' ja no valor novo: ' + JSON.stringify(jaOk));
  Logger.log(divergentes.length + ' DIVERGENTES (nao tocadas): ' + JSON.stringify(divergentes));
  Logger.log(naoAchadas.length + ' NAO encontradas: ' + JSON.stringify(naoAchadas));

  // -- b) cidades_vero.json no Drive (fonte de getSegmentacaoPorCidade) --
  var jsonRes = 'CIDADES_JSON_FILE_ID vazio - pulado.';
  if (CONFIG.CIDADES_JSON_FILE_ID) {
    var file = DriveApp.getFileById(CONFIG.CIDADES_JSON_FILE_ID);
    var data = JSON.parse(file.getBlob().getDataAsString());
    var lista = data.cidades || [], mudou = 0;
    var divJson = [], faltando = [], vistos2 = {};
    for (var j = 0; j < lista.length; j++) {
      var n2 = _rev17Norm_(lista[j].nome);
      if (!alvo[n2]) continue;
      vistos2[n2] = true;
      var at2 = String(lista[j].segmentacao || '').trim();
      if (_rev17Norm_(at2) === _rev17Norm_(alvo[n2].para)) continue;
      if (_rev17Norm_(at2) !== alvo[n2].de) {
        divJson.push(lista[j].nome + ': esperado ' + alvo[n2].de + ', achei ' + at2);
        continue;
      }
      if (!dryRun) lista[j].segmentacao = alvo[n2].para;
      mudou++;
    }
    for (var k2 in alvo) if (!vistos2[k2]) faltando.push(k2);
    if (!dryRun) {
      data.geradoEm = new Date().toISOString();
      data.fonteXlsx = '260901_TABELA_DE_PRECOS_PORTFOLIO_B2C.xlsx';
      file.setContent(JSON.stringify(data, null, 2));
      try { CacheService.getScriptCache().remove(CONFIG.CACHE_PREFIX + 'cidades_json_v1'); } catch (e) {}
    }
    jsonRes = mudou + ' alteradas no cidades_vero.json; ' +
              divJson.length + ' divergentes: ' + JSON.stringify(divJson) + '; ' +
              faltando.length + ' nao encontradas: ' + JSON.stringify(faltando);
  }
  Logger.log('=== cidades_vero.json ===');
  Logger.log(jsonRes);

  if (!dryRun) {
    try { CacheService.getScriptCache().remove(CONFIG.CACHE_PREFIX + 'cidades_v1'); } catch (e) {}
    Logger.log('Caches cidades_v1 / cidades_json_v1 invalidados.');
    Logger.log('Esperado: 30 alteradas na aba CIDADES e 30 no JSON, 0 divergentes, 0 nao encontradas.');
  } else {
    Logger.log('>>> DRY-RUN: nada foi gravado. <<<');
    Logger.log('Esperado: 30 alteradas, 0 divergentes, 0 nao encontradas.');
  }
  return {
    dryRun: !!dryRun, sheet: alteradas, jaOk: jaOk,
    divergentes: divergentes, naoAchadas: naoAchadas, json: jsonRes
  };
}

/** (3) Dry-run da metadata: confirma que so a linha 0 mudaria. */
function _rev17MetadataDryRun() {
  return _rev17AplicarMetadata_(true);
}

/** (4) Grava so a linha 0 (metadata) do planos_vero.json. Nenhum preco tocado. */
function _atualizarPlanosVeroJsonRev17() {
  return _rev17AplicarMetadata_(false);
}

function _rev17AplicarMetadata_(dryRun) {
  var file = DriveApp.getFileById(CONFIG.TABELA_JSON_FILE_ID);
  var atual = JSON.parse(file.getBlob().getDataAsString());
  var antes = JSON.stringify(atual);

  // Sanidade: o Drive tem de estar na forma da Rev16 (84 linhas x 17 colunas).
  // Se nao estiver, alguem mexeu no JSON depois de 13/08 e este one-shot
  // (que so reescreve a metadata) pode estar descrevendo outra coisa.
  if (atual.length !== 84 || atual[1].length !== 17) {
    throw new Error('ABORTADO: esperava 84 linhas x 17 cols (Rev16), achei ' +
                    atual.length + ' x ' + atual[1].length +
                    '. Confira o JSON no Drive antes de rodar a Rev17.');
  }

  var novo = JSON.parse(antes);           // copia profunda
  novo[0][0] = _REV17_META_TEXTO;         // unica escrita

  // Guarda: tudo fora de [0][0] tem de sair identico.
  var a2 = JSON.parse(antes), b2 = JSON.parse(JSON.stringify(novo));
  a2[0][0] = ''; b2[0][0] = '';
  if (JSON.stringify(a2) !== JSON.stringify(b2)) {
    throw new Error('ABORTADO: a Rev17 alteraria algo alem da linha 0. Nao gravei nada.');
  }

  Logger.log('planos_vero.json: ' + atual.length + ' linhas x ' + atual[1].length + ' cols');
  Logger.log('metadata ANTES : ' + String(atual[0][0]).slice(0, 120) + '...');
  Logger.log('metadata DEPOIS: ' + String(novo[0][0]).slice(0, 120) + '...');
  Logger.log('Nenhuma linha de plano tocada (verificado).');

  if (dryRun) {
    Logger.log('>>> DRY-RUN: nada foi gravado. <<<');
    return { dryRun: true, linhas: atual.length };
  }
  var conteudo = JSON.stringify(novo, null, 2);
  file.setContent(conteudo);
  try { CacheService.getScriptCache().remove(CONFIG.CACHE_PREFIX + 'tabela_v1'); } catch (e) {}
  var msg = 'OK Rev17 - ' + novo.length + ' linhas, ' + conteudo.length +
            ' chars. So a metadata mudou. Cache invalidado.';
  Logger.log(msg);
  return msg;
}
