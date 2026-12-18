/* Interface. Estado em localStorage; PDFs em IndexedDB. Nada sai do navegador. */
const C = CAPAG, $ = (s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc = DOCS.esc, uid = ()=>Math.random().toString(36).slice(2,9);
pdfjsLib.GlobalWorkerOptions.workerSrc = "inline";
let S = JSON.parse(localStorage.getItem("capag_estado")||"null") || {casos:[],atual:null,aba:"caso"};
const save = ()=>localStorage.setItem("capag_estado", JSON.stringify(S));
const novoCaso = ()=>({id:uid(),nome:"",doc:"",tipo:"pj",grupo:2,regime:"",rep:{},contador:{},advogado:{},perito:{},ciencia:"",
  divida_pgfn:"",divida_rfb_definitiva:"",divida_contencioso_rfb:"",disponibilidades:"",vars:{},irr:[],contest:[],contabil:{},
  efetiva:{tipo:"pj",resultado_operacional_anual:"",renda_liquida_anual:"",despesas:[],ativos:[]},docs:[],inscricoes:null});
const cur = ()=>S.casos.find(c=>c.id===S.atual);
const getp=(o,p)=>p.split(".").reduce((x,k)=>x?.[k],o), setp=(o,p,v)=>{const ks=p.split(".");const l=ks.pop();ks.reduce((x,k)=>x[k]??(x[k]={}),o)[l]=v;};

// ---------- IndexedDB ----------
const idb = new Promise((ok,er)=>{const r=indexedDB.open("capag_arquivos",1);r.onupgradeneeded=()=>r.result.createObjectStore("f");r.onsuccess=()=>ok(r.result);r.onerror=()=>er(r.error);});
const dbop = async(m,fn)=>{const db=await idb;return new Promise((ok,er)=>{const t=db.transaction("f",m);const q=fn(t.objectStore("f"));t.oncomplete=()=>ok(q?.result);t.onerror=()=>er(t.error);});};
const fput=(k,v)=>dbop("readwrite",s=>s.put(v,k)), fget=k=>dbop("readonly",s=>s.get(k)), fdel=k=>dbop("readwrite",s=>s.delete(k));

// ---------- extração de texto ----------
async function extrairTexto(buf){
  const doc = await pdfjsLib.getDocument({data:buf.slice(0)}).promise; let out="";
  for(let p=1;p<=doc.numPages;p++){ const tc=await (await doc.getPage(p)).getTextContent(); for(const it of tc.items){out+=it.str;if(it.hasEOL)out+="\n";} out+="\n"; }
  return {texto:out,paginas:doc.numPages};
}
async function importar(files){
  const c=cur(); const msgs=[];
  for(const f of files){
    if(!/\.pdf$/i.test(f.name)){msgs.push(`${f.name}: ignorado (só PDF)`);continue;}
    const buf=await f.arrayBuffer(); let texto="",pag=0;
    try{({texto,paginas:pag}=await extrairTexto(buf));}catch(e){msgs.push(`${f.name}: não consegui ler o texto (${e.message}) — será anexado mesmo assim.`);}
    const id=uid(); await fput(`${c.id}/${id}`,{buf,texto});
    let slot=C.sugerirSlot(f.name,c.tipo); let nota="";
    const cp=C.lerCapagPGFN(texto);
    if(cp){ c.pgfn=cp; slot="capag_print";
      if(cp.grupo){c.grupo=cp.grupo;} if(cp.n_vars){c.vars={};Object.entries(cp.vars).forEach(([k,v])=>c.vars[k]=String(v));}
      if(cp.capag_p!=null)c.capag_p_informada=String(cp.capag_p); if(cp.rating)c.rating_pgfn=cp.rating;
      if(cp.divida_pgfn!=null)c.divida_pgfn=String(cp.divida_pgfn); if(cp.divida_rfb!=null)c.divida_rfb_definitiva=String(cp.divida_rfb);
      nota=`Tela da Capag lida: classificação ${cp.rating||"?"}, Capag ${cp.capag_p!=null?C.brl(cp.capag_p):"?"}, ${cp.n_vars} variáveis preenchidas${cp.confere===true?" (a fórmula recalculada BATE com o valor da PGFN)":cp.confere===false?" — ATENÇÃO: a fórmula recalculada ("+C.brl(cp.calculado)+") NÃO bate com o valor da PGFN":""}. Grupo ${cp.grupo||"não identificado"}. Atualizada em ${cp.atualizado?cp.atualizado.split("-").reverse().join("/"):"?"} — confirme se essa é a data da ciência.`; }
    if(/Demonstra[çc][ãa]o dos Fluxos de Caixa/i.test(texto)){ const d=C.lerDFC(texto); if(d.ok){c.dfc=d;slot="dfc";nota=`DFC lido: ${d.anos[0]}–${d.anos[d.anos.length-1]}${d.projecao?" (PROJEÇÃO)":""}, caixa operacional acumulado ${C.brl(d.op_total)}.`;} }
    if(/Relat[óo]rio de inscri[çc][õo]es em d[íi]vida\s+ativa/i.test(texto)||/Valor total da dívida\*?:/.test(texto)){ slot="regularize"; const r=C.lerRegularize(texto);
      c.inscricoes=r; if(r.devedor&&!c.nome)c.nome=r.devedor; if(r.doc&&!c.doc)c.doc=r.doc;
      if(r.confere){c.divida_pgfn=String(r.soma);nota=`Relatório lido: ${r.n} inscrições, ${C.brl(r.soma)} (soma confere com o total impresso). Dívida PGFN preenchida.`;}
      else nota=`ATENÇÃO: li ${r.n} inscrições (${C.brl(r.soma)}) mas NÃO bate com o total impresso (${r.total_impresso?C.brl(r.total_impresso):"não achei"}). Confira manualmente e digite a dívida na aba Análise.`;
      if(r.mais_15_anos.length) nota+=` ${r.mais_15_anos.length} inscrição(ões) com mais de 15 anos (art. 25, I).`; }
    else if(!nota&&texto.replace(/\s/g,"").length<80) nota="PDF sem texto (imagem/escaneado): o programa não faz OCR — preencha os valores à mão.";
    c.docs.push({id,nome:f.name,slot,paginas:pag,nota,tem_texto:texto.replace(/\s/g,"").length>=80});
    msgs.push(`${f.name}: ${nota||"ok"}`);
  }
  if(c.inscricoes||c.dfc?.ok||c.pgfn) S.aba="analise"; save(); render(); toast(msgs.join("\n")+"\n→ Análise atualizada. Veja 'Fontes lidas' e os alertas à direita.");
}
function toast(t){const el=$("#toast");el.textContent=t;el.style.display="block";clearTimeout(toast.t);toast.t=setTimeout(()=>el.style.display="none",9000);}

// ---------- componentes ----------
const inp=(p,label,o={})=>{const v=getp(cur(),p)??"";const t=o.type||"text";
  return `<label class="${o.cls||""}">${label}${t==="select"?`<select data-p="${p}">${o.opts.map(([k,n])=>`<option value="${k}" ${String(v)===String(k)?"selected":""}>${n}</option>`).join("")}</select>`:`<input type="${t}" data-p="${p}" value="${esc(v)}" ${o.ph?`placeholder="${o.ph}"`:""}>`}</label>`;};
const chk=(p,label)=>`<label class="ck"><input type="checkbox" data-pc="${p}" ${getp(cur(),p)?"checked":""}> ${label}</label>`;

function render(){
  save();
  const c=cur();
  $("#lista").innerHTML=S.casos.map(x=>`<div class="caso ${x.id===S.atual?"on":""}" data-sel="${x.id}">${esc(x.nome||"(sem nome)")}<small>${x.tipo.toUpperCase()} · ${esc(x.doc||"")}</small></div>`).join("")||`<p class="mut">Nenhum caso. Crie um.</p>`;
  $$("#abas button").forEach(b=>b.classList.toggle("on",b.dataset.aba===S.aba));
  const m=$("#main");
  if(!c){m.innerHTML=`<div class="card"><h2>Comece criando um caso</h2><p>Um caso = um contribuinte (PJ ou PF). Depois importe os PDFs na aba <b>Documentos</b>.</p></div>`;return;}
  m.innerHTML=({caso:abaCaso,docs:abaDocs,analise:abaAnalise,assinar:abaAssinar,dossie:abaDossie}[S.aba])(c);
  if(S.aba==="analise") resultado();
}
function abaCaso(c){return `<div class="card"><h2>Contribuinte</h2><div class="g3">
 ${inp("nome","Nome / razão social")}${inp("doc","CNPJ / CPF")}${inp("tipo","Tipo",{type:"select",opts:[["pj","Pessoa jurídica"],["pf","Pessoa física"]]})}
 ${inp("regime","Regime tributário (Simples, Presumido, Real, MEI…)")}${inp("cnae","CNAE principal")}${inp("cidade","Cidade/UF (para as peças)")}
 ${inp("endereco","Endereço",{cls:"w2"})}${inp("empregados","Nº de empregados")}${inp("grupo_economico","Grupo econômico (nome, se houver)")}</div></div>
 <div class="card"><h2>Responsáveis (saem nos blocos de assinatura)</h2><div class="g3">
 ${inp("rep.nome","Representante legal")}${inp("rep.cpf","CPF do representante")}${inp("rep.cargo","Cargo")}
 ${inp("contador.nome","Contador")}${inp("contador.crc","CRC")}${inp("contador.cpf","CPF do contador")}
 ${inp("advogado.nome","Advogado")}${inp("advogado.oab","OAB/UF")}${inp("ciencia","Data da ciência da Capag",{type:"date"})}
 ${inp("perito.nome","Avaliador (laudo)")}${inp("perito.conselho","CREA/CAU nº")}${inp("perito.art","ART/RRT nº")}</div>
 <p class="mut">Prazo do pedido: 30 dias da ciência (art. 29). A Portaria não diz se são corridos ou úteis — o programa assume corridos; confirme.</p></div>
 <div class="card"><h2>Dados do caso</h2><button data-act="exportar">Exportar caso (.json)</button> <label class="btn">Importar caso <input type="file" id="impjson" accept=".json" hidden></label> <button class="danger" data-act="excluir">Excluir este caso</button></div>`;}

function abaDocs(c){
  const linhas=c.docs.map(d=>`<tr><td>${esc(d.nome)}<br><small class="mut">${d.paginas||"?"} pág. ${d.nota?`· ${esc(d.nota)}`:""}</small></td>
   <td><select data-slot="${d.id}">${C.ITENS.filter(i=>i.tipos.split(",").includes(c.tipo)).map(i=>`<option value="${i.id}" ${i.id===d.slot?"selected":""}>${esc(i.d)}</option>`).join("")}</select></td>
   <td><button data-act="up:${d.id}">↑</button><button data-act="dn:${d.id}">↓</button><button data-act="rmdoc:${d.id}" class="danger">×</button></td></tr>`).join("");
  return `<div class="card"><h2>Importar PDFs</h2><div id="drop">Arraste os PDFs aqui ou <label class="btn">escolher arquivos<input type="file" id="impdf" multiple accept="application/pdf" hidden></label>
  <p class="mut">Balancete, DRE, relatório do REGULARIZE, extratos, laudo, declarações assinadas… Cada arquivo é encaixado num item do checklist (pelo nome e conteúdo); você pode corrigir ao lado. O relatório de dívida ativa do REGULARIZE é lido automaticamente.</p></div></div>
  <div class="card"><h2>Arquivos</h2>${c.docs.length?`<table><tr><th>Arquivo</th><th>Item do checklist</th><th></th></tr>${linhas}</table>`:`<p class="mut">Nada importado ainda.</p>`}</div>
  ${fontes(c)}${c.dfc?.ok?quadroDFC(c.dfc):""}${c.inscricoes?quadroInscricoes(c.inscricoes):""}
  <div class="card"><h2>Localizar valores nos PDFs</h2><p class="mut">Procure um termo (ex.: “receita bruta”, “resultado operacional”, “caixa”) e clique no valor para copiá-lo; depois cole no campo da aba Análise.</p>
  <div class="g3"><label>Arquivo<select id="locf">${c.docs.filter(d=>d.tem_texto).map(d=>`<option value="${d.id}">${esc(d.nome)}</option>`).join("")}</select></label><label>Termo<input id="loct"></label><label>&nbsp;<button data-act="localizar">Buscar</button></label></div><div id="locr"></div></div>`;}

function quadroDFC(d){const f=a=>a?a.map(v=>`<td class="r">${C.brl(v)}</td>`).join(""):"";
  return `<div class="card"><h2>DFC lido</h2><table><tr><th></th>${d.anos.map(a=>`<th class="r">${a}</th>`).join("")}</tr><tr><td>Recebimentos de clientes</td>${f(d.recebimentos)}</tr><tr><td>Caixa operacional</td>${f(d.operacional)}</tr><tr><td>Saldo final de caixa</td>${f(d.saldo_final)}</tr></table></div>`;}
function fontes(c){
  const L=[]; const r=c.inscricoes, d=c.dfc;
  const g=c.pgfn; L.push(g?`<li class="${g.confere===false?"bad":"ok"}">${g.confere===false?"✘":"✔"} <b>Capag na PGFN</b>: classificação ${g.rating||"?"} · ${g.capag_p!=null?C.brl(g.capag_p):"?"} · dívida PGFN+RFB ${g.divida_total!=null?C.brl(g.divida_total):"?"} · ${g.n_vars} variáveis${g.confere===true?" · fórmula recalculada confere":g.confere===false?" · fórmula NÃO confere ("+C.brl(g.calculado)+")":""}${g.atualizado?` · atualizada em ${g.atualizado.split("-").reverse().join("/")}`:""}</li>`:`<li class="mut">○ Tela da Capag (sistema de Parcelamentos da PGFN): não importada</li>`);
  L.push(r?`<li class="${r.confere?"ok":"bad"}">${r.confere?"✔":"✘"} <b>Dívida ativa (REGULARIZE)</b>: ${r.n} inscrições, ${C.brl(r.soma)}${r.confere?"":" — soma não confere"}</li>`:`<li class="mut">○ Dívida ativa (REGULARIZE): não importado</li>`);
  L.push(d?.ok?`<li class="${d.projecao?"warn":"ok"}">✔ <b>DFC método direto</b>: ${d.anos[0]}–${d.anos[d.anos.length-1]}${d.projecao?" (<b>PROJEÇÃO</b>)":""} · caixa operacional acumulado ${C.brl(d.op_total)} · saldo inicial adotado ${d.saldo_inicial_adotado==null?"n/d":C.brl(d.saldo_inicial_adotado)}</li>`:(c.docs.some(x=>x.slot==="dfc")?`<li class="bad">✘ <b>DFC</b>: anexado, mas não consegui ler os valores — digite à mão ou me envie o PDF para ajustar o leitor</li>`:`<li class="mut">○ DFC: não importado</li>`));
  for(const [s,n] of [["bp","Balancete/Balanço"],["dre","DRE"]]) L.push(c.docs.some(x=>x.slot===s)?`<li>📎 <b>${n}</b>: anexado — valores entram pelos campos (aba Análise) ou pela busca na aba Documentos</li>`:`<li class="mut">○ ${n}: não importado</li>`);
  return `<div class="card"><h2>Fontes lidas</h2><ul class="al">${L.join("")}</ul></div>`;}
function quadroInscricoes(r){
  return `<div class="card"><h2>Relatório de dívida ativa (REGULARIZE)</h2>
  <p class="${r.confere?"ok":"bad"}"><b>${r.n} inscrições — ${C.brl(r.soma)}</b> ${r.confere?"✔ confere com o total impresso":"✘ NÃO confere com o total impresso ("+(r.total_impresso?C.brl(r.total_impresso):"?")+") — não use sem revisar"}${r.componentes_conferem?"":" · ✘ principal+multa+juros+encargo não fecha em alguma inscrição"}</p>
  <p>Simples: <b>${C.brl(r.simples)}</b> · Demais: <b>${C.brl(r.demais)}</b> · Ajuizadas: <b>${C.brl(r.ajuizadas)}</b> · Garantidas: <b>${C.brl(r.garantidas)}</b> · Mais de 15 anos: <b>${r.mais_15_anos.length}</b></p>
  <table><tr><th>Inscrição</th><th>Data</th><th>Receita</th><th>Situação</th><th class="r">Valor</th></tr>${r.inscricoes.map(i=>`<tr><td>${i.numero}</td><td>${i.data.split("-").reverse().join("/")}</td><td>${esc(i.receita)}</td><td>${esc(i.situacao)}${i.processo_judicial?`<br><small>${esc(i.processo_judicial)}</small>`:""}</td><td class="r">${C.brl(i.valor)}</td></tr>`).join("")}</table>
  <p class="mut">Este relatório não traz a dívida da RFB já definitivamente constituída — digite-a na aba Análise.</p></div>`;}

function listaEd(c,chave,cols,nome){
  const L=c.efetiva[chave]; return `<table><tr>${cols.map(x=>`<th>${x[1]}</th>`).join("")}<th></th></tr>${L.map((it,i)=>`<tr>${cols.map(([k,,t])=>`<td>${t==="chk"?`<input type="checkbox" data-pc="efetiva.${chave}.${i}.${k}" ${it[k]?"checked":""}>`:`<input data-p="efetiva.${chave}.${i}.${k}" value="${esc(it[k]??"")}">`}</td>`).join("")}<td><button class="danger" data-act="del:${chave}:${i}">×</button></td></tr>`).join("")}</table><button data-act="add:${chave}">+ ${nome}</button>`;}

function abaAnalise(c){
  const g=C.GRUPOS[c.grupo];
  return `<div class="duas"><div>
  <div class="card"><h2>1. Dívida</h2><div class="g2">${inp("receita_anualizada","Receita bruta anualizada atual (R$) — p/ comparar com a projeção")}${inp("divida_pgfn","Dívida ativa PGFN (R$)")}${inp("divida_rfb_definitiva","Dívida RFB definitivamente constituída (R$)")}${inp("divida_contencioso_rfb","Contencioso adm. RFB — não conta (R$)")}${inp("disponibilidades","Disponibilidades: caixa+bancos+aplicações (R$)")}</div></div>
  <div class="card"><h2>2. Capag-P que a PGFN calculou</h2>${inp("grupo","Grupo",{type:"select",opts:Object.entries(C.GRUPOS).map(([k,v])=>[k,k+" — "+v.nome])})}
   <div class="g2">${inp("rating_pgfn","Classificação atual na PGFN",{type:"select",opts:[["","—"],["A","A"],["B","B"],["C","C"],["D","D"]]})}${inp("capag_p_informada","Capag-P total informada na tela da PGFN (R$) — opcional")}</div>
   ${c.grupo==3?chk("possivel_exclusao_simples","Pode haver exclusão do Simples em 2026 (regime misto)"):""}
   <p class="mut">Digite os valores das variáveis exibidos na tela “Capacidade de pagamento” do REGULARIZE. Marque “contestar” nas que estiverem erradas.</p>
   <table><tr><th></th><th>Variável</th><th>Valor (R$)</th><th>Coef.</th><th></th></tr>${g.vars.map(v=>`<tr><td>${v.n}</td><td>${v.d}${v.so0?`<br><small class="mut">só vale se ${v.so0}=0</small>`:""}</td><td><input data-p="vars.${v.n}" value="${esc(c.vars[v.n]??"")}"></td><td>${v.c}×${v.an?5:1}</td><td><label class="ck"><input type="checkbox" data-ctt="${v.n}" ${c.contest.some(x=>x.var===v.n)?"checked":""}> contestar</label></td></tr>`).join("")}</table>
   ${c.contest.map((x,i)=>`<label>Motivo da contestação de ${x.var}<input data-p="contest.${i}.motivo" value="${esc(x.motivo||"")}" placeholder="erro/equívoco + prova documental"></label>`).join("")}</div>
  <div class="card"><h2>3. Capacidade efetiva (o que os documentos provam)</h2>
   ${c.dfc?.ok?`<p class="mut">DFC lido: caixa operacional médio ${C.brl(c.dfc.op_total/c.dfc.anos.length)}/ano. <button data-act="usardfc">Usar como base</button> (é fluxo de caixa, não resultado contábil${c.dfc.projecao?"; e é projeção":""}).</p>`:""}<div class="g2">${c.tipo==="pj"?inp("efetiva.resultado_operacional_anual","Resultado operacional anual (R$) — DRE"):inp("efetiva.renda_liquida_anual","Renda líquida anual (R$)")}</div>
   ${c.tipo==="pj"?`<h3>Despesas relevantes</h3>${listaEd(c,"despesas",[["desc","Descrição"],["valor","Valor"],["justificada","Justificada c/ documento?","chk"]],"despesa")}`:""}
   <h3>Ativos / bens (valor de liquidação forçada)</h3>${listaEd(c,"ativos",[["nome","Ativo"],["valor","Valor liq. forçada"],["essencial","Essencial à atividade?","chk"]],"ativo")}
   <p class="mut">A Capag-E aqui é <b>simulação de triagem</b>, não fórmula oficial da PGFN.</p></div>
  <div class="card"><h2>4. Coerência contábil (balancete)</h2><p class="mut">Para flagrar saltos que a PGFN vai estranhar antes de você protocolar.</p><div class="g3">
   ${[["caixa","Caixa/disponib."],["estoque","Estoque"],["pl","Patrimônio líquido"],["ajustes","Ajustes exerc. anteriores"]].map(([k,n])=>inp(`contabil.${k}_ant`,n+" — anterior")+inp(`contabil.${k}_atual`,n+" — atual")).join("")}</div></div>
  <div class="card"><h2>5. Irrecuperabilidade (art. 25)</h2>${Object.entries(C.IRR).map(([k,t])=>`<label class="ck"><input type="checkbox" data-irr="${k}" ${c.irr.includes(k)?"checked":""}> ${t}</label>`).join("")}
   ${c.inscricoes?.mais_15_anos?.length?`<p class="bad">O relatório lido tem ${c.inscricoes.mais_15_anos.length} inscrição(ões) com mais de 15 anos — confirme se não há garantia/suspensão e marque o critério I.</p>`:""}</div>
  </div><div><div id="res" class="sticky"></div></div></div>`;}

function resultado(){
  const c=cur(); if(!c||S.aba!=="analise")return; const a=c._a=C.analisar({...c,tipo:c.tipo,efetiva:{...c.efetiva,tipo:c.tipo}}); const pz=C.prazo(c.ciencia);
  $("#res").innerHTML=fontes(c)+`<div class="card"><div class="veredito v${a.veredito.cod}">${esc(a.veredito.txt)}</div>
   <table><tr><td>Dívida p/ classificação</td><td class="r"><b>${C.brl(a.divida)}</b></td></tr><tr><td>Capag-P (PGFN)</td><td class="r"><b>${C.brl(a.p.capag_p)}</b> · ${a.rp.rating} (${a.rp.razao.toFixed(2)}x)</td></tr><tr><td>Capag-E (simulada)</td><td class="r"><b>${C.brl(a.e.capag_e)}</b> · ${a.re.rating} (${a.re.razao.toFixed(2)}x)</td></tr></table>
   ${pz?`<p class="${pz.restam<0?"bad":pz.restam<=7?"warn":""}">Prazo (30 dias corridos, a conferir): até <b>${pz.limite.split("-").reverse().join("/")}</b> — ${pz.restam<0?"VENCIDO":`restam ${pz.restam} dias`}</p>`:`<p class="warn">Informe a data da ciência.</p>`}
   <ul class="al">${a.alertas.map(x=>`<li class="n-${x.n}">${esc(x.t)}</li>`).join("")}</ul>
   <details><summary>Detalhe da Capag-P</summary><table>${a.p.detalhe.map(d=>`<tr><td>${d.var}</td><td class="r">${C.brl(d.valor)}</td><td>${d.usada?"":"(não usada)"}</td><td class="r">${C.brl(d.contrib)}</td></tr>`).join("")}</table></details>
   <button class="pri" data-act="parecer">Imprimir parecer técnico</button> <button data-act="relint">Relatório resumido</button></div>`;
}

function abaAssinar(c){
  if(!c._a) c._a=C.analisar({...c,efetiva:{...c.efetiva,tipo:c.tipo}});
  const itens=Object.entries(DOCS.GERADOS).filter(([k])=>c.tipo==="pj"||!["d_socios_desp","d_socios_caixa"].includes(k));
  return `<div class="card"><h2>Documentos gerados pelo programa</h2><p>Fluxo: <b>abrir → imprimir/salvar em PDF → assinar (gov.br/ICP-Brasil) → importar de volta na aba Documentos</b>. Não junte PDFs antes de assinar: isso invalida assinaturas digitais já feitas.</p>
  <table><tr><th>Documento</th><th>Quem assina</th><th></th></tr>${itens.map(([k,d])=>`<tr><td>${d.titulo}</td><td>${d.quem}</td><td><button data-act="gerar:${k}">Abrir / imprimir</button></td></tr>`).join("")}</table>
  <button data-act="gerartodos">Imprimir todos juntos (um PDF só para colher assinaturas)</button></div>
  <div class="card warnbox"><h2>O que o programa NÃO faz</h2><ul><li><b>Laudo de avaliação:</b> é peça do profissional habilitado (ART/RRT). Gero o <i>termo de referência</i> para o avaliador, não o laudo.</li><li><b>Balanço, DRE e fluxo de caixa:</b> vêm do contador, assinados por ele; o programa só confere coerência.</li><li><b>Assinatura e protocolo:</b> são feitos por você no REGULARIZE (gov.br). O programa não acessa o portal.</li><li>A <b>minuta do pedido</b> e as <b>declarações</b> são rascunhos: o REGULARIZE pode exigir modelo/campos próprios.</li></ul></div>`;}

function abaDossie(c){
  const its=C.ITENS.filter(i=>i.tipos.split(",").includes(c.tipo)).sort((a,b)=>a.ordem-b.ordem);
  const ar=its.map(i=>{const fs=c.docs.filter(d=>d.slot===i.id);const st=fs.length?"ok":(i.obrig?"FALTA":"—");
    return `<tr class="${st==="FALTA"?"falta":""}"><td><b class="${st==="ok"?"ok":st==="FALTA"?"bad":""}">${st}</b></td><td>${esc(i.d)}<br><small class="mut">${i.base}${i.gerado&&!fs.length?` · <a href="#" data-act="gerar:${i.gerado}">gerar minuta</a>`:""}</small></td><td>${fs.map(f=>esc(f.nome)).join("<br>")||"—"}</td></tr>`;}).join("");
  const falt=its.filter(i=>i.obrig&&!c.docs.some(d=>d.slot===i.id)).length;
  return `<div class="card"><h2>Dossiê para protocolo</h2><p class="${falt?"bad":"ok"}"><b>${falt?`${falt} documento(s) obrigatório(s) faltando`:"Todos os obrigatórios presentes"}</b></p>
  <table><tr><th></th><th>Documento</th><th>Arquivo(s)</th></tr>${ar}</table>
  <p><button data-act="zip" class="pri">Baixar ZIP na ordem de protocolo (recomendado)</button> <button data-act="pdfunico">Baixar PDF único com índice e folhas</button></p>
  <p class="mut">O ZIP mantém cada arquivo intacto (assinaturas digitais preservadas), numerado na ordem e com o índice em PDF. O PDF único é útil para conferência/uso interno: reunir PDFs já assinados <b>invalida</b> as assinaturas. O envio no REGULARIZE é feito por você.</p></div>`;}

// ---------- ações ----------
document.addEventListener("click",async e=>{
  const t=e.target.closest("[data-act],[data-sel],[data-aba],#novo"); if(!t)return; const c=cur();
  if(t.id==="novo"){const n=novoCaso();S.casos.push(n);S.atual=n.id;S.aba="caso";render();return;}
  if(t.dataset.sel){S.atual=t.dataset.sel;render();return;}
  if(t.dataset.aba){S.aba=t.dataset.aba;render();return;}
  const [act,a1,a2]=t.dataset.act.split(":"); if(act==="gerar")e.preventDefault();
  if(act==="add"){c.efetiva[a1].push({});render();}
  else if(act==="del"){c.efetiva[a1].splice(+a2,1);render();}
  else if(act==="up"||act==="dn"){const i=c.docs.findIndex(d=>d.id===a1),j=i+(act==="up"?-1:1);if(c.docs[j]){[c.docs[i],c.docs[j]]=[c.docs[j],c.docs[i]];render();}}
  else if(act==="rmdoc"){await fdel(`${c.id}/${a1}`);c.docs=c.docs.filter(d=>d.id!==a1);if(!c.docs.some(d=>d.slot==="regularize"))c.inscricoes=null;render();}
  else if(act==="excluir"){if(confirm("Excluir este caso e seus arquivos?")){for(const d of c.docs)await fdel(`${c.id}/${d.id}`);S.casos=S.casos.filter(x=>x.id!==c.id);S.atual=S.casos[0]?.id||null;render();}}
  else if(act==="exportar"){baixar(new Blob([JSON.stringify({...c,_a:undefined},null,1)],{type:"application/json"}),`caso_${(c.nome||"sem_nome").replace(/\W+/g,"_")}.json`);}
  else if(act==="localizar"){const d=await fget(`${c.id}/${$("#locf").value}`);const term=$("#loct").value.toLowerCase();if(!d||!term)return;
    const out=d.texto.split("\n").map(l=>l.trim()).filter(l=>l.toLowerCase().includes(term)).slice(0,40).map(l=>`<div class="loc">${esc(l)} ${(l.match(/-?\(?[\d\.]+,\d{2}\)?/g)||[]).map(v=>`<button data-copy="${v}">${v}</button>`).join(" ")}</div>`);
    $("#locr").innerHTML=out.join("")||"<p class='mut'>Nada encontrado.</p>";}
  else if(act==="gerar")abrir(DOCS.GERADOS[a1].fn(c,c._a=C.analisar({...c,efetiva:{...c.efetiva,tipo:c.tipo}})));
  else if(act==="gerartodos"){const a=c._a=C.analisar({...c,efetiva:{...c.efetiva,tipo:c.tipo}});const hs=Object.entries(DOCS.GERADOS).filter(([k])=>k!=="assinaturas"&&(c.tipo==="pj"||!["d_socios_desp","d_socios_caixa"].includes(k))).map(([,d])=>d.fn(c,a));
    abrir(hs[0]+hs.slice(1).map(h=>`<div style="page-break-before:always"></div>`+h.replace(/^[\s\S]*?<\/style>/,"")).join(""));}
  else if(act==="usardfc"){c.efetiva.resultado_operacional_anual=String(Math.round(c.dfc.op_total/c.dfc.anos.length));render();}
  else if(act==="parecer")abrir(DOCS.parecer(c,c._a=C.analisar({...c,efetiva:{...c.efetiva,tipo:c.tipo}})));
  else if(act==="relint")abrir(DOCS.relatorioInterno(c,c._a));
  else if(act==="zip")await gerarZip(c);
  else if(act==="pdfunico")await gerarPdfUnico(c);
});
document.addEventListener("click",e=>{const b=e.target.closest("[data-copy]");if(b){navigator.clipboard?.writeText(b.dataset.copy);b.style.background="#cfc";}});
document.addEventListener("input",e=>{const el=e.target,c=cur();if(!c)return;
  if(el.dataset.p){setp(c,el.dataset.p,el.value);if(el.dataset.p==="tipo"){c.efetiva.tipo=el.value;c.docs.forEach(d=>d.slot=C.sugerirSlot(d.nome,el.value));render();return;} if(el.dataset.p==="grupo"){c.grupo=+el.value;render();return;} save();resultado();}});
document.addEventListener("change",async e=>{const el=e.target,c=cur();
  if(el.id==="impdf"){await importar([...el.files]);return;}
  if(el.id==="impjson"){const j=JSON.parse(await el.files[0].text());j.id=uid();j.docs=[];S.casos.push(j);S.atual=j.id;render();toast("Caso importado (os PDFs não vão no JSON — importe-os de novo).");return;}
  if(!c)return;
  if(el.dataset.pc!==undefined){setp(c,el.dataset.pc,el.checked);render();}
  else if(el.dataset.ctt){if(el.checked)c.contest.push({var:el.dataset.ctt,motivo:""});else c.contest=c.contest.filter(x=>x.var!==el.dataset.ctt);render();}
  else if(el.dataset.irr){c.irr=el.checked?[...new Set([...c.irr,el.dataset.irr])]:c.irr.filter(k=>k!==el.dataset.irr);save();resultado();}
  else if(el.dataset.slot){c.docs.find(d=>d.id===el.dataset.slot).slot=el.value;save();}
  else if(el.dataset.p==="grupo"||el.dataset.p==="tipo"){}
});
const drop=document.body;
drop.addEventListener("dragover",e=>{e.preventDefault();});
drop.addEventListener("drop",e=>{e.preventDefault();if(cur()&&e.dataTransfer.files.length){S.aba="docs";importar([...e.dataTransfer.files]);}});

function abrir(html){const w=window.open("","_blank");if(!w){toast("O Chrome bloqueou a janela. Permita pop-ups para este arquivo.");return;}w.document.write(html);w.document.close();setTimeout(()=>w.print(),500);}
function baixar(blob,nome){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nome;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}

// ---------- dossiê ----------
const san=s=>String(s).replace(/[\u2014\u2013]/g,"-").normalize("NFC").replace(/[^\x20-\x7E\u00A0-\u00FF]/g,"?");
async function pdfIndice(c,linhas,comFolhas){
  const {PDFDocument,StandardFonts,rgb}=PDFLib; const doc=await PDFDocument.create(); const f=await doc.embedFont(StandardFonts.Helvetica),fb=await doc.embedFont(StandardFonts.HelveticaBold);
  const POR=40; const pgs=Math.max(1,Math.ceil(linhas.length/POR));
  for(let p=0;p<pgs;p++){const pg=doc.addPage([595,842]);let y=800;
    pg.drawText(san("ÍNDICE DO PROCESSO — Pedido de revisão de Capag"),{x:40,y,size:13,font:fb});y-=18;
    pg.drawText(san(`${c.nome||""} — ${c.doc||""}`),{x:40,y,size:10,font:f});y-=24;
    pg.drawText("Nº",{x:40,y,size:9,font:fb});pg.drawText("Documento",{x:70,y,size:9,font:fb});if(comFolhas)pg.drawText("Fls.",{x:520,y,size:9,font:fb});y-=14;
    for(const l of linhas.slice(p*POR,(p+1)*POR)){pg.drawText(String(l.n),{x:40,y,size:9,font:f});pg.drawText(san(l.txt).slice(0,92),{x:70,y,size:9,font:f,color:l.pend?rgb(.8,0,0):rgb(0,0,0)});if(comFolhas&&l.fls)pg.drawText(l.fls,{x:520,y,size:9,font:f});y-=17;}}
  return {doc,pgs};}
async function coletar(c){
  const its=C.ITENS.filter(i=>i.tipos.split(",").includes(c.tipo)&&i.id!=="regularize").sort((a,b)=>a.ordem-b.ordem); const arqs=[];
  for(const i of its){const fs=c.docs.filter(d=>d.slot===i.id);
    if(!fs.length){if(i.obrig)arqs.push({item:i,pend:true});continue;}
    for(const d of fs){const r=await fget(`${c.id}/${d.id}`);arqs.push({item:i,d,buf:r.buf});}}
  return arqs;}
async function gerarPdfUnico(c){
  try{const {PDFDocument,StandardFonts,rgb}=PDFLib;const arqs=await coletar(c);if(!arqs.some(a=>a.buf)){toast("Importe PDFs primeiro.");return;}
  const srcs=[];for(const a of arqs){if(a.buf){a.src=await PDFDocument.load(a.buf,{ignoreEncryption:true});a.np=a.src.getPageCount();}}
  const nlin=arqs.length, ipgs=Math.max(1,Math.ceil(nlin/40)); let fl=ipgs+1; const linhas=[];
  arqs.forEach((a,i)=>{const t=a.pend?`${a.item.d}  — PENDENTE`:`${a.item.d}  (${a.d.nome})`;linhas.push({n:i+1,txt:t,pend:a.pend,fls:a.pend?"":`${fl}-${fl+a.np-1}`});if(!a.pend)fl+=a.np;});
  const out=await PDFDocument.create(); const {doc:idx}=await pdfIndice(c,linhas,true); (await out.copyPages(idx,idx.getPageIndices())).forEach(p=>out.addPage(p));
  for(const a of arqs){if(a.src)(await out.copyPages(a.src,a.src.getPageIndices())).forEach(p=>out.addPage(p));}
  const f=await out.embedFont(StandardFonts.Helvetica),n=out.getPageCount();
  out.getPages().forEach((p,i)=>p.drawText(san(`Fls. ${i+1}/${n} — ${c.nome||""}`),{x:p.getWidth()-230,y:12,size:8,font:f,color:rgb(.3,.3,.3)}));
  baixar(new Blob([await out.save()],{type:"application/pdf"}),`dossie_${(c.nome||"caso").replace(/\W+/g,"_")}.pdf`);
  toast(`PDF gerado: ${n} folhas. Lembrete: se algum arquivo tinha assinatura digital, ela NÃO vale no PDF único — envie os originais (ZIP).`);}
  catch(e){toast("Falha ao montar o PDF único: "+e.message+" (algum PDF pode estar protegido/corrompido). Use o ZIP.");}}
async function gerarZip(c){
  const arqs=await coletar(c); const linhas=arqs.map((a,i)=>({n:i+1,txt:a.pend?`${a.item.d}  — PENDENTE`:`${a.item.d}  (${a.d.nome})`,pend:a.pend}));
  const {doc}=await pdfIndice(c,linhas,false); const files=[{name:"00_INDICE.pdf",data:new Uint8Array(await doc.save())}];
  arqs.forEach((a,i)=>{if(a.buf)files.push({name:`${String(i+1).padStart(2,"0")}_${a.d.nome.replace(/[^\w.\-]+/g,"_")}`,data:new Uint8Array(a.buf)});});
  baixar(zip(files),`protocolo_${(c.nome||"caso").replace(/\W+/g,"_")}.zip`);
  const falt=arqs.filter(a=>a.pend).length; toast(`ZIP gerado com ${files.length-1} arquivo(s)${falt?` — ${falt} item(ns) obrigatório(s) ainda PENDENTE(S), listados no índice`:""}.`);}
// ZIP (sem compressão)
const crcT=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
const crc32=b=>{let c=~0;for(let i=0;i<b.length;i++)c=crcT[(c^b[i])&255]^(c>>>8);return ~c>>>0;};
function zip(files){const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  for(const f of files){const nm=enc.encode(f.name),crc=crc32(f.data),sz=f.data.length;
    const lh=new DataView(new ArrayBuffer(30));lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(12,0x21,true);lh.setUint32(14,crc,true);lh.setUint32(18,sz,true);lh.setUint32(22,sz,true);lh.setUint16(26,nm.length,true);
    parts.push(lh,nm,f.data);
    const ch=new DataView(new ArrayBuffer(46));ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(14,0x21,true);ch.setUint32(16,crc,true);ch.setUint32(20,sz,true);ch.setUint32(24,sz,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
    cen.push(ch,nm);off+=30+nm.length+sz;}
  const cs=cen.reduce((s,x)=>s+(x.byteLength),0);const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,e],{type:"application/zip"});}

$("#abas").innerHTML=[["caso","1 Caso"],["docs","2 Documentos"],["analise","3 Análise"],["assinar","4 Assinaturas"],["dossie","5 Dossiê"]].map(([k,n])=>`<button data-aba="${k}">${n}</button>`).join("");
if(!S.atual&&S.casos[0])S.atual=S.casos[0].id; render();
