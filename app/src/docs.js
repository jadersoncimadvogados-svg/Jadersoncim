/* Geradores de documentos (HTML imprimível). Minutas: o advogado revisa; assinaturas são feitas fora (gov.br/ICP-Brasil). */
const DOCS = (() => {
const C = CAPAG, esc = s => String(s??"").replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const dt = iso => iso ? iso.split("-").reverse().join("/") : "[__/__/____]";
const blank = (v,ph="[PREENCHER]") => v ? esc(v) : `<span class="ph">${ph}</span>`;
const hojeExt = () => new Date().toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
/* Formatação conforme a skill pecas-juridicas (Escritório Jaderson Cim): A4; Segoe UI 12 pt; corpo justificado, recuo esquerdo 1,25 cm,
   1ª linha 0,75 cm, entrelinha simples, 12 pt antes/depois; títulos em faixa bege C4BC96; citações 10 pt negrito-itálico recuo 2 cm. */
const CSS = `@page{size:A4;margin:0 0 1.5cm 0;@bottom-right{content:counter(page);font:10pt "Segoe UI",Arial,sans-serif;margin-right:2.54cm;vertical-align:top}}
html,body{margin:0;padding:0}table.pg{width:100%;border:0;margin:0}table.pg>thead>tr>td,table.pg>tfoot>tr>td,table.pg>tbody>tr>td{border:0;padding:0;font-size:12pt}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:12pt/normal "Segoe UI",Arial,Helvetica,sans-serif;color:#000;margin:0}
.timbre{position:fixed;left:0;top:0;width:21cm;height:29.7cm;z-index:-1}
.c{margin-left:3.79cm;margin-right:2.54cm}
p{text-align:justify;text-indent:.75cm;margin:12pt 0}
h1{background:#C4BC96;text-align:center;font-size:12pt;font-weight:700;text-transform:uppercase;margin:0 0 12pt;padding:2pt 4pt}
h2{background:#C4BC96;text-align:justify;text-indent:.75cm;font-size:12pt;font-weight:700;text-transform:uppercase;margin:12pt 0;padding:2pt 4pt;break-after:avoid}
h3{text-align:justify;text-indent:.75cm;font-size:12pt;font-weight:700;margin:12pt 0;break-after:avoid}
table{border-collapse:collapse;width:100%;font-size:10pt;margin:12pt 0}th,td{border:1px solid #444;padding:3pt 5pt;vertical-align:top;text-indent:0}th{background:#eee3c3}
td p{text-indent:0}.r{text-align:right}.ph{background:#fff3b0;padding:0 2px}
.cit{margin:12pt 0 12pt 2cm;text-indent:0;font-size:10pt;font-weight:700;font-style:italic}
.centro{text-align:center;text-indent:0;font-weight:700;margin:12pt 0}.data{text-align:center;text-indent:0;margin:18pt 0}
.assin{text-align:center;text-indent:0;font-weight:700;margin-top:30pt;break-inside:avoid}
.sig{margin-top:34pt;display:flex;gap:30pt;flex-wrap:wrap;break-inside:avoid}.sig div{flex:1;min-width:200pt;text-align:center;border-top:1px solid #000;padding-top:3pt;font-size:10.5pt}
.aviso{border:1px solid #c00;color:#c00;padding:6pt;font:10pt Arial;margin:0 0 10pt}@media print{.aviso{display:none}.ph{background:none}}.blk{height:18pt}
.item{padding:0 0 0 8pt;margin:8pt 0;break-inside:avoid;border-left:4px solid #888}.item p{text-indent:0;margin:4pt 0;font-size:11pt}.item h3{margin:6pt 0 4pt;text-indent:0}
.p1{border-left-color:#b00020}.p2{border-left-color:#C4BC96}.tag{font:bold 8pt Arial;padding:1pt 5pt;border:1px solid #000;margin-left:6pt;text-transform:none}`;
const wrap = (titulo, corpo, aviso) => `<!doctype html><meta charset="utf-8"><title>${esc(titulo)}</title><img class="timbre" src="${TIMBRE}"><style>${CSS}</style>${aviso?`<div class="aviso">${aviso}</div>`:""}<table class="pg"><thead><tr><td><div style="height:5.3cm"></div></td></tr></thead><tfoot><tr><td><div style="height:2.8cm"></div></td></tr></tfoot><tbody><tr><td><div class="c">${corpo}</div></td></tr></tbody></table>`;
const partes = c => `<p><b>${blank(c.nome)}</b>, ${c.tipo==="pj"?"pessoa jurídica de direito privado inscrita no CNPJ sob o nº":"pessoa física inscrita no CPF sob o nº"} <b>${blank(c.doc)}</b>${c.endereco?`, com endereço em ${esc(c.endereco)}`:""}${c.tipo==="pj"?`, neste ato representada por <b>${blank(c.rep?.nome)}</b> (CPF ${blank(c.rep?.cpf)}), ${blank(c.rep?.cargo,"[cargo]")}`:""}`;
const assin = (c, quem) => {
  if(quem.length===1&&quem[0]==="adv") return `<p class="assin">Jaderson Cim<br>Advogado OAB/SC 33.863</p>`;
  const m = {rep:`${blank(c.rep?.nome,"[Representante legal]")}<br>${c.tipo==="pj"?"Representante legal":"Declarante"} — CPF ${blank(c.rep?.cpf,"[CPF]")}`,
    cont:`${blank(c.contador?.nome,"[Contador]")}<br>Contador — CRC ${blank(c.contador?.crc,"[CRC]")} — CPF ${blank(c.contador?.cpf,"[CPF]")}`,
    adv:`${blank(c.advogado?.nome,"[Advogado]")}<br>OAB ${blank(c.advogado?.oab,"[OAB/UF]")}`,
    perito:`${blank(c.perito?.nome,"[Avaliador]")}<br>${blank(c.perito?.conselho,"[CREA/CAU]")} — ART/RRT nº ${blank(c.perito?.art,"[__________]")}`};
  return `<div class="sig">${quem.map(q=>`<div>${m[q]}</div>`).join("")}</div>`; };
const local = c => `<p class="data">${esc(c.cidade||"São João Batista/SC")}, ${hojeExt()}.</p>`;

function peticao(c, a){
  const p=a.p, e=a.e, ctt=c.contest||[];
  const linhas = p.detalhe.filter(d=>d.usada&&d.contrib>0).map(d=>`<tr><td>${d.var}</td><td>${esc(d.desc)}</td><td class="r">${C.brl(d.valor)}</td><td class="r">${d.coef}</td><td class="r">${d.mult}x</td><td class="r">${C.brl(d.contrib)}</td></tr>`).join("");
  const razoes = ctt.length ? ctt.map((x,i)=>`<p><b>${i+1}.</b> Variável <b>${esc(x.var)}</b>: ${esc(x.motivo||"[descrever o erro/equívoco e a prova documental]")}</p>`).join("")
    : `<p class="ph">[Indicar as variáveis da Capag-P que se contestam e o motivo, com a prova — aba "Análise", campo "Variáveis contestadas".]</p>`;
  const prz=C.prazo(c.ciencia);
  const corpo=`<h1>Pedido de revisão da capacidade de pagamento</h1>
<p>À Procuradoria-Geral da Fazenda Nacional — Procuradoria da Fazenda Nacional competente</p>
${partes(c)}, vem, por seu advogado, com fundamento nos arts. 29 a 34-B da Portaria PGFN nº 6.757/2022, requerer a <b>revisão da capacidade de pagamento presumida (Capag-P)</b>, pelas razões a seguir.</p>
<h2>I – Da tempestividade</h2><p>O contribuinte teve ciência da capacidade de pagamento em <b>${blank(dt(c.ciencia)&&c.ciencia?dt(c.ciencia):"","[data da ciência]")}</b>. O pedido é apresentado dentro do prazo de 30 dias do art. 29 ${prz?`(limite calculado em ${dt(prz.limite)}, contagem contínua; <span class="ph">conferir a forma de contagem</span>)`:""}.</p>
<h2>II – Da classificação impugnada</h2>
<p>A PGFN apurou, para o grupo “${esc(p.nome)}”, Capag-P de <b>${C.brl(p.capag_p)}</b> frente a dívida de <b>${C.brl(a.divida)}</b> (inscrições em dívida ativa e dívida definitivamente constituída na RFB), resultando na classificação <b>${esc(a.rp.rating)}</b> (razão ${a.rp.razao.toFixed(2)}x).</p>
<table><tr><th>Var.</th><th>Descrição</th><th>Valor</th><th>Coef.</th><th>Mult.</th><th>Contribuição</th></tr>${linhas}</table>
<h2>III – Das razões da revisão</h2>${razoes}
<p>Sob a ótica da capacidade <b>efetiva</b>, o resultado operacional anual apurado é de <b>${C.brl(e.base)}</b>${e.glosa?`, acrescido de ${C.brl(e.glosa)} de despesas sem justificativa já consideradas`:""}, e o patrimônio líquido realizável (ativos não essenciais, a valor de liquidação forçada, conforme laudo anexo) é de <b>${C.brl(e.plr)}</b>. ${e.plr_essenciais>0?`Foram excluídos ${C.brl(e.plr_essenciais)} em ativos essenciais à atividade, conforme demonstrado no laudo.`:""}</p>
<p class="ph">[Revisar: a Capag-E acima é simulação de triagem do programa, não cálculo oficial da PGFN. Ajustar ao que o contador/perito efetivamente demonstrarem.]</p>
${(c.irr||[]).length?`<h2>IV – Da irrecuperabilidade (art. 25)</h2><p>Independentemente da capacidade de pagamento, concorrem as seguintes hipóteses: ${(c.irr||[]).map(k=>esc(C.IRR[k]||k)).join("; ")}.</p>`:""}
<h2>${(c.irr||[]).length?"V":"IV"} – Do pedido</h2>
<p>Requer-se: (a) o recebimento e processamento do pedido, com a juntada dos documentos do art. 30 e das declarações exigidas; (b) a revisão da Capag-P e a apuração da Capag-E com base nos documentos anexos; (c) a reclassificação do contribuinte; (d) a possibilidade de complementação de documentos e informações nos prazos do art. 31, §§ 1º e 2º. O contribuinte compromete-se a retificar as declarações fiscais que se mostrarem necessárias (art. 34, I) e a manter seus dados atualizados perante a Receita Federal (art. 33).</p>
<h2>${(c.irr||[]).length?"VI":"V"} – Documentos que instruem o pedido</h2><p>Conforme índice do dossiê anexo.</p>
<p class="centro">Nestes Termos,<br>Pede Deferimento.</p>${local(c)}${assin(c,["adv"])}`;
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
  <h2>I – Conteúdo mínimo do laudo</h2><p>Identificação e localização; metodologia e grau de fundamentação/precisão (NBR 14.653); data-base; valor de mercado e valor de liquidação forçada, com prazo de liquidação; ônus e gravames; fotos/vistoria; para cada ativo apontado como essencial: demonstração do impacto na continuidade da atividade; ART/RRT e assinatura.</p>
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

/* ---------- PARECER TÉCNICO (o que arrumar, como, por quê, fundamento) ---------- */
const FONTES = {
 P6757:"Portaria PGFN nº 6.757/2022 (texto primário lido, visão vigente)",
 P1457:"Portaria PGFN nº 1.457/2024 (texto primário lido)",
 L13988:"Lei nº 13.988/2020 (texto primário lido em parte — arts. 5º, 11 e 14)",
 MF1584:"Portaria Normativa MF nº 1.584/2023 (texto primário lido)",
 PGFNPG:"Página da PGFN sobre a capacidade de pagamento (fórmulas; atualizada em 05/12/2025)",
 MEM:"Citação de memória — CONFERIR antes de usar em peça"
};
function parecer(c,a){
  const brl=C.brl, it=[]; const add=(prio,titulo,constat,porque,fund,como,quem)=>it.push({prio,titulo,constat,porque,fund,como,quem});
  const p=a.p,e=a.e,div=a.divida,pz=C.prazo(c.ciencia),co=c.contabil||{},dfc=c.dfc,disp=C.num(c.disponibilidades),ins=c.inscricoes;
  // prazo
  if(!c.ciencia) add(1,"Data da ciência não informada","Sem a data da ciência não é possível saber se o pedido é tempestivo.","O pedido de revisão é intempestivo se passar de 30 dias da ciência da Capag; perder o prazo inutiliza todo o trabalho.","Port. PGFN 6.757/2022, art. 29 [P6757]. A Portaria não define se os 30 dias são corridos ou úteis — conferir.","Anexar a tela/comprovante da ciência no REGULARIZE e preencher a data na aba Caso. Por cautela, tratar o prazo como dias corridos.","Advogado");
  else if(pz.restam<0) add(1,"Prazo de 30 dias aparentemente vencido",`Ciência em ${dt(c.ciencia)}; limite calculado em ${dt(pz.limite)} (dias corridos). Passaram ${-pz.restam} dias.`,"Pedido fora do prazo tende a não ser conhecido.","Port. 6.757/2022, art. 29; art. 34-B (novo pedido só com fato superveniente ou mudança substancial da Capag presumida) [P6757].","Verificar se a contagem em dias úteis salva o prazo; se não, avaliar se há fato superveniente que autorize novo pedido (art. 34-B) ou outro caminho (transação individual/adesão).","Advogado");
  else if(pz.restam<=7) add(1,"Prazo curto",`Restam ${pz.restam} dia(s) (limite ${dt(pz.limite)}, contagem em dias corridos).`,"Os documentos obrigatórios levam tempo (balanço assinado, laudo com ART/RRT).","Art. 29; art. 31 §1º — faltando documento, há 10 dias para sanar, sob pena de não conhecimento [P6757].","Protocolar com o que for sólido e sanar o resto no prazo do art. 31 §1º, ou priorizar os itens bloqueantes abaixo.","Advogado");
  // caixa cobre dívida
  if(div>0&&disp>=div) add(1,"Disponibilidades cobrem a dívida inteira",`Disponibilidades informadas: ${brl(disp)}; dívida para classificação: ${brl(div)}.`,"A Capag mede se o devedor paga TUDO em 5 anos (art. 21). Com caixa maior que a dívida, a capacidade efetiva tende a cobrir a dívida: a revisão não reduz a classificação e pode piorá-la. O Programa de transação não concede desconto sobre o principal (Lei 13.988, art. 11 §2º).","Port. 6.757/2022, arts. 21 e 24 [P6757]; Lei 13.988, art. 11 §2º [L13988].","(1) Confirmar com o contador se o caixa é real (extratos bancários e conciliação). (2) Se for real: não pedir revisão para tentar desconto; avaliar pagamento/parcelamento ordinário ou transação sem pretensão de abatimento. (3) Se for erro de escrituração: corrigir a contabilidade ANTES de qualquer juntada (ver item seguinte).","Contador + advogado");
  // coerência contábil
  const salto=(k,nm)=>{const x=C.num(co[k+"_ant"]),y=C.num(co[k+"_atual"]);return co[k+"_ant"]!==undefined&&co[k+"_ant"]!==""&&y>0&&(x<=0||y/x>=3)&&Math.abs(y-x)>100000?`${nm}: ${brl(x)} → ${brl(y)}`:null;};
  const saltos=[salto("caixa","Caixa/disponibilidades"),salto("estoque","Estoque"),salto("pl","Patrimônio líquido")].filter(Boolean);
  const zer=C.num(co.ajustes_ant)!==0&&co.ajustes_ant!==undefined&&co.ajustes_ant!==""&&C.num(co.ajustes_atual)===0?`Ajustes de exercícios anteriores: ${brl(C.num(co.ajustes_ant))} → R$ 0,00`:null;
  if(saltos.length||zer) add(1,"Saltos no balancete sem explicação",[...saltos,zer].filter(Boolean).join("; ")+".","Variações dessa ordem num só período são típicas de erro de escrituração, de reclassificação ou de lançamento de ajuste. A PGFN cruza o balanço com ECF, DCTF, notas fiscais e extratos; inconsistência desacredita o pedido e pode levar a pedido de informações e à rejeição. Declarar dados inexatos pode ter consequência além da administrativa.","Port. 6.757/2022, art. 30, I (balanço e DRE assinados por contador) e art. 31 §2º (informações adicionais em 15 dias) [P6757]; Código Civil, arts. 1.179 e 1.183 (escrituração) e Código Penal, art. 299 [MEM].","Pedir ao contador: (a) razão e diário das contas de caixa, bancos, estoque e ajustes; (b) conciliação bancária com extratos; (c) inventário/contagem do estoque e relatório de movimentação; (d) memória dos lançamentos de ajuste de exercícios anteriores e da variação do PL; (e) laudo de explicação das diferenças. Corrigir por lançamento de retificação, se for o caso, e só então emitir balanço/DRE assinados.","Contador");
  // DFC
  if(dfc&&dfc.ok){
    if(dfc.projecao) add(1,"O DFC importado é projeção, não o demonstrativo exigido",`Período ${dfc.anos[0]}–${dfc.anos[dfc.anos.length-1]} (projeção).`,"O pedido deve ser instruído com o fluxo de caixa pelo método direto dos exercícios encerrados e do exercício corrente; projeção é premissa do contribuinte, não prova da capacidade atual.","Port. 6.757/2022, art. 30, I (confirmar o prazo/período exigido no texto e no formulário vigente) [P6757]; CPC 03 (R2)/NBC TG 03 — DFC [MEM].","Emitir o DFC método direto realizado: 2 últimos exercícios completos + exercício corrente até o último trimestre fechado, a partir do razão e dos extratos. A projeção pode seguir como anexo explicativo, com premissas escritas.","Contador");
    if(dfc.saldo_inicial_adotado===0&&disp>0) add(1,"DFC com saldo inicial de caixa R$ 0 contradiz o balancete",`O DFC adota saldo inicial R$ 0; o balancete informa ${brl(disp)}.`,"Dois documentos do mesmo pedido afirmam situações incompatíveis; a PGFN percebe e desconsidera ambos.","Port. 6.757/2022, art. 30, I e art. 31 §2º [P6757].","Reemitir o DFC partindo do saldo real de caixa na data-base (o do balancete já conciliado) e reconciliar saldo final × balanço.","Contador");
    if(dfc.op_total<0) add(2,"Projeção com caixa operacional negativo",`Caixa operacional acumulado ${brl(dfc.op_total)} em ${dfc.anos.length} anos${dfc.juros?`; juros/despesas bancárias ${brl(Math.abs(dfc.juros[0]))}/ano`:""}.`,"Se a tese é incapacidade de pagamento, o fluxo precisa ser coerente com o patrimônio: fluxo negativo com caixa/estoque elevados indica premissa errada ou ativos que podem ser realizados para pagar.","Port. 6.757/2022, art. 21 e §1º [P6757]. A Capag efetiva considera resultado e patrimônio; este programa a simula (não é fórmula oficial).","Documentar premissas (volume, margem, despesa financeira) e explicar o que financia a despesa financeira de R$ 300 mil/ano. Se houver dívida bancária, anexar contratos e relação de credores (art. 30, III).","Contador + empresa");
    if(dfc.recebimentos&&C.num(c.receita_anualizada)>0&&dfc.recebimentos[0]/C.num(c.receita_anualizada)<0.8) add(2,"Queda de receita projetada sem premissa",`Recebimentos de ${dfc.anos[0]}: ${brl(dfc.recebimentos[0])} contra receita anualizada atual de ${brl(C.num(c.receita_anualizada))}.`,"Queda grande sem causa documentada é lida como manipulação do cenário.","Port. 6.757/2022, art. 31 §2º (informações adicionais) [P6757].","Anexar nota explicativa (perda de contrato, fechamento de loja, sazonalidade) com prova.","Empresa + contador");
  }
  // Capag-E >= Capag-P
  if(p.capag_p>0&&e.capag_e>=p.capag_p) add(1,"Capag efetiva simulada ≥ Capag presumida",`Capag-E simulada ${brl(e.capag_e)} contra Capag-P ${brl(p.capag_p)}.`,"A revisão recalcula a capacidade com os documentos do contribuinte; se ela for maior, a classificação pode piorar.","Port. 6.757/2022, arts. 29–34 [P6757]. A Capag-E aqui é simulação do programa, não cálculo da PGFN.","Não protocolar até que os números sejam revistos e justificados.","Advogado");
  else if(div>0&&!(c.efetiva?.ativos||[]).length) add(2,"Nenhum ativo lançado para o cálculo da capacidade efetiva","A simulação considera só o resultado operacional; o patrimônio realizável (caixa, estoque, bens) está em R$ 0,00.","Sem ativos, a Capag-E parece menor do que será na análise da PGFN, e o resultado do programa é otimista.","Port. 6.757/2022, art. 30, II (relação de bens e direitos) [P6757].","Lançar na aba Análise todos os ativos com valor de liquidação forçada e marcar os essenciais à atividade (que exigem prova de essencialidade no laudo).","Contador + avaliador");
  // Capag-P sem variáveis
  if(!p.detalhe.some(d=>d.valor>0)) add(2,"Variáveis da Capag-P não informadas","Nenhuma variável V1…Vn foi preenchida.","Sem as variáveis não se identifica qual dado da base da PGFN está errado — é onde a contestação se apoia.","Fórmulas: página da PGFN [PGFNPG]; Port. 6.757/2022, art. 29 [P6757].","No REGULARIZE, abrir “Capacidade de pagamento”, copiar os valores de cada variável e marcar “contestar” nas que divergirem dos documentos (ECF, DCTF, DIRF, notas fiscais).","Advogado");
  (c.contest||[]).filter(x=>!x.motivo).forEach(x=>add(2,`Contestação de ${x.var} sem motivo`,`A variável ${x.var} está marcada para contestar, sem fundamento escrito.`,"Pedido genérico não é analisado; é preciso apontar o erro e a prova.","Port. 6.757/2022, art. 29 e art. 30 [P6757].","Descrever o erro (ex.: valor duplicado, período errado, receita de terceiro) e juntar o documento que o prova.","Advogado"));
  // garantias / ajuizadas
  if(ins&&ins.garantidas>0) add(2,"Inscrição garantida: reflexo na Capag-P",`Inscrições garantidas somam ${brl(ins.garantidas)} (depósito).`,"Garantias integrais entram como variável da Capag-P (patrimônio); se o depósito estiver contabilizado como ativo e também considerado pela PGFN, há risco de dupla contagem — ou, ao contrário, o ativo pode estar omitido do balancete.","Fórmulas: [PGFNPG]; Port. 6.757/2022, art. 30, II [P6757].","Localizar no balancete onde o depósito está registrado (conta de depósitos judiciais) e conferir com o extrato do processo; verificar se a garantia é integral.","Contador");
  if(ins&&ins.ajuizadas>0) add(3,"Inscrições ajuizadas",`${brl(ins.ajuizadas)} em execução fiscal.`,"A classificação por irrecuperabilidade e as medidas de constrição dependem do estágio das execuções.","Port. 6.757/2022, art. 25, I, II e VI [P6757].","Levantar andamento de cada execução (suspensão, arquivamento art. 40 LEF, penhoras).","Advogado");
  if(ins&&ins.mais_15_anos.length) add(3,"Inscrições com mais de 15 anos",`${ins.mais_15_anos.length} inscrição(ões).`,"Podem ser irrecuperáveis (tipo D), independentemente da Capag, se sem garantia ou suspensão.","Port. 6.757/2022, art. 25, I [P6757].","Verificar garantia/suspensão e tratar por inscrição.","Advogado");
  // art 25
  if((c.irr||[]).length){ add(2,"Hipótese de irrecuperabilidade (art. 25) marcada",(c.irr||[]).map(k=>C.IRR[k]||k).join("; ")+".","Se configurada, o crédito é tipo D e o caminho é a transação por esse fundamento, não a revisão da Capag.","Port. 6.757/2022, art. 25 e §§1º–3º; Port. 1.457/2024 [P6757][P1457].","Garantir o registro da situação no CNPJ/CPF na Receita até a data da proposta (§1º); lembrar que baixa por liquidação voluntária, sozinha, não basta (§2º); para recuperação extrajudicial, provar o art. 164 da Lei 11.101 ou sentença homologatória há menos de 2 anos (§3º).","Advogado");
    if(c.irr.includes("falencia")) add(2,"Devedor falido","—","A Capag efetiva segue a ordem da legislação falimentar e exige relatório do administrador judicial.","Port. 1.457/2024, art. 49 e parágrafo único [P1457].","Obter o relatório do administrador judicial e adequar a proposta.","Advogado");}
  // despesas
  if(e.glosa>0) add(2,"Despesas sem justificativa",`${brl(e.glosa)} marcadas como sem justificativa documental.`,"A PGFN tende a somá-las à base da capacidade, aumentando a Capag.","Port. 6.757/2022, art. 30 (e declarações de despesas e saídas de caixa a sócios exigidas no formulário) [P6757].","Reunir contratos e notas que comprovem a natureza empresarial de cada despesa; as sem prova devem ser tratadas como retirada/ou regularizadas.","Contador");
  // regime
  if(c.grupo===3&&c.possivel_exclusao_simples) add(2,"Possível exclusão do Simples Nacional","Há tributos federais fora do Simples em 2026.","O grupo da Capag-P (Simples = grupo 3; demais PJ = grupo 2) muda as variáveis e coeficientes; contestar com o grupo errado invalida a conta.","Fórmulas por grupo: [PGFNPG]; Port. 6.757/2022, art. 29 [P6757].","Consultar o termo de exclusão/situação no Portal do Simples e a data de efeitos; no REGULARIZE, conferir em qual grupo a PGFN classificou.","Contador");
  // grupo econômico
  if(c.grupo_economico) add(2,"Grupo econômico","Foi indicado grupo econômico.","A capacidade do grupo pode ser somada; se reconhecido em decisão definitiva, o Procurador deve usar a do grupo.","Port. 6.757/2022, art. 21 §2º e art. 54 §3º [P6757].","Reunir a capacidade de todas as empresas do grupo antes de revisar uma isoladamente.","Advogado");
  // contencioso
  if(C.num(c.divida_contencioso_rfb)>0) add(3,"Contencioso administrativo na RFB",`${brl(C.num(c.divida_contencioso_rfb))}.`,"Não entra na classificação; não serve de argumento na revisão.","FAQ da PGFN (não lida em texto de norma — conferir); Port. Norm. MF 1.584/2023 (transação no contencioso, pequeno valor) [MF1584].","Avaliar transação de pequeno valor se houver edital aberto.","Advogado");
  // documentos faltantes
  const falt=C.ITENS.filter(i=>i.tipos.split(",").includes(c.tipo)&&i.obrig&&!(c.docs||[]).some(d=>d.slot===i.id));
  if(falt.length) add(1,"Documentos obrigatórios ausentes",falt.map(i=>i.d).join("; ")+".","Faltando documento exigido, o pedido pode não ser conhecido.","Port. 6.757/2022, art. 30 (rol “se for o caso”) e art. 31 §1º (10 dias para sanar, sob pena de não conhecimento); declarações do formulário REGULARIZE [P6757].","Providenciar cada item com o responsável indicado na aba Assinaturas (mapa de assinaturas). O laudo é do avaliador (ART/RRT); balanço, DRE e DFC são do contador; declarações, do representante legal.","Conforme o item");
  // sempre
  add(3,"Retificação de declarações e dados cadastrais","—","Se o pedido for deferido, o contribuinte deve retificar suas declarações fiscais, quando for o caso; e manter dados atualizados na Receita.","Port. 6.757/2022, art. 34, I e art. 33 [P6757].","Antes de protocolar, listar quais declarações (ECF, DCTF, DIRF, PGDAS-D) precisarão de retificação e confirmar com o contador.","Contador");
  it.sort((x,y)=>x.prio-y.prio);
  const lab={1:"BLOQUEANTE — resolver antes de protocolar",2:"IMPORTANTE",3:"CONFERÊNCIA"};
  const blocos=it.map((x,i)=>`<div class="item p${x.prio}"><h3>III.${i+1} – ${esc(x.titulo)} <span class="tag">${lab[x.prio]}</span></h3>
   <p><b>O que foi constatado:</b> ${esc(x.constat)}</p><p><b>Por que importa:</b> ${esc(x.porque)}</p><p><b>Fundamento:</b> ${esc(x.fund)}</p><p><b>Como corrigir:</b> ${esc(x.como)}</p><p><b>Responsável:</b> ${esc(x.quem)}</p></div>`).join("");
  const nb=it.filter(x=>x.prio===1).length;
  const rec = a.veredito.cod==="NAO"?"<b>Não protocolar o pedido de revisão no estado atual.</b>":a.veredito.cod==="PEDIR"?"O pedido é, em princípio, defensável — desde que os itens bloqueantes sejam sanados e a prova documental seja sólida.":"Os dados ainda não permitem recomendação segura.";
  const css="";
  const fontes=Object.entries(FONTES).map(([k,v])=>`<tr><td>[${k}]</td><td>${esc(v)}</td></tr>`).join("");
  return wrap("Parecer técnico", css+`<h1>Parecer técnico — revisão de capacidade de pagamento (Capag)</h1>
  <p><b>Contribuinte:</b> ${blank(c.nome)} — ${blank(c.doc)} &nbsp; <b>Data:</b> ${hojeExt()}</p>
  <h2>I – Resumo</h2><p>${rec} Foram identificados <b>${it.length}</b> pontos, dos quais <b>${nb}</b> bloqueantes.</p>
  <table><tr><td>Dívida considerada (PGFN + RFB definitiva)</td><td class="r">${brl(div)}</td></tr><tr><td>Capag-P (presumida)${c.rating_pgfn?` — classificação atual ${c.rating_pgfn}`:""}</td><td class="r">${brl(p.capag_p)} (${a.rp.rating})</td></tr><tr><td>Capag-E (simulação do programa)</td><td class="r">${brl(e.capag_e)} (${a.re.rating})</td></tr>${pz?`<tr><td>Prazo (30 dias; contagem a confirmar)</td><td class="r">${dt(pz.limite)} (${pz.restam<0?"vencido":pz.restam+" dias"})</td></tr>`:""}</table>
  <h2>II – Enquadramento</h2><p>A capacidade de pagamento estima se o devedor paga todos os débitos em 5 anos (Port. PGFN 6.757/2022, art. 21) e determina a classificação A a D (art. 24). A revisão cabe em 30 dias da ciência (art. 29), com os documentos do art. 30 e as declarações do formulário; documentos faltantes podem ser sanados em 10 dias (art. 31 §1º). O objetivo útil da revisão é demonstrar capacidade <u>efetiva</u> menor que a presumida; revisar pode também elevar a capacidade e piorar a classificação.</p>
  ${ins?`<p><b>Dívida ativa lida do REGULARIZE:</b> ${ins.n} inscrições, ${brl(ins.soma)} (Simples ${brl(ins.simples)}; demais ${brl(ins.demais)}; ajuizadas ${brl(ins.ajuizadas)}; garantidas ${brl(ins.garantidas)}).</p>`:""}
  <h2>III – Pontos a corrigir</h2>${blocos}
  <h2>IV – Ordem de trabalho sugerida</h2><p>(1) Resolver os pontos bloqueantes, começando pela conciliação contábil; (2) reemitir balanço, DRE e DFC realizados, assinados; (3) obter o laudo (NBR 14.653) se houver ativos a excluir; (4) preencher e assinar as declarações; (5) refazer a análise neste painel; (6) só então protocolar no REGULARIZE, dentro do prazo.</p>
  <h2>V – Limites e verificação das fontes</h2><p>Este parecer é gerado automaticamente a partir dos dados inseridos e <b>deve ser revisado pelo advogado</b>. A Capag-E é simulação; a Portaria não fixa o limite numérico entre A e B; a contagem do prazo não é definida na norma. Citações marcadas [MEM] são de memória e precisam de conferência.</p>
  <table><tr><th>Código</th><th>Fonte e grau de verificação</th></tr>${fontes}</table>${local(c)}${assin(c,["adv"])}`,"RASCUNHO GERADO — revise antes de usar.");
}

return {GERADOS, relatorioInterno, parecer, esc};
})();
