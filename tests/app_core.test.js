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
