// node tests/app_core.test.js — confere o núcleo JS do app contra o pacote Python (mesmas fórmulas).
const assert=require("assert"), C=require("../app/src/core.js");
const v={V1:100,V2:50,V3:0,V4:200,V5:0,V6:1000,V7:999,V8:300,V9:80,V10:70};
const r=C.capagP(2,v); // V7 não entra (V6!=0); V9/V10 não entram (V8!=0)
assert.strictEqual(Math.round(r.capag_p*100)/100, 5*(.1*100+.1*50+.05*200+.5*1000)+1*300);
assert.strictEqual(C.classificar(100,100).rating,"A/B"); assert.strictEqual(C.classificar(50,100).rating,"C");
assert.strictEqual(C.classificar(1e9,100,["falencia"]).rating,"D");
const txt=`Valor total da dívida*: R$ 300,00\n11 1 11 111111-11\n01/01/2000\nX\nR$ 300,00\nInformações Gerais\nNatureza da inscrição: TRIBUTARIA\nReceita da dívida: 1507 - DIV ATIVA-SIMPLES NACIONAL\nData da extinção: Não há registros\nNº único do processo judicial: Não há registros\nValores da Dívida\nPrincipal\nR$ 210,00\nMulta\nR$ 30,00\nJuros de mora\nR$ 30,00\nEncargo legal\nR$ 30,00\n`;
const g=C.lerRegularize(txt,new Date(2026,11,18)); assert(g.confere&&g.componentes_conferem&&g.simples===300&&g.mais_15_anos.length===1);
console.log("ok");
// Capag-P do grupo 3 recalculada com os valores de uma tela real da PGFN (valores impressos: R$ 2.007.943,66)
const v3={V1:3599549.20,V2:139856.57,V3:0,V4:90.93,V5:45.76,V6:2577201.05,V7:534239.06,V8:0,V9:0};
assert(Math.abs(C.capagP(3,v3).capag_p-2007943.66)<0.05);
const tela=`Capacidade de pagamento em em 60 meses: R$ 100,00\nClassificação para transação : B\nValor da dívida na PGFN: R$ 50,00\nValor da dívida na RFB: R$ 10,00\nValor total da dívida na PGFN e RFB: R$ 60,00\nCálculo da capacidade de pagamento presumida aplicado para pessoas jurídicas de direito privado em situação ativa, optantes pelo Simples Nacional\nCapag-p = 5(0.03V1)\nMétrica Descrição Fonte/Ano Valor\nV1 Receita\nR$ 1.000,00\nV2 Pagamentos\nR$ 0,00\nV3 x\nR$ 0,00\nV4 y\nR$ 0,00\nV5 z\nR$ 0,00\nV6 w\nR$ 0,00\nV7 garantias\nR$ 0,00\nV8 Veículos\nSem informação\nAplicadas no lugar da\nV7 para os\nV9 Imóveis\nSem informação\n`;
const tp=C.lerCapagPGFN(tela); assert.strictEqual(tp.grupo,3); assert.strictEqual(tp.rating,"B"); assert.strictEqual(tp.vars.V1,1000); assert.strictEqual(tp.n_vars,9); assert.strictEqual(tp.vars.V8,0);
console.log("ok2");
