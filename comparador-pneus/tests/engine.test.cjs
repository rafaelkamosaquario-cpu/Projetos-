'use strict';

const assert = require('node:assert/strict');
const motor = require('../engine.js');

const perto = (a, b, tolerancia = 1e-6) => assert.ok(Math.abs(a - b) < tolerancia, `${a} != ${b}`);

// Números brasileiros
assert.equal(motor.parseNumero('1.700'), 1700);
assert.equal(motor.parseNumero('1.700,50'), 1700.5);
assert.equal(motor.parseNumero('0,0234'), 0.0234);
assert.equal(motor.parseNumero('120.000'), 120000);
assert.equal(motor.parseNumero('R$ 2.300'), 2300);
assert.equal(motor.parseNumero(''), null);
assert.equal(motor.parseNumero('abc'), null);

// Só pneu novo
const so = motor.calcularPneu({ valorNovo: '1.700', kmNovo: '72.752', sulcoNovo: '20' }, {});
assert.ok(so.ok);
perto(so.cpk, 1700 / 72752);
perto(so.kmPorMm, 72752 / 18.4);
assert.equal(so.mesesDeVida, null);

// Novo + recapagens, uma etapa pelos meses
const com = motor.calcularPneu({
  valorNovo: '2.300', kmNovo: '140.000',
  recapagens: [{ custo: '700', km: '80.000' }, { custo: '700', meses: '7' }]
}, { kmMes: '10.000' });
assert.ok(com.ok);
assert.equal(com.vidas, 3);
assert.equal(com.kmTotal, 290000);
assert.equal(com.custoTotal, 3700);
perto(com.cpk, 3700 / 290000);
assert.equal(com.etapas[2].origemKm, 'meses');
perto(com.mesesDeVida, 29);

// Km pelos meses no pneu novo
const meses = motor.calcularPneu({ valorNovo: '1500', mesesNovo: '10' }, { kmMes: '9000' });
assert.ok(meses.ok);
assert.equal(meses.kmTotal, 90000);

// Erros
const vazio = motor.calcularPneu({}, {});
assert.equal(vazio.ok, false);
assert.equal(vazio.erros.length, 2);
const recIncompleta = motor.calcularPneu({ valorNovo: '1500', kmNovo: '90000', recapagens: [{ custo: '600' }] }, {});
assert.equal(recIncompleta.ok, false);
assert.match(recIncompleta.erros[0], /km rodado na 1ª recapagem/);
const recVazia = motor.calcularPneu({ valorNovo: '1500', kmNovo: '90000', recapagens: [{ custo: '', km: '', banda: 'X' }] }, {});
assert.ok(recVazia.ok);
assert.equal(recVazia.vidas, 1);

// Comparação
const c = motor.comparar(
  { valorNovo: '1.650', kmNovo: '90.000', recapagens: [{ custo: '650', km: '60.000' }] },
  { valorNovo: '2.300', kmNovo: '140.000', recapagens: [{ custo: '700', km: '80.000' }, { custo: '700', km: '70.000' }] },
  { kmMes: '10.000', quantidade: '8' }
);
assert.ok(c.ok);
assert.equal(c.vencedor, 'proposto');
const cpkA = 2300 / 150000;
const cpkP = 3700 / 290000;
perto(c.diferencaCpk, cpkA - cpkP);
perto(c.percentual, (cpkA - cpkP) / cpkA);
perto(c.economiaPorPneuNaVida, (cpkA - cpkP) * 290000);
perto(c.economiaMes, (cpkA - cpkP) * 10000 * 8);
perto(c.economiaAno, (cpkA - cpkP) * 10000 * 8 * 12);

const inverso = motor.comparar({ valorNovo: '1000', kmNovo: '100000' }, { valorNovo: '2000', kmNovo: '100000' }, {});
assert.equal(inverso.vencedor, 'atual');
assert.ok(inverso.economiaPorPneuNaVida < 0);
assert.equal(inverso.economiaMes, null);
perto(inverso.percentual, 0.5);

const empate = motor.comparar({ valorNovo: '1000', kmNovo: '100000' }, { valorNovo: '1000', kmNovo: '100000' }, {});
assert.equal(empate.vencedor, 'empate');

console.log('comparador-pneus: todos os testes passaram');
