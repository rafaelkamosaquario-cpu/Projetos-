(function () {
  'use strict';

  const motor = window.RodoCoreComparador;
  const CHAVE = 'rc_comparador_pneus_v1';
  const form = document.getElementById('comparador');
  const template = document.getElementById('tpl-pneu');
  const resultado = document.getElementById('resultado');
  const errosBox = document.getElementById('form-erros');
  let jaCalculou = false;

  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const cpkFmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const int = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const dec1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

  /* Monta os dois formulários de pneu a partir do mesmo modelo. */
  document.querySelectorAll('.cp-tire').forEach((secao) => {
    const lado = secao.dataset.pneu;
    const conteudo = template.content.cloneNode(true);
    conteudo.querySelectorAll('[data-campo]').forEach((campo) => {
      const id = `${lado}-${campo.dataset.campo}`;
      campo.id = id;
      campo.name = id;
    });
    conteudo.querySelectorAll('label[data-for]').forEach((label) => {
      label.htmlFor = `${lado}-${label.dataset.for}`;
    });
    secao.appendChild(conteudo);
  });

  function valor(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

  function lerPneu(lado) {
    const v = (campo) => valor(`${lado}-${campo}`);
    return {
      marca: v('marca').trim(),
      modelo: v('modelo').trim(),
      medida: v('medida').trim(),
      aplicacao: v('aplicacao'),
      sulcoNovo: v('sulcoNovo'),
      valorNovo: v('valorNovo'),
      kmNovo: v('kmNovo'),
      mesesNovo: v('mesesNovo'),
      recapagens: [0, 1].map((i) => ({
        custo: v(`rec${i}custo`), km: v(`rec${i}km`), meses: v(`rec${i}meses`), banda: v(`rec${i}banda`).trim()
      }))
    };
  }

  function lerOperacao() {
    return { kmMes: valor('kmMes'), quantidade: valor('quantidade') };
  }

  function nomePneu(pneu, padrao) {
    const nome = [pneu.marca, pneu.modelo].filter(Boolean).join(' ');
    return nome || padrao;
  }

  function salvar() {
    try {
      const dados = {};
      form.querySelectorAll('input, select').forEach((el) => { if (el.id) dados[el.id] = el.value; });
      localStorage.setItem(CHAVE, JSON.stringify(dados));
    } catch (e) { /* navegador sem armazenamento: segue sem salvar */ }
  }

  function restaurar() {
    try {
      const dados = JSON.parse(localStorage.getItem(CHAVE) || 'null');
      if (!dados) return false;
      Object.keys(dados).forEach((id) => {
        const el = document.getElementById(id);
        if (el && typeof dados[id] === 'string') el.value = dados[id];
      });
      return true;
    } catch (e) { return false; }
  }

  function mostrarErros(comparacao) {
    const blocos = [];
    if (!comparacao.atual.ok) blocos.push(['Pneu atual', comparacao.atual.erros]);
    if (!comparacao.proposto.ok) blocos.push(['Pneu proposto', comparacao.proposto.erros]);
    if (!blocos.length) { errosBox.hidden = true; errosBox.innerHTML = ''; return; }
    errosBox.innerHTML = blocos.map(([titulo, erros]) =>
      `<p><strong>${titulo}:</strong> ${erros.map(escapar).join(' ')}</p>`).join('');
    errosBox.hidden = false;
  }

  function escapar(texto) {
    return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function linhaEtapas(r) {
    return r.etapas.map((e) => `
      <tr>
        <th scope="row">${escapar(e.nome)}${e.banda ? `<small>${escapar(e.banda)}</small>` : ''}</th>
        <td>${moeda.format(e.custo)}</td>
        <td>${int.format(e.km)} km${e.origemKm === 'meses' ? '<small>pelos meses</small>' : ''}</td>
        <td>R$ ${cpkFmt.format(e.cpk)}</td>
      </tr>`).join('');
  }

  function cartao(r, pneu, rotulo, classe, vencedor) {
    const detalhe = [pneu.medida, pneu.aplicacao].filter(Boolean).map(escapar).join(' · ');
    return `
      <article class="cp-panel cp-card ${classe}${vencedor ? ' cp-vencedor' : ''}">
        <div class="cp-card-top">
          <p class="panel-kicker">${rotulo}</p>
          ${vencedor ? '<span class="cp-selo">Menor CPK</span>' : ''}
        </div>
        <h3>${escapar(nomePneu(pneu, rotulo))}</h3>
        ${detalhe ? `<p class="cp-card-sub">${detalhe}</p>` : ''}
        <p class="cp-cpk"><span>CPK</span>R$ ${cpkFmt.format(r.cpk)}<small>por km</small></p>
        <dl class="cp-metricas">
          <div><dt>Custo total</dt><dd>${moeda.format(r.custoTotal)}</dd></div>
          <div><dt>Km total</dt><dd>${int.format(r.kmTotal)} km</dd></div>
          <div><dt>Vidas</dt><dd>${r.vidas === 1 ? 'Só novo' : `Novo + ${r.vidas - 1} recap.`}</dd></div>
          <div><dt>Vida em meses</dt><dd>${r.mesesDeVida ? `${dec1.format(r.mesesDeVida)} meses` : '—'}</dd></div>
          <div><dt>Rendimento</dt><dd>${r.kmPorMm ? `${int.format(r.kmPorMm)} km/mm` : '—'}</dd></div>
          <div><dt>CPK só do novo</dt><dd>R$ ${cpkFmt.format(r.cpkSoNovo)}</dd></div>
        </dl>
        <table class="cp-etapas">
          <thead><tr><th scope="col">Etapa</th><th scope="col">Custo</th><th scope="col">Km</th><th scope="col">CPK</th></tr></thead>
          <tbody>${linhaEtapas(r)}</tbody>
        </table>
      </article>`;
  }

  function veredito(c, nomeAtual, nomeProposto) {
    if (c.vencedor === 'empate') {
      return '<p class="eyebrow">Resultado</p><h2>Os dois pneus têm o mesmo custo por km.</h2><p>Com esses números, a troca não muda o custo. Vale olhar disponibilidade, garantia e recapabilidade da carcaça.</p>';
    }
    const ganhou = c.vencedor === 'proposto' ? nomeProposto : nomeAtual;
    const frase = c.vencedor === 'proposto'
      ? 'Com esses números, a troca para o pneu proposto reduz o custo por km.'
      : 'Com esses números, manter o pneu atual sai mais barato que a troca.';
    return `<p class="eyebrow">Resultado</p>
      <h2>${escapar(ganhou)} sai <strong>${pct.format(c.percentual)}</strong> mais barato por km.</h2>
      <p>${frase} A diferença é de R$ ${cpkFmt.format(Math.abs(c.diferencaCpk))} por km, ou ${moeda.format(Math.abs(c.diferencaPorMilKm))} a cada 1.000 km.</p>`;
  }

  function barras(c, nomeAtual, nomeProposto) {
    const itens = [
      ['Atual', nomeAtual, c.atual.custoPorMilKm, 'atual'],
      ['Proposto', nomeProposto, c.proposto.custoPorMilKm, 'proposto']
    ];
    const maior = Math.max(...itens.map((i) => i[2]));
    return itens.map(([rotulo, nome, v, classe]) => `
      <div class="cp-barra ${classe}">
        <div class="cp-barra-rotulo"><span>${rotulo} · ${escapar(nome)}</span><strong>${moeda.format(v)}</strong></div>
        <div class="cp-barra-trilho"><span style="width:${Math.max(4, (v / maior) * 100).toFixed(1)}%"></span></div>
      </div>`).join('');
  }

  function economia(c) {
    const positivo = c.economiaPorPneuNaVida >= 0;
    const titulo = c.vencedor === 'empate' ? 'Sem diferença de custo'
      : positivo ? 'Economia com o pneu proposto' : 'Custo a mais com o pneu proposto';
    const fmt = (v) => moeda.format(Math.abs(v));
    const itens = [`<div><dt>Por pneu, na vida do proposto</dt><dd>${fmt(c.economiaPorPneuNaVida)}</dd></div>`];
    if (c.economiaMes !== null) {
      const qtd = c.quantidade > 1 ? ` (${int.format(c.quantidade)} pneus)` : '';
      itens.push(`<div><dt>Por mês${qtd}</dt><dd>${fmt(c.economiaMes)}</dd></div>`);
      itens.push(`<div><dt>Por ano${qtd}</dt><dd>${fmt(c.economiaAno)}</dd></div>`);
    }
    const aviso = c.economiaMes === null
      ? '<p class="cp-hint">Informe o km/mês da operação para ver a projeção por mês e por ano.</p>' : '';
    return `<p class="panel-kicker">Projeção</p><h3 class="${positivo ? 'cp-ok' : 'cp-alerta'}">${titulo}</h3>
      <dl class="cp-metricas cp-economia">${itens.join('')}</dl>${aviso}`;
  }

  function calcular(rolar) {
    const atual = lerPneu('atual');
    const proposto = lerPneu('proposto');
    const c = motor.comparar(atual, proposto, lerOperacao());
    mostrarErros(c);
    if (!c.ok) {
      resultado.hidden = true;
      if (rolar) errosBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const nomeAtual = nomePneu(atual, 'Pneu atual');
    const nomeProposto = nomePneu(proposto, 'Pneu proposto');
    document.getElementById('veredito').innerHTML = veredito(c, nomeAtual, nomeProposto);
    document.getElementById('cartoes').innerHTML =
      cartao(c.atual, atual, 'Pneu atual', 'atual', c.vencedor === 'atual') +
      cartao(c.proposto, proposto, 'Pneu proposto', 'proposto', c.vencedor === 'proposto');
    document.getElementById('barras').innerHTML = barras(c, nomeAtual, nomeProposto);
    document.getElementById('economia-panel').innerHTML = economia(c);
    resultado.hidden = false;
    jaCalculou = true;
    if (rolar) resultado.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const EXEMPLO = {
    kmMes: '10.000', quantidade: '8',
    'atual-marca': 'Marca A', 'atual-modelo': 'Modelo econômico', 'atual-medida': '295/80 R22.5', 'atual-aplicacao': 'Tração',
    'atual-sulcoNovo': '18', 'atual-valorNovo': '1.650', 'atual-kmNovo': '90.000',
    'atual-rec0custo': '650', 'atual-rec0km': '60.000', 'atual-rec0banda': 'Banda de tração',
    'proposto-marca': 'Marca B', 'proposto-modelo': 'Modelo premium', 'proposto-medida': '295/80 R22.5', 'proposto-aplicacao': 'Tração',
    'proposto-sulcoNovo': '22', 'proposto-valorNovo': '2.300', 'proposto-kmNovo': '140.000',
    'proposto-rec0custo': '700', 'proposto-rec0km': '80.000', 'proposto-rec0banda': 'Banda de tração',
    'proposto-rec1custo': '700', 'proposto-rec1km': '70.000', 'proposto-rec1banda': 'Banda de tração'
  };

  form.addEventListener('submit', (evento) => { evento.preventDefault(); calcular(true); });
  form.addEventListener('input', () => { salvar(); if (jaCalculou) calcular(false); });
  form.addEventListener('change', () => { salvar(); if (jaCalculou) calcular(false); });

  document.getElementById('exemplo').addEventListener('click', () => {
    form.reset();
    Object.keys(EXEMPLO).forEach((id) => { const el = document.getElementById(id); if (el) el.value = EXEMPLO[id]; });
    salvar();
    calcular(true);
  });

  document.getElementById('limpar').addEventListener('click', () => {
    form.reset();
    try { localStorage.removeItem(CHAVE); } catch (e) { /* sem armazenamento */ }
    resultado.hidden = true;
    errosBox.hidden = true;
    jaCalculou = false;
  });

  document.getElementById('imprimir').addEventListener('click', () => window.print());

  if (restaurar() && motor.comparar(lerPneu('atual'), lerPneu('proposto'), lerOperacao()).ok) calcular(false);
})();
