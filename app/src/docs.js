/* Geradores de documentos (HTML imprimível). Minutas: o advogado revisa; assinaturas são feitas fora (gov.br/ICP-Brasil). */
const DOCS = (() => {
const C = CAPAG, esc = s => String(s??"").replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const dt = iso => iso ? iso.split("-").reverse().join("/") : "[__/__/____]";
const blank = (v,ph="[PREENCHER]") => v ? esc(v) : `<span class="ph">${ph}</span>`;
const hojeExt = () => new Date().toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
const CSS = `@page{size:A4;margin:22mm 20mm}body{font:12pt/1.5 "Times New Roman",serif;color:#000}h1{font-size:14pt;text-align:center;text-transform:uppercase;margin:0 0 14pt}
h2{font-size:12pt;margin:14pt 0 4pt}p{text-align:justify;margin:6pt 0}table{border-collapse:collapse;width:100%;font-size:10.5pt;margin:6pt 0}th,td{border:1px solid #000;padding:3pt 5pt;vertical-align:top}th{background:#eee}
.r{text-align:right}.ph{background:#fff3b0;padding:0 2px}.sig{margin-top:34pt;display:flex;gap:30pt;flex-wrap:wrap}.sig div{flex:1;min-width:200pt;text-align:center;border-top:1px solid #000;padding-top:3pt;font-size:10.5pt}
.aviso{border:1px solid #c00;color:#c00;padding:6pt;font:10pt Arial;margin-bottom:10pt}@media print{.aviso{display:none}.ph{background:none}}.blk{height:18pt}`;
const wrap = (titulo, corpo, aviso) => `<!doctype html><meta charset="utf-8"><title>${esc(titulo)}</title><style>${CSS}</style>${aviso?`<div class="aviso">${aviso}</div>`:""}${corpo}`;
const partes = c => `<p><b>${blank(c.nome)}</b>, ${c.tipo==="pj"?"pessoa jurídica de direito privado inscrita no CNPJ sob o nº":"pessoa física inscrita no CPF sob o nº"} <b>${blank(c.doc)}</b>${c.endereco?`, com endereço em ${esc(c.endereco)}`:""}${c.tipo==="pj"?`, neste ato representada por <b>${blank(c.rep?.nome)}</b> (CPF ${blank(c.rep?.cpf)}), ${blank(c.rep?.cargo,"[cargo]")}`:""}`;
const assin = (c, quem) => {
  const m = {rep:`${blank(c.rep?.nome,"[Representante legal]")}<br>${c.tipo==="pj"?"Representante legal":"Declarante"} — CPF ${blank(c.rep?.cpf,"[CPF]")}`,
    cont:`${blank(c.contador?.nome,"[Contador]")}<br>Contador — CRC ${blank(c.contador?.crc,"[CRC]")} — CPF ${blank(c.contador?.cpf,"[CPF]")}`,
    adv:`${blank(c.advogado?.nome,"[Advogado]")}<br>OAB ${blank(c.advogado?.oab,"[OAB/UF]")}`,
    perito:`${blank(c.perito?.nome,"[Avaliador]")}<br>${blank(c.perito?.conselho,"[CREA/CAU]")} — ART/RRT nº ${blank(c.perito?.art,"[__________]")}`};
  return `<div class="sig">${quem.map(q=>`<div>${m[q]}</div>`).join("")}</div>`; };
const local = c => `<p style="margin-top:18pt">${blank(c.cidade,"[Cidade/UF]")}, ${hojeExt()}.</p>`;

function peticao(c, a){
  const p=a.p, e=a.e, ctt=c.contest||[];
  const linhas = p.detalhe.filter(d=>d.usada&&d.contrib>0).map(d=>`<tr><td>${d.var}</td><td>${esc(d.desc)}</td><td class="r">${C.brl(d.valor)}</td><td class="r">${d.coef}</td><td class="r">${d.mult}x</td><td class="r">${C.brl(d.contrib)}</td></tr>`).join("");
  const razoes = ctt.length ? ctt.map((x,i)=>`<p><b>${i+1}.</b> Variável <b>${esc(x.var)}</b>: ${esc(x.motivo||"[descrever o erro/equívoco e a prova documental]")}</p>`).join("")
    : `<p class="ph">[Indicar as variáveis da Capag-P que se contestam e o motivo, com a prova — aba "Análise", campo "Variáveis contestadas".]</p>`;
  const prz=C.prazo(c.ciencia);
  const corpo=`<h1>Pedido de revisão da capacidade de pagamento</h1>
<p>À Procuradoria-Geral da Fazenda Nacional — Procuradoria da Fazenda Nacional competente</p>
${partes(c)}, vem, por seu advogado, com fundamento nos arts. 29 a 34-B da Portaria PGFN nº 6.757/2022, requerer a <b>revisão da capacidade de pagamento presumida (Capag-P)</b>, pelas razões a seguir.</p>
<h2>I — Da tempestividade</h2><p>O contribuinte teve ciência da capacidade de pagamento em <b>${blank(dt(c.ciencia)&&c.ciencia?dt(c.ciencia):"","[data da ciência]")}</b>. O pedido é apresentado dentro do prazo de 30 dias do art. 29 ${prz?`(limite calculado em ${dt(prz.limite)}, contagem contínua; <span class="ph">conferir a forma de contagem</span>)`:""}.</p>
<h2>II — Da classificação impugnada</h2>
<p>A PGFN apurou, para o grupo “${esc(p.nome)}”, Capag-P de <b>${C.brl(p.capag_p)}</b> frente a dívida de <b>${C.brl(a.divida)}</b> (inscrições em dívida ativa e dívida definitivamente constituída na RFB), resultando na classificação <b>${esc(a.rp.rating)}</b> (razão ${a.rp.razao.toFixed(2)}x).</p>
<table><tr><th>Var.</th><th>Descrição</th><th>Valor</th><th>Coef.</th><th>Mult.</th><th>Contribuição</th></tr>${linhas}</table>
<h2>III — Das razões da revisão</h2>${razoes}
<p>Sob a ótica da capacidade <b>efetiva</b>, o resultado operacional anual apurado é de <b>${C.brl(e.base)}</b>${e.glosa?`, acrescido de ${C.brl(e.glosa)} de despesas sem justificativa já consideradas`:""}, e o patrimônio líquido realizável (ativos não essenciais, a valor de liquidação forçada, conforme laudo anexo) é de <b>${C.brl(e.plr)}</b>. ${e.plr_essenciais>0?`Foram excluídos ${C.brl(e.plr_essenciais)} em ativos essenciais à atividade, conforme demonstrado no laudo.`:""}</p>
<p class="ph">[Revisar: a Capag-E acima é simulação de triagem do programa, não cálculo oficial da PGFN. Ajustar ao que o contador/perito efetivamente demonstrarem.]</p>
${(c.irr||[]).length?`<h2>IV — Da irrecuperabilidade (art. 25)</h2><p>Independentemente da capacidade de pagamento, concorrem as seguintes hipóteses: ${(c.irr||[]).map(k=>esc(C.IRR[k]||k)).join("; ")}.</p>`:""}
<h2>${(c.irr||[]).length?"V":"IV"} — Do pedido</h2>
<p>Requer-se: (a) o recebimento e processamento do pedido, com a juntada dos documentos do art. 30 e das declarações exigidas; (b) a revisão da Capag-P e a apuração da Capag-E com base nos documentos anexos; (c) a reclassificação do contribuinte; (d) a possibilidade de complementação de documentos e informações nos prazos do art. 31, §§ 1º e 2º. O contribuinte compromete-se a retificar as declarações fiscais que se mostrarem necessárias (art. 34, I) e a manter seus dados atualizados perante a Receita Federal (art. 33).</p>
<h2>Documentos que instruem o pedido</h2><p>Conforme índice do dossiê anexo.</p>
${local(c)}${assin(c,["adv"])}`;
  return wrap("Pedido de revisão de Capag", corpo, "MINUTA — revise integralmente as razões antes de assinar. Campos amarelos são lacunas.");
}

const tabela = (cols, n=8) => `<table><tr>${cols.map(x=>`<th>${x}</th>`).join("")}</tr>${Array.from({length:n},()=>`<tr>${cols.map(()=>`<td class="blk"></td>`).join("")}</tr>`).join("")}</table>`;
const decl = (titulo, texto, tab, quem) => c => wrap(titulo, `<h1>${titulo}</h1>${partes(c)}, <b>DECLARA</b>, sob as penas da lei, que ${texto}</p>${tab||""}<p>A declaração é prestada para instruir o pedido de revisão da capacidade de pagamento (Portaria PGFN nº 6.757/2022). O declarante responde pela veracidade das informações.</p>${local(c)}${assin(c,quem)}`,
  "MINUTA DE APOIO — o REGULARIZE pode exigir modelo/campos próprios; transcreva ou ajuste conforme o formulário vigente.");
const d_cadastral = c => { const a=c._a;
  return decl("Declaração de informações cadastrais, patrimoniais e econômico-fiscais",
  `as informações a seguir correspondem à realidade econômica e patrimonial do declarante na data de hoje.</p>
  <table><tr><th>Item</th><th>Informação</th></tr>
  <tr><td>Regime tributário</td><td>${blank(c.regime)}</td></tr><tr><td>Atividade principal (CNAE)</td><td>${blank(c.cnae)}</td></tr><tr><td>Resultado operacional anual (último exercício / acumulado)</td><td>${C.brl(a?.e.base)}</td></tr>
  <tr><td>Disponibilidades (caixa, bancos, aplicações)</td><td>${blank(c.disponibilidades?C.brl(c.disponibilidades):"")}</td></tr>
  <tr><td>Dívida em dívida ativa da União (PGFN)</td><td>${C.brl(c.divida_pgfn)}</td></tr><tr><td>Dívida definitivamente constituída na RFB</td><td>${C.brl(c.divida_rfb_definitiva)}</td></tr>
  <tr><td>Grupo econômico</td><td>${blank(c.grupo_economico||"Não há","")}</td></tr><tr><td>Número de empregados</td><td>${blank(c.empregados)}</td></tr></table>
  <p>Bens e direitos: conforme relação detalhada anexa.`, "", c.tipo==="pj"?["rep","cont"]:["rep"])(c); };
const d_socios_desp = decl("Informações sobre despesas com sócios e partes relacionadas","as despesas pagas ou assumidas pela pessoa jurídica em favor de sócios, administradores e partes relacionadas, nos 24 meses anteriores, são as listadas abaixo (se não houver, declarar expressamente “inexistentes”).</p>", tabela(["Beneficiário (nome/CPF)","Natureza da despesa","Data","Valor (R$)","Documento"]), ["rep","cont"]);
const d_socios_caixa = decl("Informações sobre saídas de caixa a sócios e partes relacionadas","as saídas de caixa (retiradas, distribuição de lucros, empréstimos, adiantamentos) em favor de sócios e partes relacionadas, nos 24 meses anteriores, são as listadas abaixo (se não houver, declarar expressamente “inexistentes”).</p>", tabela(["Beneficiário (nome/CPF)","Natureza","Data","Valor (R$)","Contrapartida contábil"]), ["rep","cont"]);
const d_creditos = decl("Declaração de direitos creditórios contra a União","possui os direitos creditórios contra a União abaixo (precatórios, créditos tributários reconhecidos, restituições, ações em curso). Se não possuir, declara que <b>não possui</b>.</p>", tabela(["Natureza","Processo/Origem","Valor estimado (R$)","Situação"],5), ["rep"]);
const d_alienacao = decl("Declaração de alienação, oneração ou ocultação de bens","nos últimos 5 anos <span class=\"ph\">[alienou / não alienou]</span>, <span class=\"ph\">[onerou / não onerou]</span> bens ou direitos, e <b>não ocultou</b> bens ou direitos do alcance da cobrança de créditos da União. Operações realizadas:</p>", tabela(["Bem/Direito","Operação (venda/doação/garantia)","Data","Valor (R$)","Adquirente/Credor"],6), ["rep"]);

function laudo_ref(c){
  const at=(c.efetiva?.ativos||[]); const linhas=at.map(x=>`<tr><td>${esc(x.nome)}</td><td>${x.essencial?"Sim":"Não"}</td><td class="r">${C.brl(x.valor)}</td></tr>`).join("")||`<tr><td colspan=3 class="ph">[nenhum ativo informado]</td></tr>`;
  return wrap("Termo de referência para o laudo de avaliação", `<h1>Termo de referência para laudo de avaliação de ativos</h1>
  <p>Contratante: <b>${blank(c.nome)}</b> (${blank(c.doc)}). Avaliador: ${blank(c.perito?.nome,"[nome]")} — ${blank(c.perito?.conselho,"[CREA/CAU]")}.</p>
  <p><b>Objeto:</b> avaliação dos ativos abaixo a <b>valor de liquidação forçada</b>, conforme ABNT NBR 14.653, para instruir pedido de revisão de capacidade de pagamento perante a PGFN (Portaria 6.757/2022, art. 30, I). O laudo deve ser elaborado e assinado pelo profissional habilitado, com ART/RRT.</p>
  <table><tr><th>Ativo (valor de livros p/ referência)</th><th>Essencial à atividade?</th><th>Valor informado (R$)</th></tr>${linhas}</table>
  <h2>Conteúdo mínimo do laudo</h2><p>Identificação e localização; metodologia e grau de fundamentação/precisão (NBR 14.653); data-base; valor de mercado e valor de liquidação forçada, com prazo de liquidação; ônus e gravames; fotos/vistoria; para cada ativo apontado como essencial: demonstração do impacto na continuidade da atividade; ART/RRT e assinatura.</p>
  <p><b>Este documento não é o laudo.</b> O laudo é peça técnica do avaliador; o programa não o substitui.</p>${local(c)}${assin(c,["rep","perito"])}`);
}
function assinaturas(c){
  const rows=C.ITENS.filter(i=>i.tipos.split(",").includes(c.tipo)&&["laudo","bp","dre","dfc","d_cadastral","d_socios_desp","d_socios_caixa","d_creditos","d_alienacao","laudo_abnt","outros"].indexOf(i.id)>=0&&i.id!=="outros")
   .map(i=>{const q={laudo:"Avaliador (ART/RRT)",laudo_abnt:"Avaliador (ART/RRT)",bp:"Contador (CRC) + representante legal",dre:"Contador (CRC) + representante legal",dfc:"Contador (CRC) + representante legal",d_cadastral:"Representante legal + contador",d_socios_desp:"Representante legal + contador",d_socios_caixa:"Representante legal + contador",d_creditos:"Representante legal",d_alienacao:"Representante legal"}[i.id];
   return `<tr><td>${esc(i.d)}</td><td>${q}</td><td></td></tr>`}).join("");
  return wrap("Mapa de assinaturas", `<h1>Mapa de assinaturas — ${esc(c.nome)}</h1><table><tr><th>Documento</th><th>Quem assina</th><th>Feito?</th></tr>${rows}<tr><td>Pedido de revisão (minuta)</td><td>Advogado (OAB)</td><td></td></tr></table><p>Assinatura eletrônica avançada (gov.br) ou ICP-Brasil. Não monte um PDF único antes de assinar: juntar PDFs já assinados invalida as assinaturas digitais; envie cada documento separadamente (o programa gera um ZIP na ordem correta).</p>`);
}
const GERADOS = {
  peticao:{titulo:"Pedido de revisão (minuta)", fn:(c,a)=>peticao(c,a), quem:"Advogado"},
  d_cadastral:{titulo:"Declaração cadastral/patrimonial/econômico-fiscal", fn:(c,a)=>{c._a=a;return d_cadastral(c);}, quem:"Rep. legal + contador"},
  d_socios_desp:{titulo:"Despesas com sócios", fn:c=>d_socios_desp(c), quem:"Rep. legal + contador"},
  d_socios_caixa:{titulo:"Saídas de caixa a sócios", fn:c=>d_socios_caixa(c), quem:"Rep. legal + contador"},
  d_creditos:{titulo:"Direitos creditórios contra a União", fn:c=>d_creditos(c), quem:"Rep. legal"},
  d_alienacao:{titulo:"Alienação/oneração/ocultação de bens", fn:c=>d_alienacao(c), quem:"Rep. legal"},
  laudo_ref:{titulo:"Termo de referência do laudo (NBR 14.653)", fn:c=>laudo_ref(c), quem:"Avaliador (laudo é dele)"},
  assinaturas:{titulo:"Mapa de assinaturas (interno)", fn:c=>assinaturas(c), quem:"—"}
};
function relatorioInterno(c,a){
  const al=a.alertas.map(x=>`<li>[${x.n.toUpperCase()}] ${esc(x.t)}</li>`).join("");
  return wrap("Relatório interno", `<h1>Análise interna — ${esc(c.nome)}</h1><p><b>Recomendação:</b> ${esc(a.veredito.txt)}</p>
  <p>Capag-P ${C.brl(a.p.capag_p)} (${a.rp.rating}) | Capag-E simulada ${C.brl(a.e.capag_e)} (${a.re.rating}) | Dívida p/ classificação ${C.brl(a.divida)}</p><ul>${al}</ul>
  <p style="font-size:9pt">Triagem automatizada. Fórmulas Capag-P: página oficial PGFN (05/12/2025). Portaria 6.757/2022 conferida (visão vigente). A fronteira A x B não consta da norma. Capag-E é simulação.</p>`);
}
return {GERADOS, relatorioInterno, esc};
})();
