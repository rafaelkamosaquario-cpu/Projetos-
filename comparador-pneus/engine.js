/* Comparador de pneus RodoCore: cálculo de CPK (custo por km). Sem dependências. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RodoCoreComparador = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SULCO_RETIRADA_MM = 1.6;

  /* Aceita "1.700", "1700,50", "1.700,50", "0,0234" e "1700.5". Vazio vira null. */
  function parseNumero(valor) {
    if (valor === null || valor === undefined) return null;
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
    let texto = String(valor).trim().replace(/\s|R\$|km|mm/gi, '');
    if (!texto) return null;
    if (texto.includes(',')) texto = texto.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(texto)) texto = texto.replace(/\./g, '');
    const numero = Number(texto);
    return Number.isFinite(numero) ? numero : null;
  }

  function positivo(valor) {
    const numero = parseNumero(valor);
    return numero !== null && numero > 0 ? numero : null;
  }

  /* Km da etapa: o km informado vale; sem ele, meses de uso x km/mês. */
  function kmDaEtapa(km, meses, kmMes) {
    const kmInformado = positivo(km);
    if (kmInformado) return { km: kmInformado, origem: 'km' };
    const m = positivo(meses);
    const porMes = positivo(kmMes);
    if (m && porMes) return { km: m * porMes, origem: 'meses' };
    return { km: null, origem: null };
  }

  const NOMES_RECAPAGEM = ['1ª recapagem', '2ª recapagem'];

  function calcularPneu(pneu, operacao) {
    const dados = pneu || {};
    const kmMes = positivo(operacao && operacao.kmMes);
    const erros = [];
    const etapas = [];

    const valorNovo = positivo(dados.valorNovo);
    const novo = kmDaEtapa(dados.kmNovo, dados.mesesNovo, kmMes);
    if (!valorNovo) erros.push('Informe o valor do pneu novo.');
    if (!novo.km) erros.push(kmMes || positivo(dados.mesesNovo)
      ? 'Informe o km rodado na vida do pneu novo (ou os meses de uso).'
      : 'Informe o km rodado na vida do pneu novo, ou os meses de uso e o km/mês da operação.');
    etapas.push({ nome: 'Pneu novo', custo: valorNovo, km: novo.km, origemKm: novo.origem });

    (dados.recapagens || []).slice(0, 2).forEach((rec, indice) => {
      const r = rec || {};
      const custo = positivo(r.custo);
      const etapaKm = kmDaEtapa(r.km, r.meses, kmMes);
      if (!custo && !etapaKm.km) return;
      const nome = NOMES_RECAPAGEM[indice];
      if (!custo) erros.push(`Informe o custo da ${nome}.`);
      if (!etapaKm.km) erros.push(`Informe o km rodado na ${nome} (ou os meses de uso).`);
      etapas.push({ nome, custo, km: etapaKm.km, origemKm: etapaKm.origem, banda: r.banda || '' });
    });

    if (erros.length) return { ok: false, erros, etapas };

    const custoTotal = etapas.reduce((soma, e) => soma + e.custo, 0);
    const kmTotal = etapas.reduce((soma, e) => soma + e.km, 0);
    etapas.forEach((e) => { e.cpk = e.custo / e.km; });

    const sulcoNovo = positivo(dados.sulcoNovo);
    const kmPorMm = sulcoNovo && sulcoNovo > SULCO_RETIRADA_MM
      ? novo.km / (sulcoNovo - SULCO_RETIRADA_MM)
      : null;

    return {
      ok: true,
      erros: [],
      etapas,
      vidas: etapas.length,
      custoTotal,
      kmTotal,
      cpk: custoTotal / kmTotal,
      custoPorMilKm: (custoTotal / kmTotal) * 1000,
      cpkSoNovo: valorNovo / novo.km,
      kmPorMm,
      mesesDeVida: kmMes ? kmTotal / kmMes : null
    };
  }

  function comparar(atual, proposto, operacao) {
    const resultadoAtual = calcularPneu(atual, operacao);
    const resultadoProposto = calcularPneu(proposto, operacao);
    const base = { atual: resultadoAtual, proposto: resultadoProposto };
    if (!resultadoAtual.ok || !resultadoProposto.ok) return Object.assign(base, { ok: false });

    const kmMes = positivo(operacao && operacao.kmMes);
    const quantidade = Math.max(1, Math.round(positivo(operacao && operacao.quantidade) || 1));
    const diferencaCpk = resultadoAtual.cpk - resultadoProposto.cpk;
    const empate = Math.abs(diferencaCpk) < 1e-9;
    const vencedor = empate ? 'empate' : diferencaCpk > 0 ? 'proposto' : 'atual';
    const maior = Math.max(resultadoAtual.cpk, resultadoProposto.cpk);

    return Object.assign(base, {
      ok: true,
      vencedor,
      diferencaCpk,
      diferencaPorMilKm: diferencaCpk * 1000,
      percentual: empate ? 0 : Math.abs(diferencaCpk) / maior,
      /* Economia (positiva) ou custo extra (negativo) ao trocar o atual pelo proposto. */
      economiaPorPneuNaVida: diferencaCpk * resultadoProposto.kmTotal,
      economiaMes: kmMes ? diferencaCpk * kmMes * quantidade : null,
      economiaAno: kmMes ? diferencaCpk * kmMes * quantidade * 12 : null,
      quantidade,
      kmMes
    });
  }

  return { SULCO_RETIRADA_MM, parseNumero, kmDaEtapa, calcularPneu, comparar };
});
