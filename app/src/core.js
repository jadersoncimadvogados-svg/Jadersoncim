/* Núcleo: fórmulas Capag-P, classificação, Capag-E simulada, leitor do REGULARIZE, checklist. Port do pacote Python `capag`. */
const CAPAG = (() => {
const brl = x => "R$ " + Number(x||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const num = s => { if (typeof s==="number") return s; s=String(s||"").trim().replace(/R\$\s*/,""); if(!s) return 0; return s.includes(",") ? parseFloat(s.replace(/\./g,"").replace(",",".")) : parseFloat(s); };

// Fórmulas da página da PGFN (atualizada 05/12/2025). so0 = só entra se a variável indicada for zero.
const V=(n,d,c,an,so0)=>({n,d,c,an,so0});
const GRUPOS = {
 1:{nome:"Pessoa física",vars:[V("V1","Rendimento isento (DIRPF)",.3,1),V("V2","Rend. tributável declarado por terceiros (DIRF)",.1,1),V("V3","Rendimentos de capital/aplicações (DIRF)",1,1),V("V4","Bens e direitos (DIRPF)",.8,0),V("V5","Garantias integrais na PGFN",.9,0),V("V6","Veículos",.8,0,"V4"),V("V7","Aquisições imobiliárias 5 anos (DOI)",.8,0,"V4")],avisos:[]},
 2:{nome:"PJ ativa, não optante do Simples",vars:[V("V1","Pagamentos DARF/DAS/DAE (2 anos)",.10,1),V("V2","Rendimentos da atividade (DIRF)",.10,1),V("V3","Imposto retido por terceiros (DIRF)",.10,1),V("V4","NF de saída emitidas (ano-1)",.05,1),V("V5","NF de saída em que é destinatário",.05,1),V("V6","Receita bruta total (ECF)",.50,1),V("V7","Débitos declarados em DCTF",.40,1,"V6"),V("V8","Garantias integrais na PGFN",1,0),V("V9","Veículos",.8,0,"V8"),V("V10","Aquisições imobiliárias 5 anos (DOI)",.8,0,"V8")],avisos:[]},
 3:{nome:"PJ ativa, optante do Simples Nacional",vars:[V("V1","Receita bruta PGDAS",.03,1),V("V2","Pagamentos DARF/DAS/DAE (2 anos)",.09,1),V("V3","Rendimentos da atividade (DIRF)",.01,1),V("V4","Imposto retido por terceiros (DIRF)",.25,1),V("V5","Rend. de aplicação financeira (DIRF)",.50,1),V("V6","NF de saída em que é destinatário",.08,1),V("V7","Garantias integrais na PGFN",.70,0),V("V8","Veículos",.80,0,"V7"),V("V9","Aquisições imobiliárias 5 anos (DOI)",.80,0,"V7")],avisos:["A página da PGFN descreve V4 e V5 do grupo 3 de forma duplicada; confirme no REGULARIZE a que cada uma se refere."]},
 4:{nome:"MEI",vars:[V("V1","Receita bruta PGMEI",.03,1),V("V2","Pagamentos DARF/DAS/DAE (2 anos)",.09,1),V("V3","Contribuições patronais DCTFWeb",.02,1),V("V4","Imposto retido por terceiros (DIRF)",.50,1),V("V5","Rend. de aplicação financeira (DIRF)",.02,1),V("V6","NF de saída em que é adquirente",.43,1),V("V7","Garantias integrais na PGFN",.70,0),V("V8","Veículos",.70,0,"V7"),V("V9","Aquisições imobiliárias 5 anos (DOI)",.50,0,"V7"),V("V10","Capacidade de pagamento do MEI (PF)",.50,0)],avisos:[]},
 5:{nome:"PJ inativa (nula, baixada, suspensa, inapta)",vars:[V("V1","Receita bruta PGMEI",.03,1),V("V2","Receita bruta PGDAS",.03,1),V("V3","Pagamentos DARF/DAS/DAE (2 anos)",.25,1),V("V4","Contribuições patronais DCTFWeb",1.5,1),V("V5","Imposto retido por terceiros (DIRF)",2,1),V("V6","Rend. de aplicação financeira (DIRF)",2,1),V("V7","NF de saída em que é destinatário",.5,1),V("V8","Saldo de parcelamentos PGFN/RFB",.5,0),V("V9","Garantias integrais na PGFN",1,0),V("V10","Veículos",.7,0,"V9"),V("V11","Aquisições imobiliárias 5 anos (DOI)",.5,0,"V9")],avisos:["Descrição de V10/V11 do grupo 5 truncada na página da PGFN; regra 'no lugar da garantia' foi presumida."]}
};
function capagP(grupo, vals){
  const g=GRUPOS[grupo]; let anual=0, est=0; const det=[];
  for(const v of g.vars){ const val=num(vals[v.n]); let usada=true;
    if(v.so0 && num(vals[v.so0])!==0) usada=false;
    if(usada){ if(v.an) anual+=v.c*val; else est+=v.c*val; }
    det.push({var:v.n,desc:v.d,valor:val,coef:v.c,mult:v.an?5:1,usada,contrib:usada?v.c*val*(v.an?5:1):0}); }
  return {grupo,nome:g.nome,capag_p:5*anual+est,detalhe:det,avisos:g.avisos};
}

const IRR = {
 inscrito_mais_15_anos_sem_garantia:"inscrito há mais de 15 anos, sem garantia/suspensão (art. 25, I)",
 suspenso_judicial_mais_10_anos:"exigibilidade suspensa por decisão judicial há mais de 10 anos (art. 25, II)",
 falencia:"devedor falido (art. 25, III)",
 recuperacao_judicial_extrajudicial:"devedor em recuperação judicial ou extrajudicial (art. 25, III; extrajudicial exige prova — §3º)",
 liquidacao_judicial:"devedor em liquidação judicial (art. 25, III)",
 liquidacao_extrajudicial:"devedor em intervenção ou liquidação extrajudicial (art. 25, III)",
 cnpj_baixado_ou_inapto:"PJ com situação cadastral do art. 25, IV (baixada/inapta nos casos listados)",
 pf_obito:"pessoa física com indicativo de óbito (art. 25, V)",
 execucao_arquivada_art40_mais_3_anos:"execução fiscal arquivada (art. 40 LEF) há mais de 3 anos (art. 25, VI)"};
const EXIGE_RFB = ["falencia","recuperacao_judicial_extrajudicial","liquidacao_judicial","liquidacao_extrajudicial","cnpj_baixado_ou_inapto","pf_obito"];
function classificar(capag, divida, irr=[]){
  if(divida<=0) return {rating:"n/d",razao:0,obs:"Informe a dívida (PGFN + RFB definitiva)."};
  const r=capag/divida;
  if(irr.length) return {rating:"D",razao:r,obs:"Irrecuperável pelo art. 25: "+irr.map(k=>IRR[k]||k).join("; ")};
  if(r>=1) return {rating:"A/B",razao:r,obs:"Capag cobre a dívida em 5 anos (art. 21): sem desconto. A divisão A x B não consta da Portaria."};
  return {rating:"C",razao:r,obs:"Capag < dívida: capacidade insuficiente (art. 21 §1º)."};
}
// Capag-E: SIMULAÇÃO (não é fórmula oficial da PGFN)
function capagE(e){
  const pf=e.tipo==="pf";
  const base=num(pf?e.renda_liquida_anual:e.resultado_operacional_anual);
  const glosa=pf?0:(e.despesas||[]).filter(d=>!d.justificada).reduce((s,d)=>s+num(d.valor),0);
  const ro=base+glosa; const lista=e.ativos||[];
  const ess=a=>a.essencial; 
  const plr=lista.filter(a=>!ess(a)).reduce((s,a)=>s+num(a.valor),0);
  const plrEss=lista.filter(ess).reduce((s,a)=>s+num(a.valor),0);
  return {base,glosa,ro_ajustado:ro,plr,plr_essenciais:plrEss,capag_e:Math.max(0,5*ro)+plr};
}
function dividaClass(c){ return num(c.divida_pgfn)+num(c.divida_rfb_definitiva); }

function analisar(c){
  const p=capagP(c.grupo,c.vars||{}); const divida=dividaClass(c);
  const pinf=num(c.capag_p_informada); if(pinf>0&&p.capag_p===0){p.capag_p=pinf;p.avisos=[...p.avisos,"Capag-P usada = valor informado da tela da PGFN (variáveis não preenchidas)."];}
  const irr=c.irr||[]; const e=capagE(c.efetiva||{tipo:c.tipo});
  const rp=classificar(p.capag_p,divida,irr), re=classificar(e.capag_e,divida,irr);
  const al=[]; // {nivel: "risco"|"atencao"|"info", t}
  if(divida>0 && re.rating==="A/B" && rp.rating==="A/B") al.push({n:"risco",t:"A Capag-P já é A/B (cobre a dívida). Revisão não traz desconto algum — não há o que pedir."});
  else if(e.capag_e>=p.capag_p && p.capag_p>0) al.push({n:"risco",t:"A Capag-E simulada é MAIOR ou igual à Capag-P: pedir revisão pode PIORAR a classificação. Não protocole sem rever os números."});
  else if(divida>0 && re.rating==="A/B" && rp.rating==="C") al.push({n:"risco",t:"A Capag-E simulada cobre a dívida (A/B) — a revisão, com os números atuais, tira a empresa da faixa de desconto. Só peça se a contabilidade for confiável e o objetivo for outro."});
  if(e.glosa>0) al.push({n:"atencao",t:`Há ${brl(e.glosa)} em despesas sem justificativa documental; a PGFN tende a somar à base.`});
  const disp=num(c.disponibilidades);
  if(divida>0 && disp>=divida) al.push({n:"risco",t:`Disponibilidades informadas (${brl(disp)}) cobrem a dívida (${brl(divida)}). Com esse caixa, a narrativa de incapacidade de pagamento não se sustenta.`});
  const co=c.contabil||{};
  const salto=(a,b)=>{a=num(a);b=num(b);return b>0&&(a<=0?b>0:b/a>=3)&&Math.abs(b-a)>100000;};
  for(const [k,nm] of [["caixa","Caixa/disponibilidades"],["estoque","Estoque"],["pl","Patrimônio líquido"]]){
    if(co[k+"_ant"]!==undefined && co[k+"_ant"]!=="" && salto(co[k+"_ant"],co[k+"_atual"])) al.push({n:"atencao",t:`${nm} saltou de ${brl(num(co[k+"_ant"]))} para ${brl(num(co[k+"_atual"]))} no período. A PGFN cruza com ECF/DCTF/NF-e: explique ou corrija ANTES de juntar o balanço (pode ser erro de escrituração).`});
  }
  if(num(co.ajustes_ant)!==0 && co.ajustes_ant!==undefined && co.ajustes_ant!=="" && num(co.ajustes_atual)===0) al.push({n:"atencao",t:`Ajustes de exercícios anteriores zerados no período (de ${brl(num(co.ajustes_ant))}). Verifique lançamentos de reversão — pode inflar o PL.`});
  if(divida>0&&p.capag_p>0){ const marg=p.capag_p/divida-1;
    if(rp.rating==="A/B"&&marg<0.25) al.push({n:"info",t:`Margem estreita: a Capag-P está só ${(marg*100).toFixed(1)}% acima da dívida (folga de ${brl(p.capag_p-divida)}). Reduzir a capacidade em mais que isso muda a classificação para C.`});
    if(rp.rating==="A/B"){ const quebra=p.detalhe.filter(d=>d.usada&&d.contrib>0&&p.capag_p-d.contrib<divida).sort((x,y)=>y.contrib-x.contrib);
      quebra.forEach(d=>al.push({n:"atencao",t:`Sensibilidade: sem a variável ${d.var} (${d.desc}, contribuição ${brl(d.contrib)}) a Capag-P seria ${brl(p.capag_p-d.contrib)}, abaixo da dívida — ou seja, só ela sustenta a classificação ${rp.rating}. Confira a origem e a exatidão desse dado.`})); }
    const g=p.detalhe.find(d=>d.usada&&d.valor>0&&/Garantias integrais/i.test(d.desc)); if(g) al.push({n:"info",t:`V${g.var.slice(1)} (garantias integrais, ${brl(g.valor)}) vem de garantia anotada na PGFN. Verifique se o depósito/garantia ainda existe (não foi levantado nem convertido em renda) e se não está também lançado como ativo na sua Capag-E (dupla contagem).`}); }
  const dfc=c.dfc;
  if(dfc&&dfc.ok){
    if(dfc.projecao) al.push({n:"atencao",t:`O fluxo de caixa importado é PROJEÇÃO (${dfc.anos[0]}–${dfc.anos[dfc.anos.length-1]}). O pedido exige o DFC método direto dos exercícios encerrados e do corrente (art. 30, I — conferir); projeção sozinha não o substitui e é tese do contribuinte, não prova.`});
    if(dfc.saldo_inicial_adotado===0 && disp>0) al.push({n:"risco",t:`O DFC adota saldo inicial de caixa R$ 0, mas o balancete informa ${brl(disp)} em disponibilidades. A PGFN cruza DFC × balanço: essa contradição derruba a credibilidade do pedido inteiro. Corrija antes de protocolar.`});
    if(dfc.op_total<0) al.push({n:"info",t:`DFC projetado: caixa operacional acumulado de ${brl(dfc.op_total)} em ${dfc.anos.length} anos${dfc.juros?` (juros/despesas bancárias de ${brl(Math.abs(dfc.juros[0]))} ao ano)`:""}. Se a projeção for séria, o resultado operacional da Capag-E tende a zero — e a capacidade passa a depender só do PLR (ativos): caixa, estoque e demais bens.`});
    if(dfc.recebimentos&&num(c.receita_anualizada)>0){const q=dfc.recebimentos[0]/num(c.receita_anualizada);if(q<0.8)al.push({n:"atencao",t:`Recebimentos projetados para ${dfc.anos[0]} (${brl(dfc.recebimentos[0])}) são ${((1-q)*100).toFixed(0)}% menores que a receita anualizada atual (${brl(num(c.receita_anualizada))}). A PGFN vai pedir a premissa dessa queda.`});}
  }
  if(c.rating_pgfn&&/^[AB]$/.test(c.rating_pgfn)){ if(divida>0) al.push({n:"info",t:`Classificação atual ${c.rating_pgfn}: para sair dela é preciso PROVAR Capag-E menor que a dívida (${brl(divida)}). Hoje a Capag-E simulada é ${brl(e.capag_e)}${e.capag_e>=divida?" — NÃO prova isso":" — prova SÓ porque nenhum ativo/PLR foi informado; informe caixa, estoque e bens"}. Lembre que o PLR inclui caixa, estoque e bens, não só o fluxo.`}); }
  if(c.grupo===2 && !num((c.vars||{}).V6)) al.push({n:"atencao",t:"PJ sem receita bruta (V6/ECF): a PGFN usa débitos de DCTF (V7). Verifique a entrega da ECF."});
  if(num(c.divida_contencioso_rfb)>0) al.push({n:"info",t:`Contencioso administrativo na RFB (${brl(num(c.divida_contencioso_rfb))}) não entra na classificação (FAQ PGFN); não serve de argumento de revisão. Alternativa: transação de pequeno valor no contencioso (Port. Norm. MF 1.584/2023), só com edital aberto.`});
  if(irr.length){ al.push({n:"info",t:"Há situação do art. 25 (tipo D) independente da Capag; avalie a transação por esse caminho."});
    if(irr.some(k=>EXIGE_RFB.includes(k))) al.push({n:"atencao",t:"Art. 25 §1º: a situação precisa constar no CNPJ/CPF (Receita) até a data da proposta. §2º: baixa por liquidação voluntária, sozinha, não presume irrecuperabilidade."});
    if(irr.includes("falencia")) al.push({n:"atencao",t:"FALIDO: a Capag efetiva segue a legislação falimentar (art. 49, Port. 1.457/2024) com relatório do administrador judicial; a simulação deste programa não se aplica."});
  }
  if(c.grupo_economico) al.push({n:"info",t:"Grupo econômico: a Capag do grupo pode ser a soma das individuais (art. 21 §2º); reconhecido o grupo em decisão definitiva, o Procurador DEVE usá-la (art. 54 §3º)."});
  if(c.grupo===3 && c.possivel_exclusao_simples) al.push({n:"atencao",t:"Possível exclusão do Simples em 2026: muda o grupo da Capag-P (3 → 2) e as fórmulas. Confira o grupo no REGULARIZE antes de contestar variáveis."});
  al.push({n:"info",t:"Se procedente, o contribuinte deve retificar suas declarações fiscais, quando for o caso (art. 34, I)."});
  p.avisos.forEach(t=>al.push({n:"info",t}));
  let veredito;
  if(al.some(a=>a.n==="risco")) veredito={cod:"NAO",txt:"NÃO PEDIR (ou rever os números antes)"};
  else if(re.rating==="D"||rp.rating==="D") veredito={cod:"D",txt:"Revisão de Capag pouco útil — caminho é o art. 25 (irrecuperável)"};
  else if(divida>0 && e.capag_e<p.capag_p && ((c.efetiva&&(num(c.efetiva.resultado_operacional_anual)||num(c.efetiva.renda_liquida_anual)||(c.efetiva.ativos||[]).length)))) veredito={cod:"PEDIR",txt:"PEDIR REVISÃO (Capag-E simulada menor que a Capag-P)"};
  else veredito={cod:"?",txt:"Dados insuficientes: informe o resultado operacional e os ativos (seção 3) para simular a Capag efetiva"};
  return {p,e,rp,re,divida,alertas:al,veredito};
}

// ---------- prazo ----------
function prazo(ciencia){ if(!ciencia) return null; const d=new Date(ciencia+"T12:00:00"); const f=new Date(d.getTime()+30*864e5);
  const hoje=new Date(); hoje.setHours(12,0,0,0); return {ciencia, limite:f.toISOString().slice(0,10), restam:Math.round((f-hoje)/864e5)}; }

// ---------- leitor do relatório REGULARIZE (texto do pdf.js) ----------
function lerRegularize(txt, hoje=new Date()){
  const t=txt.replace(/\r/g,"");
  const mt=t.match(/Valor total da dívida\*?:\s*R\$\s*([\d\.]+,\d{2})/); const total=mt?num(mt[1]):null;
  const re=/(\d{2} \d \d{2} \d{6}-\d{2})\s+(\d{2}\/\d{2}\/\d{4})\s+/g; const marcas=[]; let m;
  while((m=re.exec(t))) marcas.push({i:m.index,n:m[1],d:m[2]});
  const ins=[];
  marcas.forEach((mk,k)=>{
    let blk=t.slice(mk.i, k+1<marcas.length?marcas[k+1].i:t.length);
    blk=blk.split(/\n(?:Tributária|Não Tributária|Previdenciária|Simples Nacional|FGTS|Garantida|Negociada|Ativa em cobrança)[^\n]*\(\d+\)/)[0];
    const g=r=>{const x=blk.match(r);return x?x[1]:null;};
    const [dd,mm,aa]=mk.d.split("/").map(Number); const dt=new Date(aa,mm-1,dd);
    const idade=Math.floor((hoje-dt)/864e5);
    const cab=blk.slice(0,blk.indexOf("Informações Gerais")>0?blk.indexOf("Informações Gerais"):400);
    const valor=num(g(/R\$\s*([\d\.]+,\d{2})\s*\n?\s*Informações Gerais/)||g(/R\$\s*([\d\.]+,\d{2})/));
    const receita=(g(/Receita da dívida:\s*([\s\S]*?)\s*(?:Data da extinção|Valores da Dívida|Principal\b|Inscrição\b|Processo)/)||"").replace(/\s+/g," ").trim();
    const proc=(g(/Nº único do processo judicial:\s*([\s\S]*?)\s*Valores da Dívida/)||"").replace(/\s+/g,"");
    const sit=/AJUIZAD/i.test(cab)?"AJUIZADA"+(/GARANTIA/i.test(cab)?" - GARANTIA"+(/DEP[ÓO]SITO/i.test(cab)?" - DEPÓSITO":""):""):(/NEGOCIAD/i.test(cab)?"NEGOCIADA":(/PARCELAD/i.test(cab)?"PARCELADA":"ATIVA EM COBRANÇA"));
    ins.push({numero:mk.n,data:`${aa}-${String(mm).padStart(2,"0")}-${String(dd).padStart(2,"0")}`,idade_dias:idade,situacao:sit,valor,receita,
      natureza:(g(/Natureza da inscrição:\s*([^\n]+)/)||"").trim(),processo_judicial:/Não há/i.test(proc)?"":proc,
      principal:num(g(/Principal\s*R\$\s*([\d\.]+,\d{2})/)),multa:num(g(/Multa\s*R\$\s*([\d\.]+,\d{2})/)),
      juros:num(g(/Juros de mora\s*R\$\s*([\d\.]+,\d{2})/)),encargo:num(g(/Encargo legal\s*R\$\s*([\d\.]+,\d{2})/)),
      simples:/SIMPLES/i.test(receita),ajuizada:/AJUIZAD/i.test(sit),garantida:/GARANTIA/i.test(sit),mais_15_anos:idade>15*365.25});
  });
  const S=f=>Math.round(ins.filter(f).reduce((s,i)=>s+i.valor,0)*100)/100;
  const soma=S(()=>true);
  const devedor=(t.match(/Devedor:\s*([^\n]+)/)||[])[1]; const doc=(t.match(/CPF\/CNPJ:\s*([\d\.\/\-]+)/)||[])[1];
  const compos=ins.every(i=>Math.abs(i.principal+i.multa+i.juros+i.encargo-i.valor)<0.05);
  return {inscricoes:ins,n:ins.length,soma,total_impresso:total,confere:total!==null&&Math.abs(soma-total)<0.01&&ins.length>0,componentes_conferem:compos,
    simples:S(i=>i.simples),demais:S(i=>!i.simples),ajuizadas:S(i=>i.ajuizada),garantidas:S(i=>i.garantida),mais_15_anos:ins.filter(i=>i.mais_15_anos).map(i=>i.numero),devedor,doc};
}

// ---------- tela "Capacidade de pagamento" do sistema de Parcelamentos da PGFN ----------
function lerCapagPGFN(txt){
  if(!/Capacidade de pagamento em/i.test(txt)||!/Capag-p/i.test(txt)) return null;
  const t=txt.replace(/\r/g,""); const g=r=>{const x=t.match(r);return x?num(x[1]):null;};
  const capag=g(/Capacidade de pagamento em\s+(?:em\s+)?\d+\s+meses:\s*R\$\s*([\d\.]+,\d{2})/i);
  const rating=(t.match(/Classifica[çc][ãa]o para transa[çc][ãa]o\s*:\s*([A-D])\b/i)||[])[1]||null;
  const dP=g(/d[íi]vida na PGFN:\s*R\$\s*([\d\.]+,\d{2})/i), dR=g(/d[íi]vida na RFB:\s*R\$\s*([\d\.]+,\d{2})/i), dT=g(/total da d[íi]vida na PGFN e RFB:\s*R\$\s*([\d\.]+,\d{2})/i);
  const at=(t.match(/atualiza[çc][ãa]o da capacidade de pagamento:\s*(\d{2})\/(\d{2})\/(\d{4})/i)||[]); const atual=at[1]?`${at[3]}-${at[2]}-${at[1]}`:null;
  const tit=(t.match(/aplicado para ([^\n]+)/i)||[])[1]||""; const T=tit.toLowerCase();
  let grupo=null; if(/pessoas? f[íi]sicas?/.test(T))grupo=1; else if(/inativ|nula|baixad|suspens|inapt/.test(T))grupo=5; else if(/mei|microempreendedor/.test(T))grupo=4; else if(/simples/.test(T)&&!/n[ãa]o optantes/.test(T))grupo=3; else if(/jur[íi]dicas/.test(T))grupo=2;
  const i0=t.search(/M[ée]trica/); const base=i0>=0?t.slice(i0):t; const vars={}; let pos=0; const ordem=[];
  for(let k=1;k<=12;k++){ const re=new RegExp("(?:^|\\n)\\s*V"+k+"\\s",""); const m=re.exec(base.slice(pos)); if(!m) break; ordem.push({k,i:pos+m.index}); pos=pos+m.index+m[0].length; }
  ordem.forEach((o,j)=>{ const seg=base.slice(o.i, j+1<ordem.length?ordem[j+1].i:base.length);
    const m=seg.match(/R\$\s*([\d\.]+,\d{2})/); vars["V"+o.k]=m?num(m[1]):0; });
  let conf=null, calc=null; if(grupo&&Object.keys(vars).length){ calc=capagP(grupo,vars).capag_p; conf=capag!==null&&Math.abs(calc-capag)<0.05; }
  return {capag_p:capag,rating,divida_pgfn:dP,divida_rfb:dR,divida_total:dT,atualizado:atual,grupo,titulo:tit.trim(),vars,calculado:calc,confere:conf,n_vars:Object.keys(vars).length};
}
// ---------- DFC (método direto) ----------
function lerDFC(txt){
  const L=txt.split("\n").map(x=>x.trim()); const vals=l=>(l.match(/\(?[\d\.]+\)?(?=\s|$)|(?<=\s)-(?=\s|$)/g)||[]).map(t=>t==="-"?0:(t.startsWith("(")?-1:1)*parseInt(t.replace(/[().]/g,""),10));
  const row=(re,k=0)=>{const ls=L.filter(l=>re.test(l));return ls[k]?vals(ls[k].replace(re,"")):null;};
  const cab=L.find(l=>/^Linha \(R\$\)/.test(l))||""; const anos=(cab.match(/\b20\d\d\b/g)||[]).map(Number);
  const ini=txt.match(/Saldo inicial de caixa n[ãa]o informado[^\n]*?adotado R\$\s*([\d\.]+)/i);
  const op=row(/^\(=\) Caixa líquido das atividades operacionais/), fin=row(/^\(=\) Saldo final de caixa/), rec=row(/^Recebimentos de clientes/), jur=row(/^Juros e despesas bancárias pagos/);
  const n=anos.length; const cut=a=>a?a.slice(0,n):null;
  return {projecao:/proje[cç][aã]o/i.test(txt)||anos.some(a=>a>=new Date().getFullYear()), anos, operacional:cut(op), saldo_final:cut(fin), recebimentos:cut(rec), juros:cut(jur),
    op_total:op?op[n]:null, saldo_inicial_adotado:ini?parseInt(ini[1].replace(/\./g,""),10):null, ok:n>0&&!!op&&!!fin};
}
// ---------- checklist ----------
const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const ITENS=[
 {id:"regularize",d:"Relatório de dívida ativa (REGULARIZE) — apoio à análise",base:"apoio",obrig:false,tipos:"pj,pf",kw:["regularize_relatorio","divida_ativa","relatorio_divida"],ordem:0},
 {id:"capag_print",d:"Tela/extrato da Capag-P contestada e comprovante da ciência",base:"prazo do serviço",obrig:true,tipos:"pj,pf",kw:["ciencia","capag_p","capacidade_de_pagamento","capacidade de pagamento"],ordem:1},
 {id:"contrato",d:"Contrato/estatuto social e alterações; documentos do representante legal",base:"instrução",obrig:false,tipos:"pj",kw:["contrato social","contrato_social","alteracao"],ordem:2},
 {id:"laudo",d:"Laudo técnico por profissional habilitado (ART/RRT)",base:"art. 30, I",obrig:true,tipos:"pj,pf",kw:["laudo"],ordem:3},
 {id:"bp",d:"Balanço Patrimonial (2 últimos exercícios + em curso), assinado por contador",base:"art. 30, I",obrig:true,tipos:"pj",kw:["balanco","bp_","patrimonial","balancete"],ordem:4},
 {id:"dre",d:"DRE (2 últimos exercícios + em curso), assinada por contador",base:"art. 30, I",obrig:true,tipos:"pj",kw:["dre","resultado do exerc"],ordem:5},
 {id:"dfc",d:"Fluxo de caixa método direto (2 exercícios + atual até o último trimestre fechado)",base:"art. 30, I",obrig:true,tipos:"pj",kw:["fluxo","dfc"],ordem:6},
 {id:"bens",d:"Relação detalhada de bens e direitos",base:"art. 30, II",obrig:false,tipos:"pj,pf",kw:["relacao de bens","bens e direitos","bens_"],ordem:7},
 {id:"imoveis",d:"Imóveis: matrícula de inteiro teor + IPTU/ITR",base:"art. 30, II, a",obrig:false,tipos:"pj,pf",kw:["matricula","iptu","itr"],ordem:8},
 {id:"veiculos",d:"Veículos: CRLV + IPVA",base:"art. 30, II, b",obrig:false,tipos:"pj,pf",kw:["crlv","ipva","veiculo"],ordem:9},
 {id:"credores",d:"Relação nominal dos credores",base:"art. 30, III",obrig:false,tipos:"pj,pf",kw:["credores"],ordem:10},
 {id:"extratos",d:"Extratos bancários e de aplicações",base:"art. 30, IV",obrig:false,tipos:"pj,pf",kw:["extrato","aplicac"],ordem:11},
 {id:"operacoes",d:"Descrição das operações de crédito/garantias/cessões",base:"art. 30, V",obrig:false,tipos:"pj,pf",kw:["operacoes","operacao"],ordem:12},
 {id:"d_cadastral",d:"Declaração cadastral, patrimonial e econômico-fiscal",base:"formulário REGULARIZE",obrig:true,tipos:"pj,pf",kw:["declaracao_cadastral","cadastrais","econ"],gerado:"d_cadastral",ordem:13},
 {id:"d_socios_desp",d:"Despesas com sócios/partes relacionadas",base:"formulário REGULARIZE",obrig:true,tipos:"pj",kw:["despesas_socios","despesas com socios"],gerado:"d_socios_desp",ordem:14},
 {id:"d_socios_caixa",d:"Saídas de caixa a sócios/partes relacionadas",base:"formulário REGULARIZE",obrig:true,tipos:"pj",kw:["saidas_caixa","saidas de caixa"],gerado:"d_socios_caixa",ordem:15},
 {id:"d_creditos",d:"Declaração de direitos creditórios contra a União",base:"formulário REGULARIZE",obrig:true,tipos:"pj,pf",kw:["creditorios","creditos_uniao"],gerado:"d_creditos",ordem:16},
 {id:"d_alienacao",d:"Declaração de alienação, oneração ou ocultação de bens",base:"formulário REGULARIZE",obrig:true,tipos:"pj,pf",kw:["alienacao","oneracao","ocultacao"],gerado:"d_alienacao",ordem:17},
 {id:"laudo_abnt",d:"Laudo de avaliação a valor de liquidação forçada (ABNT NBR 14.653)",base:"orientação PGFN",obrig:false,tipos:"pj,pf",kw:["nbr","14653","liquidacao_forcada"],gerado:"laudo_ref",ordem:18},
 {id:"adm_judicial",d:"Relatório do administrador judicial (se falido)",base:"art. 49, p.ú., Port. 1.457/2024",obrig:false,tipos:"pj",kw:["administrador_judicial","massa_falida"],ordem:19},
 {id:"outros",d:"Outros documentos / anexos",base:"—",obrig:false,tipos:"pj,pf",kw:[],ordem:99}];
function sugerirSlot(nome,tipo){ const n=norm(nome);
  for(const it of ITENS) if(it.tipos.split(",").includes(tipo) && it.kw.some(k=>n.includes(norm(k)))) return it.id; return "outros"; }
return {brl,num,GRUPOS,IRR,EXIGE_RFB,capagP,classificar,capagE,analisar,prazo,lerRegularize,lerDFC,lerCapagPGFN,ITENS,sugerirSlot,dividaClass};
})();
if(typeof module!=="undefined") module.exports=CAPAG;
