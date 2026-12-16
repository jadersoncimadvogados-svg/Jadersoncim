/* ===== IMPORTAR DOCUMENTOS E GERAR A TRANSAÇÃO (PGFN / massa falida) =====
   Tudo local: nenhum arquivo sai do navegador. Lê .docx, .xlsx, .csv, .txt, .json.
   PDF e imagens são apenas listados (não há leitura offline). */
const LIM_LER=30*1024*1024;
const MONRE=/-?\d{1,3}(?:\.\d{3})*,\d{2}/g,MONST=/^-?\d{1,3}(?:\.\d{3})*,\d{2}$/;
const nBR=s=>parseFloat(String(s).replace(/\./g,"").replace(",","."));
const nAny=s=>{if(typeof s==="number")return s;if(s==null)return null;s=String(s).trim().replace(/R\$\s*/,"");if(!s)return null;if(/^-?\d{1,3}(\.\d{3})*,\d+$/.test(s)||/^-?\d+,\d+$/.test(s))return nBR(s);const v=parseFloat(s.replace(/,/g,""));return isNaN(v)?null:v};
const monLast=s=>{const m=String(s).match(MONRE);return m?nBR(m[m.length-1]):null};
const sa=s=>String(s??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
const same=(a,b,t=0.05)=>a!=null&&b!=null&&Math.abs(a-b)<=t;
const colIdx=ref=>{let n=0;for(const ch of ref.replace(/\d/g,""))n=n*26+ch.charCodeAt(0)-64;return n-1};
const PAPEIS=[
 ["pedido_juizo",/autorizacao ao juizo/,"01","Pedido de autorização ao juízo da falência"],
 ["requerimento",/proposta de transacao individual/,"02","Requerimento (proposta) de transação individual"],
 ["qualificacao",/qualificacao da requerente/,"03","Qualificação, sócios e grupo econômico"],
 ["situacao",/exposicao da situacao econ/,"04","Situação econômico-financeira e capacidade de pagamento"],
 ["demonstracoes",/demonstracoes contabeis/,"05","Demonstrações contábeis"],
 ["fluxo_docx",/fluxo de caixa projetado/,"06","Fluxo de caixa projetado (documento)"],
 ["credores",/relacao de credores/,"07","Relação de credores"],
 ["bens",/relacao de bens/,"08","Relação de bens, direitos e garantias"],
 ["decl_vi",/pessoa interposta|inciso vi\b/,"09","Declaração do art. 50, VI (pessoa interposta)"],
 ["decl_vii",/alienacao de bens|inciso vii\b/,"10","Declaração do art. 50, VII (alienação de bens)"],
 ["decl_viii",/comunicacao de alienac|inciso viii\b/,"11","Declaração do art. 50, VIII (comunicação de alienações)"],
 ["processos_uniao",/processos e creditos contra a uniao/,"12","Processos e créditos contra a União"],
 ["certificacao",/certificacao de saldos/,"13","Certificação do contador (prejuízo fiscal e base negativa)"],
 ["inscricoes",/relacao das inscricoes/,"14","Relação das inscrições incluídas"]];
const EXTRAS_PGFN=[
 {desc:"Sentença de falência",re:/senten[cç]a/,re2:/fal[eê]ncia/,nome:/senten[cç]a/,sits:["falencia"]},
 {desc:"Decisão de deferimento do processamento da recuperação judicial e plano de recuperação (homologado)",re:/recupera[cç][aã]o judicial/,re2:/plano|deferi|homolog/,nome:/recuperacao|plano/,sits:["rj"]},
 {desc:"Classe da Capag e capacidade de pagamento emitidas no Regularize",re:/capag|capacidade de pagamento/,nome:/capag/,sits:["ativa"]},
 {desc:"Certidões e comprovantes de regularidade fiscal / DTE-e-CAC ativo (se a norma do órgão exigir)",re:/regularidade fiscal/,nome:/certidao|regularidade/,sits:["rj","ativa"]},
 {desc:"Termo de compromisso da administradora judicial",re:/termo de compromisso/,nome:/compromisso/,sits:["falencia"]},
 {desc:"Decisão do juízo que autorizou a transação",re:/autoriz/,re2:/transa[cç]/,nome:/autoriza|decis/,sits:["falencia","rj"]},
 {desc:"Decisão que autorizou a continuação das atividades (se a ECD registra operação após a quebra)",re:/continua[cç][aã]o/,re2:/atividade/,nome:/continua/,sits:["falencia"]},
 {desc:"Composição de cada inscrição (principal, multa, juros, encargo) emitida no Regularize",papel:"composicao",nome:/composi/},
 {desc:"Balanço e DRE especiais com data-base próxima ao protocolo",re:/balan[cç]o/,nome:/balanco|balancete/},
 {desc:"Laudo de avaliação dos bens (substitui a estimativa de 10%)",re:/laudo/,re2:/avalia/,nome:/laudo/,sits:["falencia"]},
 {desc:"Instrumento de compromisso do aporte de terceiros",re:/aporte/,re2:/compromisso|garantia|fian[cç]a/,nome:/aporte/,sits:["falencia"]}];
const extrasSit=sit=>EXTRAS_PGFN.filter(e=>!e.sits||e.sits.includes(sit));
function detectarExtra(e,arqs){for(const a of arqs){if(a.oculto)continue;if(e.papel&&a.papel===e.papel)return a.nomeCurto;if(a.papel&&a.papel!=="composicao")continue;
  if(e.nome&&e.nome.test(sa(a.nomeCurto)))return a.nomeCurto;if(a.linhas&&e.re){const t=sa(a.linhas.slice(0,60).join(" ")).slice(0,4000);if(e.re.test(t)&&(!e.re2||e.re2.test(t)))return a.nomeCurto}}return null}
const IMP={arqs:[],S:null,R:null};

/* ---------- leitores ---------- */
async function inflar(u8){const ds=new DecompressionStream("deflate-raw"),w=ds.writable.getWriter();w.write(u8);w.close();return new Uint8Array(await new Response(ds.readable).arrayBuffer())}
async function lerZip(buf){const u=new Uint8Array(buf),dv=new DataView(buf);let e=-1;
 for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break}}
 if(e<0)throw new Error("não é um arquivo .docx/.xlsx válido (zip não encontrado)");
 const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const m={};
 for(let k=0;k<n;k++){if(dv.getUint32(p,true)!==0x02014b50)break;
  const met=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true),nome=new TextDecoder().decode(u.subarray(p+46,p+46+nl));
  m[nome]={met,cs,lo};p+=46+nl+xl+cl}
 const get=async nome=>{const f=m[nome];if(!f)return null;const lh=f.lo,nl=dv.getUint16(lh+26,true),xl=dv.getUint16(lh+28,true),ini=lh+30+nl+xl,d=u.subarray(ini,ini+f.cs);return f.met===0?d:await inflar(d)};
 return{nomes:Object.keys(m),txt:async n=>{const b=await get(n);return b?new TextDecoder().decode(b):null}}}
const xmlDoc=s=>new DOMParser().parseFromString(s,"application/xml");
const WNS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
function txtParagrafo(p){let t="";const w=n=>{for(const c of n.childNodes){if(c.nodeType!==1)continue;const l=c.localName;if(l==="t")t+=c.textContent;else if(l==="tab")t+="\t";else if(l==="br"||l==="cr")t+="\n";else if(l==="delText"||l==="instrText")continue;else w(c)}};w(p);return t}
async function lerDocx(buf){const z=await lerZip(buf),doc=xmlDoc(await z.txt("word/document.xml")),body=doc.getElementsByTagNameNS(WNS,"body")[0],linhas=[],tabelas=[];
 const proc=el=>{for(const c of el.children){const l=c.localName;
  if(l==="p")linhas.push(txtParagrafo(c));
  else if(l==="tbl"){const rows=[];for(const tr of c.children){if(tr.localName!=="tr")continue;const cells=[];for(const tc of tr.children){if(tc.localName==="tc")cells.push([...tc.children].filter(x=>x.localName==="p").map(txtParagrafo).join(" ").trim())}rows.push(cells);linhas.push(cells.join("\t"))}tabelas.push(rows)}
  else if(l==="sdt"||l==="sdtContent")proc(c)}};
 proc(body);
 const cab=[];for(const n of z.nomes.filter(n=>/^word\/(header|footer)\d*\.xml$/.test(n))){cab.push([...xmlDoc(await z.txt(n)).getElementsByTagNameNS(WNS,"p")].map(txtParagrafo).join("\n"))}
 return{tipo:"docx",linhas,tabelas,cabecalho:cab.join("\n"),texto:linhas.join("\n")}}
async function lerXlsx(buf){const z=await lerZip(buf),ss=[],sst=await z.txt("xl/sharedStrings.xml");
 if(sst){for(const si of xmlDoc(sst).getElementsByTagName("si"))ss.push([...si.getElementsByTagName("t")].map(t=>t.textContent).join(""))}
 const wb=xmlDoc(await z.txt("xl/workbook.xml")),rel=xmlDoc(await z.txt("xl/_rels/workbook.xml.rels")),rm={};
 for(const r of rel.getElementsByTagName("Relationship"))rm[r.getAttribute("Id")]=r.getAttribute("Target");
 const abas=[];
 for(const s of wb.getElementsByTagName("sheet")){let alvo=rm[s.getAttribute("r:id")];if(!alvo)continue;alvo=alvo.startsWith("/")?alvo.slice(1):"xl/"+alvo;
  const sx=await z.txt(alvo);if(!sx)continue;const rows=[];
  for(const r of xmlDoc(sx).getElementsByTagName("row")){const lin=[];
   for(const c of r.getElementsByTagName("c")){const t=c.getAttribute("t"),v=c.getElementsByTagName("v")[0],is=c.getElementsByTagName("is")[0];let val=null;
    if(t==="s"&&v)val=ss[+v.textContent];else if(t==="inlineStr"&&is)val=[...is.getElementsByTagName("t")].map(x=>x.textContent).join("");else if(v)val=(t==="str"||t==="e")?v.textContent:(t==="b"?v.textContent==="1":parseFloat(v.textContent));
    lin[colIdx(c.getAttribute("r"))]=val}
   rows.push(lin)}
  abas.push({nome:s.getAttribute("name"),rows})}
 return{tipo:"xlsx",abas,texto:abas.map(a=>"## "+a.nome+"\n"+a.rows.map(r=>[...r].map(x=>x==null?"":x).join("\t")).join("\n")).join("\n")}}
function splitCsv(l){const d=[";","\t",","].map(x=>[x,l.split(x).length]).sort((a,b)=>b[1]-a[1])[0][0];const o=[];let cur="",q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===d&&!q){o.push(cur);cur=""}else cur+=ch}o.push(cur);return o}
async function lerPdf(buf){if(typeof pdfjsLib==="undefined")throw new Error("leitor de PDF indisponível");
 if(!lerPdf.url)lerPdf.url=URL.createObjectURL(new Blob([unb64(PDF_WORKER_B64)],{type:"text/javascript"}));pdfjsLib.GlobalWorkerOptions.workerSrc=lerPdf.url;
 const doc=await pdfjsLib.getDocument({data:new Uint8Array(buf.slice(0)),isEvalSupported:false}).promise,N=Math.min(doc.numPages,400),linhas=[];let chars=0;
 for(let pn=1;pn<=N;pn++){const pg=await doc.getPage(pn),tc=await pg.getTextContent(),its=tc.items.filter(i=>i.str!==undefined&&i.str!=="").map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width||0}));its.forEach(i=>chars+=i.s.length);
  its.sort((a,b)=>b.y-a.y||a.x-b.x);const grupos=[];for(const i of its){const g=grupos.find(g=>Math.abs(g.y-i.y)<=3);if(g)g.it.push(i);else grupos.push({y:i.y,it:[i]})}
  grupos.sort((a,b)=>b.y-a.y);for(const g of grupos){g.it.sort((a,b)=>a.x-b.x);let l="",fim=null;for(const i of g.it){if(fim!=null){const gap=i.x-fim;l+=gap>7?"\t":(gap>0.8?" ":"")}l+=i.s;fim=i.x+i.w}linhas.push(l.trim())}}
 const tabelas=[];let cur=[];for(const l of linhas){if(l.includes("\t"))cur.push(l.split("\t").map(x=>x.trim()));else{if(cur.length)tabelas.push(cur);cur=[]}}if(cur.length)tabelas.push(cur);
 return{tipo:"pdf",linhas,tabelas,cabecalho:"",texto:linhas.join("\n"),paginas:doc.numPages,semTexto:chars<20*Math.max(1,N),nota:doc.numPages+" pág."+(doc.numPages>N?" (lidas "+N+")":"")}}
function classificar(a){
 if(a.abas){const n=a.abas.map(x=>sa(x.nome));if(n.includes("premissas")&&n.some(x=>x.includes("fluxo")))return"fluxo_xlsx";
  return lerComposicao(a)?"composicao":null}
 if(a.linhas){const t12=sa(a.linhas.filter(x=>x.trim()).slice(0,14).join(" "));
  if(/demonstracao do resultado em \d{2}\/\d{2}\/\d{4}/.test(t12))return"dre";if(/\bbalancete\b/.test(t12)&&/periodo/.test(t12))return"balancete";if(/balanco encerrado em/.test(t12))return"balanco";
  const t=sa(a.linhas.filter(x=>x.trim()).slice(0,6).join(" ")),p=PAPEIS.find(p=>p[1].test(t));if(p)return p[0];
  const m=a.nomeCurto.match(/^(\d{1,2})[_\- ]/);if(m){const q=PAPEIS.find(p=>+p[2]===+m[1]);if(q)return q[0]}
  if(a.tipo!=="docx"&&lerComposicao(a))return"composicao"}
 return null}
async function lerArquivo(f){const a={nome:f.webkitRelativePath||f.name,nomeCurto:f.name,tam:f.size,ext:(f.name.split(".").pop()||"").toLowerCase(),status:"",papel:null};
 if(/^~\$/.test(f.name)||/^\.|^thumbs\.db$/i.test(f.name)){a.status="ignorado (arquivo temporário do Office/sistema)";a.oculto=true;return a}
 if(["jpg","jpeg","png","tif","tiff","gif","heic","zip","rar","mp4","mp3","eml","msg"].includes(a.ext)){a.status="só listado (imagem/arquivo ."+a.ext+" não é lido offline; anexe ao dossiê, aba Documentos)";return a}
 if(f.size>LIM_LER){a.status="ignorado ("+(f.size/1048576).toFixed(0)+" MB: grande demais para ler no navegador)";return a}
 try{const buf=await f.arrayBuffer();a.buf=buf;
  if(a.ext==="pdf"){const r=await lerPdf(buf);Object.assign(a,r);if(r.semTexto){a.status="PDF sem texto (digitalizado): não lido — OCR não existe offline; anexe ao dossiê";a.linhas=null}else a.status="lido"}
  else if(a.ext==="docx"){Object.assign(a,await lerDocx(buf));a.status="lido"}
  else if(a.ext==="xlsx"){Object.assign(a,await lerXlsx(buf));a.status="lido"}
  else if(["csv","txt","tsv","json","md"].includes(a.ext)){a.texto=new TextDecoder("utf-8").decode(buf);a.tipo=a.ext;a.linhas=a.texto.split(/\r?\n/);a.status="lido"}
  else a.status="ignorado (formato não suportado: ."+a.ext+"; salve como .docx/.xlsx)"}
 catch(e){a.status="erro ao ler: "+e.message}
 if(a.status==="lido")a.papel=classificar(a);
 return a}

/* ---------- extração ---------- */
const natNorm=s=>{s=sa(s);return/previd/.test(s)?"prev":/nao\s*trib/.test(s)?"nao":/trib/.test(s)?"trib":null};
const NATROT={prev:"Previdenciária",trib:"Tributária",nao:"Não tributária"};
const EXECRE=/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/;
function extrInscricoes(arqs){const insc=[],resumo={};
 const docs=arqs.filter(a=>a.tabelas&&a.papel==="inscricoes");const fonte=docs.length?docs:arqs.filter(a=>a.tabelas||a.linhas);
 for(const a of fonte)for(const t of a.tabelas)for(const r of t){const c=r.map(x=>x.trim());if(!c.length)continue;const ult=c[c.length-1];
  if(c.length>=5&&/^\d+$/.test(c[0])&&natNorm(c[2])&&MONST.test(ult)){
   const ex=c.slice(3,-1).join(" ").match(EXECRE);insc.push({n:+c[0],num:c[1],nat:natNorm(c[2]),data:c[3],exec:ex?ex[0]:null,valor:nBR(ult),arq:a.nomeCurto})}
  else if(c.length===3&&/^(previd|tribut|nao tribut|total)/.test(sa(c[0]))&&/^\d+$/.test(c[1])&&MONST.test(c[2])){const k=/^total/.test(sa(c[0]))?"total":natNorm(c[0]);resumo[k]={qtd:+c[1],valor:nBR(c[2])}}}
 if(!insc.length){const RX=/^\s*(\d{1,3})\s+(.+?)\s+(Previdenci[aá]ria|Tribut[aá]ria|N[aã]o Tribut[aá]ria)\s+(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(\d{1,3}(?:\.\d{3})*,\d{2})\s*$/i,RS=/^(Previdenci[aá]ria|Tribut[aá]ria|N[aã]o Tribut[aá]ria|Total)\s+(\d+)\s+(\d{1,3}(?:\.\d{3})*,\d{2})\s*$/i;
  for(const a of fonte)for(const l0 of a.linhas||[]){const l=l0.replace(/\t/g," ").replace(/\s+/g," "),m=l.match(RX);
   if(m){const ex=m[5].match(EXECRE);insc.push({n:+m[1],num:m[2],nat:natNorm(m[3]),data:m[4],exec:ex?ex[0]:null,valor:nBR(m[6]),arq:a.nomeCurto})}
   else{const r=l.match(RS);if(r)resumo[/^total/i.test(r[1])?"total":natNorm(r[1])]={qtd:+r[2],valor:nBR(r[3])}}}}
 return{insc,resumo}}
function linhaVal(a,re){if(!a||!a.linhas)return null;for(const l of a.linhas){if(re.test(sa(l))){const v=monLast(l);if(v!=null)return v}}return null}
function extrRequerimento(a){if(!a)return null;const tx=a.linhas.join(" ").replace(/\s+/g," "),X={};
 X.consolidado=linhaVal(a,/^valor consolidado das \d+ inscri/);X.principal=linhaVal(a,/^principal/);X.acrescimos=linhaVal(a,/^multa, juros e encargo/);
 X.desconto=linhaVal(a,/^\W*desconto: 100/);X.saldoPos=linhaVal(a,/^saldo apos o desconto/);X.pfbcn=linhaVal(a,/prejuizo fiscal e base negativa: 70/);X.dinheiro=linhaVal(a,/^saldo a pagar em dinheiro/);
 let m=tx.match(/R\$ ([\d.,]+) de cr[eé]ditos previdenci[aá]rios em at[eé] (\d+) parcelas mensais de R\$ ([\d.,]+)/);if(m){X.saldoPrev=nBR(m[1]);X.prazoPrev=+m[2];X.parcPrev=nBR(m[3])}
 m=tx.match(/R\$ ([\d.,]+) dos demais cr[eé]ditos em at[eé] (\d+) parcelas mensais de R\$ ([\d.,]+)/);if(m){X.saldoDem=nBR(m[1]);X.prazoDem=+m[2];X.parcDem=nBR(m[3])}
 m=tx.match(/Saldos de R\$ ([\d.,]+) de preju[ií]zo fiscal e R\$ ([\d.,]+) de base negativa/);if(m){X.pf=nBR(m[1]);X.bcn=nBR(m[2])}
 m=tx.match(/(\d+) inscri[cç][oõ]es relacionadas/);if(m)X.qtd=+m[1];
 m=tx.match(/falência decretada em (\d{2}\/\d{2}\/\d{4}) nos autos ([\d.\-]+)/);if(m){X.falenciaData=m[1];X.falenciaAutos=m[2]}
 return X}
function extrExecucoes(a){const r={};let total=null;if(!a||!(a.tabelas||a.linhas))return{ex:r,total};
for(const l of a.linhas||[]){const m=l.replace(/\t/g," ").replace(/\s+/g," ").match(/^(\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}) (\d+) (\d{1,3}(?:\.\d{3})*,\d{2})$/);if(m)r[m[1]]={qtd:+m[2],valor:nBR(m[3])};const t2=l.replace(/\t/g," ").replace(/\s+/g," ").match(/^total ajuizado (\d+) (\d{1,3}(?:\.\d{3})*,\d{2})$/i);if(t2)total={qtd:+t2[1],valor:nBR(t2[2])}}
 if(Object.keys(r).length)return{ex:r,total};
 for(const t of a.tabelas)for(const c of t){if(c.length===3&&EXECRE.test(c[0])&&/^\d+$/.test(c[1])&&MONST.test(c[2]))r[c[0].match(EXECRE)[0]]={qtd:+c[1],valor:nBR(c[2])};
  else if(c.length===3&&/^total ajuizado/.test(sa(c[0]))&&MONST.test(c[2]))total={qtd:+c[1],valor:nBR(c[2])}}
 return{ex:r,total}}
function valoresLinha(l){return(l.match(/\d{1,3}(?:\.\d{3})*,\d{2}/g)||[]).map(nBR)}
function extrCredores(a){const r=extrCredoresT(a);if(r||!a||!a.linhas)return r;for(const l of a.linhas){if(/pgfn/i.test(l)){const m=l.match(/(\d+)\s*inscri/i),v=valoresLinha(l)[0];if(m&&v!=null)return{qtd:+m[1],valor:v}}}return null}
function extrCredoresT(a){if(!a||!a.tabelas)return null;for(const t of a.tabelas)for(const c of t){const j=c.join(" ");if(/pgfn/i.test(j)){const m=j.match(/(\d+)\s*inscri/i),v=c.map(x=>MONST.test(x.trim())?nBR(x.trim()):null).filter(x=>x!=null)[0];if(m&&v!=null)return{qtd:+m[1],valor:v}}}return null}
function extrCertificacao(a){const r=extrCertificacaoT(a);if(r||!a||!a.linhas)return r;const X={};for(const l0 of a.linhas){const l=sa(l0),v=valoresLinha(l0);if(!v.length)continue;
 if(/^prejuizo fiscal/.test(l)){X.pf=v[0];X.pfCred=v[v.length-1]}else if(/^base de calculo negativa/.test(l)){X.bcn=v[0];X.bcnCred=v[v.length-1]}else if(/^utilizado na proposta/.test(l))X.usado=v[v.length-1];else if(/^total disponivel/.test(l))X.total=v[v.length-1]}
 return X.pf!=null?X:null}
function extrCertificacaoT(a){if(!a||!a.tabelas)return null;const X={};for(const t of a.tabelas)for(const c of t){const l=sa(c[0]||"");const v=c.map(x=>MONST.test(x.trim())?nBR(x.trim()):null).filter(x=>x!=null);
 if(/^prejuizo fiscal/.test(l)&&v.length){X.pf=v[0];X.pfCred=v[v.length-1]}else if(/^base de calculo negativa/.test(l)&&v.length){X.bcn=v[0];X.bcnCred=v[v.length-1]}else if(/^utilizado na proposta/.test(l)&&v.length)X.usado=v[v.length-1];else if(/^total disponivel/.test(l)&&v.length)X.total=v[v.length-1]}
 return X.pf!=null?X:null}
function extrSituacao(a){if(!a||!a.linhas)return null;const X={},g=re=>linhaVal(a,re);
 X.caixa=g(/^caixa\t/);X.bensTotal=g(/^total estimado dos bens/);X.aj=g(/remuneracao da administradora/);X.trab=g(/creditos trabalhistas/);X.extra=g(/creditos extraconcursais/);X.disponivel=g(/^disponivel para a classe/);X.saldoDinheiro=g(/^saldo da transacao a pagar/);X.aporte=g(/diferenca a cobrir com aporte/);
 const tx=a.linhas.join("\n");let m=tx.match(/Duplicatas a receber \((\d+)% de R\$ ([\d.,]+)\)/);if(m){X.duppct=+m[1]/100;X.dup=nBR(m[2])}
 m=tx.match(/Estoques, imobilizado e bens em comodato \((\d+)% de R\$ ([\d.,]+)\)/);if(m){X.benspct=+m[1]/100;X.bens=nBR(m[2])}
 m=tx.match(/\((\d+)% dos bens vendidos\)/);if(m)X.ajpct=+m[1]/100;return X}
/* ---------- demonstrações contábeis (DRE, balancete) e relação de débitos genérica ---------- */
const RXM=/\(?\d{1,3}(?:\.\d{3})*,\d{2}\)?[DC]?/g;
const toksM=l=>(String(l).match(RXM)||[]).map(t=>{const neg=t[0]==="(",n=nBR(t.replace(/[()DC]/g,""));return{v:neg?-n:n,dc:/[DC]$/.test(t)?t.slice(-1):null}});
const lbl=l=>sa(String(l).replace(RXM," ").replace(/\t/g," ")).replace(/^[\s\d]+/,"").replace(/[\s\d]+$/,"").replace(/\s+/g," ").trim();
const lblC=l=>{let t=sa(String(l).replace(RXM," ").replace(/\t/g," ")).replace(/n[º°o]\s/g," ").replace(/[0-9]+/g," ").replace(/\s+/g," ").trim();const w=t.split(" ");if(w.length%2===0&&w.length>1&&w.slice(0,w.length/2).join(" ")===w.slice(w.length/2).join(" "))t=w.slice(0,w.length/2).join(" ");return t};
function extrDRE(arqs){let best=null;
 for(const a of arqs){if(a.papel!=="dre"||!a.linhas)continue;const m=a.linhas.join(" ").match(/RESULTADO EM (\d{2})\/(\d{2})\/(\d{4})/i);if(!m)continue;const key=m[3]+m[2]+m[1];if(best&&best.key>=key)continue;
  const g=re=>{for(const l of a.linhas){if(re.test(lbl(l))){const v=toksM(l);if(v.length)return v[v.length-1].v}}return null};
  const X={key,arq:a.nomeCurto,data:`${m[1]}/${m[2]}/${m[3]}`,meses:+m[2]||12,rb:g(/^receitas? (comercial )?brutas?/),ded:g(/^\(-\) deducoes das receitas/),cmv:g(/^\(-\) custos mercadorias/),dv:g(/^despesas com vendas/),da:g(/^despesas administrativas/),dt:g(/^despesas tributarias/),outras:g(/^outras receitas e despesas operacionais/),df:g(/^despesas financeiras/),ircs:g(/^provisoes? ir\/cs/),res:g(/^\(=\) resultado do exercicio apos/)};
  if(X.rb!=null)best=X}
 return best}
function extrBalancete(arqs){let best=null;
 for(const a of arqs){if(a.papel!=="balancete"||!a.linhas)continue;const m=a.linhas.join(" ").match(/Per[ií]odo:?\s*\d{2}\/\d{2}\/\d{4}\s*-\s*(\d{2})\/(\d{2})\/(\d{4})/i);const key=m?m[3]+m[2]+m[1]:"0";if(best&&best.key>=key)continue;
  const contas=[];for(const l of a.linhas){const t=toksM(l);if(t.length>=4){const lb=lblC(l);if(lb)contas.push({lb,atual:t[t.length-1].v,ant:t[0].v})}}
  const c=(re,n=0)=>{const f=contas.filter(x=>re.test(x.lb));return f[n]?Math.abs(f[n].atual):null};
  best={key,arq:a.nomeCurto,data:m?`${m[1]}/${m[2]}/${m[3]}`:"",caixa:c(/^caixa e equivalentes de caixa/),clientes:c(/^clientes( nacionais)?$/),estoques:c(/^estoques$/),fornecedores:c(/^fornecedores$/),empCP:c(/^emprestimos$/),empLP:c(/^emprestimos e financiamentos/),parcFedCP:c(/^parcelamentos( federais)?$/,0),parcFedLP:c(/^parcelamentos( federais)?$/,1),parcEstCP:c(/^parcelamentos estaduais$/,0),parcEstLP:c(/^parcelamentos estaduais$/,1),obrigTrib:c(/^obrigacoes tributarias$/),obrigSoc:c(/^obrigacoes sociais$/),ativo:c(/^ativo$/),n:contas.length}}
 return best}
function extrCapag(arqs){const r={};for(const a of arqs){if(a.oculto||!a.linhas)continue;const t=a.linhas.join(" ").replace(/\s+/g," ");
  const m=t.match(/(?:capag|capacidade de pagamento)[^.;]{0,90}?classe\s*[:\-]?\s*([A-D])\b/i)||t.match(/classifica[cç][aã]o[^.;]{0,30}?[:\-]\s*([A-D])\b/i);if(m&&!r.classe){r.classe=m[1].toUpperCase();r.arq=a.nomeCurto}
  const v=t.match(/capag[^.;]{0,50}?(?:60|sessenta)[^.;]{0,30}?R?\$?\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i);if(v&&r.valor==null)r.valor=nBR(v[1])}
 return r.classe||r.valor!=null?r:null}
function extrDebitos(arqs){const items=[],comp={};
 const add=(num,trib,pr,mu,ju,en,arq)=>{const valor=r2(pr+mu+ju+en);if(!num||valor<=0)return;const nat=/previd|inss|patronal|cprb|sat\b|rat\b/.test(sa(trib))?"prev":"trib";items.push({n:items.length+1,num,nat,data:"",exec:null,valor,arq});comp[String(num).replace(/\D/g,"")||num]={principal:pr,multa:mu,juros:ju,enc:en}};
 for(const a of arqs){if(a.oculto||a.papel==="dre"||a.papel==="balancete"||a.papel==="balanco")continue;
  for(const t of (a.tabelas||[])){const hi=t.findIndex(r=>/principal/.test(sa(r.join(" ")))&&/multa|juros/.test(sa(r.join(" "))));if(hi<0)continue;const h=t[hi].map(sa);
   const ci=re=>h.findIndex(x=>re.test(x)),col={id:ci(/processo|inscri|debito|numero|n[ºo°]$/),tr:ci(/tributo|natureza|receita|descri/),pr:ci(/principal/),mu:ci(/multa/),ju:ci(/juros/),en:ci(/encargo/)};if(col.pr<0)continue;
   for(const r of t.slice(hi+1)){const g=i=>i>=0?(nAny(r[i])||0):0,id=String(r[col.id>=0?col.id:0]||"").trim();add(id,col.tr>=0?r[col.tr]:"",g(col.pr),g(col.mu),g(col.ju),g(col.en),a.nomeCurto)}}}
 return{items,comp}}
function parseCola(txt){const items=[],comp={},ign=[];if(!txt||!txt.trim())return{items,comp,ign};
 const ehNum=c=>/^-?(R\$\s*)?(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(c.replace(/\s/g,""))||/^-?\d+\.\d{1,2}$/.test(c);
 txt.split(/\r?\n/).forEach(ln=>{if(!ln.trim())return;const cel=ln.split(/;|\t|\s{2,}/).map(x=>x.trim()).filter(x=>x!==""),id=cel[0],num=[],tx=[];
  cel.slice(1).forEach(c=>{if(ehNum(c))num.push(nAny(c));else tx.push(c)});
  if(!id||!num.length||num.length===2){ign.push(ln.slice(0,70));return}
  let pr,mu,ju,en;if(num.length===1){pr=0;mu=0;ju=0;en=num[0]}else{[pr,mu,ju]=num;en=num.slice(3).reduce((a,b)=>a+b,0)}
  const valor=r2(pr+mu+ju+en);if(valor<=0){ign.push(ln.slice(0,70));return}
  const nat=/previd|inss|patronal|cprb/.test(sa(tx.join(" ")))?"prev":"trib";
  items.push({n:items.length+1,num:id,nat,data:"",exec:null,valor,arq:"(colado)",soTotal:num.length===1});if(num.length>1)comp[id.replace(/\D/g,"")||id]={principal:pr,multa:mu,juros:ju,enc:en}});
 return{items,comp,ign}}
function dataSerial(v){if(typeof v==="number"&&v>30000){const d=new Date(Date.UTC(1899,11,30)+v*864e5);return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")}
 if(typeof v==="string"){const m=v.match(/(\d{2})\/(\d{2})\/(\d{4})/);if(m)return m[3]+"-"+m[2]}return null}
function extrFluxoXlsx(a){if(!a||!a.abas)return null;const ab=a.abas.find(x=>/premissas/i.test(x.nome));if(!ab)return null;const X={};
 const M=[["inicio",/inicio das parcelas/],["caixa",/^caixa disponivel/],["mcaixa",/mes de entrada do caixa/],["dup",/^duplicatas a receber/],["duppct",/realizacao das duplicatas/],["mdup",/mes de recebimento/],["estoques",/^estoques/],["imob",/^imobilizado/],["benspct",/realizacao na venda/],["mvenda",/mes da venda/],["ajpct",/remuneracao do administrador/],["trab",/creditos trabalhistas/],["extra",/debitos extraconcursais/],["mextra",/meses para pagar/],["sobra",/parcela da sobra/],["saldoPrev",/saldo previdenciario/],["pprev",/prazo previdenciario/],["saldoDem",/saldo dos demais/],["pdem",/prazo dos demais/],["parcPrev",/^parcela previdenciaria/],["parcDem",/^parcela dos demais/]];
 for(const r of ab.rows){const lab=sa(r[0]||"");const m=M.find(([k,re])=>re.test(lab)&&X[k]==null);if(m)X[m[0]]=r[1]}
 X.inicio=dataSerial(X.inicio);
 const rs=a.abas.find(x=>/resumo/i.test(x.nome));if(rs){const t=rs.rows.find(r=>sa(r[0])==="total");if(t)X.resumo={entradas:t[2],extras:t[3],parcelas:t[4],amort:t[5],aporte:t[6]}}
 return X}
function lerComposicao(a){const rows=a.abas?a.abas.flatMap(x=>x.rows.map(r=>[...r])):(a.linhas||[]).map(splitCsv);let h=-1,col={};
 for(let i=0;i<Math.min(rows.length,60);i++){const r=rows[i].map(x=>sa(x));const ip=r.findIndex(x=>/principal/.test(x));if(ip>=0&&r.some(x=>/(multa|juros|encargo)/.test(x))){h=i;col={ins:r.findIndex(x=>/inscri|numero|^n[o°.]*$/.test(x)),pr:ip,mu:r.findIndex(x=>/multa/.test(x)),ju:r.findIndex(x=>/juros/.test(x)),en:r.findIndex(x=>/encargo/.test(x))};break}}
 if(h<0||col.ins<0)return null;const out={};
 for(const r of rows.slice(h+1)){const id=String(r[col.ins]??"").replace(/\D/g,"");if(id.length<6)continue;const g=i=>i>=0?(nAny(r[i])||0):0;out[id]={principal:g(col.pr),multa:g(col.mu),juros:g(col.ju),enc:g(col.en)}}
 return Object.keys(out).length?out:null}
function composicaoLinhas(arqs,insc){const keys=new Map();insc.forEach(x=>keys.set(String(x.num).replace(/\D/g,""),x));const out={},amostra=[];let arq="";
 for(const a of arqs){if(!a.linhas||a.status!=="lido"||(a.papel&&a.papel!=="composicao"))continue;
  for(const l of a.linhas){const vals=(l.match(MONRE)||[]).map(nBR);if(vals.length<3)continue;const dig=l.replace(MONRE,"").replace(/\d{2}\/\d{2}\/\d{4}/g,"").replace(/\D/g,"");let x=null;
   for(const [k,v] of keys){if(k.length>=9&&dig.includes(k)){x=v;break}}if(!x)continue;
   for(let i=0;i+4<=vals.length;i++){if(Math.abs(vals[i]+vals[i+1]+vals[i+2]+vals[i+3]-x.valor)<=0.05){out[String(x.num).replace(/\D/g,"")]={principal:vals[i],multa:vals[i+1],juros:vals[i+2],enc:vals[i+3]};if(amostra.length<3)amostra.push(x.num+": principal "+brl(vals[i])+", multa "+brl(vals[i+1])+", juros "+brl(vals[i+2])+", encargo "+brl(vals[i+3]));arq=a.nomeCurto;break}}}}
 return{comp:out,n:Object.keys(out).length,arq,amostra}}
function placeholders(a){if(!a.linhas||(a.tipo!=="docx"&&a.tipo!=="pdf"))return[];const out=[];for(const l of a.linhas){for(const m of l.matchAll(/\[[^\[\]\n]{4,}\]/g))out.push(m[0].length>130?m[0].slice(0,127)+"…]":m[0])}return[...new Set(out)]}
const pref=(arqs,papel)=>{const l=arqs.filter(a=>a.papel===papel&&a.status==="lido");return l.find(a=>a.tipo!=="pdf")||l[0]};
const unicos=arqs=>arqs.filter(a=>a.papel&&a.status==="lido"&&pref(arqs,a.papel)===a);
function identidade(arqs){for(const a of arqs){const t=(a.cabecalho||"")+"\n"+(a.linhas||[]).slice(0,40).join("\n");const m=t.match(/([^\n–]{3,90}?)\s+[–-]\s+CNPJ\s+(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);if(m)return{nome:m[1].trim(),cnpj:m[2]}}
 for(const a of arqs){const m=(a.texto||"").match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);if(m)return{nome:"",cnpj:m[0]}}return{nome:"",cnpj:""}}
function regimeSituacao(arqs){const q=pref(arqs,"qualificacao"),t=sa(arqs.map(a=>a.texto||"").join(" ").slice(0,200000));
 return{lucroReal:q?/regime de tributacao\W+lucro real/.test(sa(q.linhas.join(" "))):null,falencia:/massa falida|falencia decretada/.test(t),rj:/em recuperacao judicial|recuperanda|plano de recuperacao judicial|processamento da recuperacao/.test(t),pgfn:/portaria pgfn|procuradoria-geral da fazenda/.test(t),rfb:/portaria rfb|receita federal/.test(t)}}

/* ---------- cálculo ---------- */
const ymStr=(y,m)=>y+"-"+String(m).padStart(2,"0");
function fluxoMassa(S,corrigir){const F=S.fluxo,[y0,m0]=ym(F.inicio),sel=S.selic,ad=P.correcao.adicional_mes_pagamento;
 const venda=F.bens*F.benspct,aj=venda*F.ajpct;let sP=S.prev.base,sD=S.dem.base,cash=0;const rows=[],N=Math.max(S.prazoPrev,S.prazoDem,F.mvenda);
 for(let t=1;t<=N;t++){const[y,m]=addMeses(y0,m0,t-1);
  const ent=(t===F.mcaixa?F.caixa:0)+(t===F.mdup?F.dup*F.duppct:0)+(t===F.mvenda?venda:0);cash+=ent;
  const ext=t<=F.mextra?F.extra/F.mextra:0,ajm=t===F.mvenda?aj:0,trb=t===F.mvenda?F.trab:0,need=ext+ajm+trb,pg=Math.min(cash,need);cash-=pg;let ap=need-pg;
  const acc=corrigir?Math.pow(1+sel,t-1):1,fator=acc+(corrigir?ad:0);
  const bp=sP>0?(t===S.prazoPrev?sP:Math.min(S.prev.parcela,sP)):0,bd=sD>0?(t===S.prazoDem?sD:Math.min(S.dem.parcela,sD)):0;
  const pP=bp*fator,pD=bd*fator,entr=t===1?S.entradaTot:0,parc=pP+pD+entr;
  if(t>=F.mvenda){const u=Math.min(cash,parc);cash-=u;ap+=parc-u}else ap+=parc;
  sP-=bp;sD-=bd;let cashAm=0;
  if(t===F.mvenda&&F.sobra>0){const sob=cash*F.sobra,aP=Math.min(sob/acc,sP),cP=aP*acc,aD=Math.min((sob-cP)/acc,sD),cD=aD*acc;sP-=aP;sD-=aD;cashAm=cP+cD;cash-=cashAm}
  rows.push({t,mes:String(m).padStart(2,"0")+"/"+y,ano:Math.floor((t-1)/12)+1,entradas:ent,aj:ajm,trab:trb,ext,parcPrev:pP,parcDem:pD,entrada:entr,amort:cashAm,saldoPrev:sP*acc,saldoDem:sD*acc,aporte:ap,caixa:cash})}
 const tot=k=>rows.reduce((s,r)=>s+r[k],0);
 const anos=[];rows.forEach(r=>{let a=anos[r.ano-1];if(!a)a=anos[r.ano-1]={ano:r.ano,entradas:0,saidas:0,parcelas:0,amort:0,aporte:0,saldo:0};a.entradas+=r.entradas;a.saidas+=r.aj+r.trab+r.ext;a.parcelas+=r.parcPrev+r.parcDem+r.entrada;a.amort+=r.amort;a.aporte+=r.aporte;a.saldo=r.saldoPrev+r.saldoDem});
 const parado=rows.filter(r=>r.t<F.mvenda&&r.caixa>0&&(r.parcPrev+r.parcDem)>0);
 return{rows,anos,tot:{entradas:tot("entradas"),extras:tot("aj")+tot("trab")+tot("ext"),parcelas:tot("parcPrev")+tot("parcDem")+tot("entrada"),amort:tot("amort"),aporte:tot("aporte")},caixaParado:parado.length?Math.max(...parado.map(r=>r.caixa)):0,mesesParado:parado.length,disponivel:venda+F.caixa+F.dup*F.duppct-aj-F.trab-F.extra}}
function gerarMassa(S){
 const falida=S.sit==="falencia",irr=S.sit!=="ativa";
 const T=r2(sum(S.insc,x=>x.valor)),porNat={prev:0,trib:0,nao:0};S.pctPrincipal=T?S.principal/T:0;S.insc.forEach(x=>porNat[x.nat]+=x.valor);
 // composição: oficial (arquivo do Regularize) ou estimada por percentual
 let comp=S.composicao||null,casadas=0,divComp=0;
 const prin={},acr={};["prev","trib","nao"].forEach(k=>{prin[k]=0;acr[k]=0});
 S.insc.forEach(x=>{const id=String(x.num).replace(/\D/g,""),k=comp&&comp[id];
  if(k){casadas++;const tt=k.principal+k.multa+k.juros+k.enc;if(Math.abs(tt-x.valor)>0.05)divComp++;prin[x.nat]+=k.principal;acr[x.nat]+=x.valor-k.principal}
  else{const p=x.valor*S.pctPrincipal;prin[x.nat]+=p;acr[x.nat]+=x.valor-p}});
 const oficial=!!comp&&casadas===S.insc.length&&divComp===0;
 const deb=["prev","trib","nao"].filter(k=>porNat[k]>0).map(k=>({processo:NATROT[k]+" — "+S.insc.filter(x=>x.nat===k).length+(S.orgao==="RFB"?" processo(s)/débito(s) em contencioso administrativo":" inscrição(ões) em dívida ativa"),tributo:NATROT[k],fase:S.orgao==="RFB"?"Contencioso administrativo":"Dívida ativa",orgao:S.orgao||"PGFN",principal:r2(prin[k]),multa:0,juros:r2(acr[k]),encargos:0,deposito:0,previdenciario:k==="prev",contencioso_ativo:true,exigibilidade_suspensa:true,composicao_estimada:!oficial}));
 const acrT=r2(sum(deb,d=>d.juros)),usarPf=(S.pf||0)+(S.bcn||0)>0,sitC={falencia:"falencia",rj:"recuperacao_judicial",ativa:"ativa"}[S.sit];
 const c={contribuinte:{razao_social:S.nome,cnpj_cpf:S.cnpj,situacao:sitC,regime:S.regime||"lucro_real",tipo:S.tipo||"demais",dte_ativo:!!S.dte,regularidade_rfb_pgfn:!!S.regf},debitos:deb,capag:irr?{classe:"D"}:{classe:S.classe||undefined,capag_60m:S.capag||0},pf_bcn:{usar:usarPf,prejuizo_fiscal_proprio:S.pf,base_negativa_proprio:S.bcn},proposta:{entrada_pct:S.entradaPct,prazo_meses:S.prazoPrev,usar_pf_bcn:usarPf,data_protocolo_prevista:S.dataProt,desconto_pedido:acrT}};
 const ref=refData(c),op0={capag:irr?0:S.capag,classe:irr?"D":(S.classe||"A"),usarPf,entrada:S.entradaPct,prazo:S.prazoPrev,rotulo:"PGFN / "+(falida?"massa falida":irr?"recuperação judicial":"empresa ativa")};
 const dmax=simular(c,ref,{...op0,desconto:acrT}).desconto_max,descEscolhido=S.descPedido>0?S.descPedido:dmax;c.proposta.desconto_pedido=descEscolhido;
 const s=simular(c,ref,{...op0,desconto:descEscolhido});
 const sh=T?porNat.prev/T:0,cashPrev=r2(s.cash*sh),cashDem=r2(s.cash-cashPrev),ep=S.entradaPct;
 S.prev={saldo:cashPrev,entrada:r2(cashPrev*ep),base:r2(cashPrev-cashPrev*ep)};S.prev.parcela=r2(S.prev.base/S.prazoPrev);
 S.dem={saldo:cashDem,entrada:r2(cashDem*ep),base:r2(cashDem-cashDem*ep)};S.dem.parcela=r2(S.dem.base/S.prazoDem);S.entradaTot=r2(S.prev.entrada+S.dem.entrada);
 let A=null,B=null,OP=null;
 if(falida){A=fluxoMassa(S,false);B=fluxoMassa(S,true)}
 else{const o=S.op,k=P.correcao,pp=plano(S.prev.saldo,ep,S.prazoPrev,S.selic,k.adicional_mes_pagamento),pd=plano(S.dem.saldo,ep,S.prazoDem,S.selic,k.adicional_mes_pagamento),n=Math.max(pp.n,pd.n);
  const parcelas=[];for(let i=0;i<n;i++)parcelas.push({valor:r2((pp.parcelas[i]?pp.parcelas[i].valor:0)+(pd.parcelas[i]?pd.parcelas[i].valor:0))});
  const pl={entrada:r2(pp.entrada+pd.entrada),parcelas,n,total:r2(pp.total+pd.total)};
  c.fluxo={inicio:S.fluxo.inicio,receita_mensal_inicial:o.receita,deducoes_pct:o.ded,custos_variaveis_pct:o.cv,despesas_fixas_mensais:o.fix,imposto_lucro_pct:o.imp,capex_mensal:o.capex,crescimento_receita_anual:o.cresc,caixa_inicial:o.cx,caixa_minimo:o.cxmin,servico_outras_dividas_mensal:o.serv};
  c.proposta.inicio_pagamento=S.fluxo.inicio;
  const [y0,m0]=ym(S.fluxo.inicio),sai={},put=(k,v)=>{if(!v)return;const [yy,mm]=addMeses(y0,m0,k),ms=ymStr(yy,mm);sai[ms]=(sai[ms]||0)+v};
  for(let k=0;k<12;k++)put(k,o.cp/12);for(let k=12;k<60;k++)put(k,o.lp/48);
  c.fluxo.outras_saidas=Object.entries(sai).map(([mes,valor])=>({mes,valor:r2(valor)}));
  OP=o.receita>0?{pl,...projetar(c,pl)}:{pl,semDados:true}}
 return{T,porNat,deb,c,s,ref,sh,A,B,OP,oficial,casadas,divComp,acrT,dmax}}

/* ---------- conferência, regras, pendências ---------- */
function montarAnalise(S,R,X){
 const rows=[],cmp=(item,prog,doc,fonte)=>rows.push({item,prog,doc,fonte,st:doc==null?"—":same(prog,doc)?"OK":"DIVERGE"}),cnt=(item,prog,doc,fonte)=>rows.push({item,prog:String(prog),doc:doc==null?null:String(doc),fonte,st:doc==null?"—":prog===doc?"OK":"DIVERGE",txt:true});
 const rs=X.insc.resumo,req=X.req||{},cert=X.cert,sit=X.sit,fx=X.fx,exe=X.exe,cr=X.cred;
 if(rs.total){cmp("Total das inscrições (soma das linhas × quadro-resumo da relação)",R.T,rs.total.valor,"doc. 14");cnt("Nº de inscrições (linhas × quadro-resumo)",S.insc.length,rs.total.qtd,"doc. 14")}
 ["prev","trib","nao"].forEach(k=>{if(rs[k])cmp("Total "+NATROT[k].toLowerCase()+" (soma × quadro-resumo)",R.porNat[k],rs[k].valor,"doc. 14")});
 if(req.consolidado!=null)cmp("Valor consolidado (soma das inscrições × requerimento)",R.T,req.consolidado,"doc. 02");
 if(req.qtd!=null)cnt("Nº de inscrições (relação × requerimento)",S.insc.length,req.qtd,"doc. 02");
 if(req.principal!=null)cmp("Principal"+(R.oficial?"":" (estimado) — programa × requerimento"),r2(sum(R.deb,d=>d.principal)),req.principal,"doc. 02");
 if(req.acrescimos!=null)cmp("Multa, juros e encargo legal",R.acrT,req.acrescimos,"doc. 02");
 if(req.desconto!=null)cmp("Desconto",R.s.desconto,req.desconto,"doc. 02");
 if(req.saldoPos!=null)cmp("Saldo após o desconto",R.s.saldo1,req.saldoPos,"doc. 02");
 if(req.pfbcn!=null)cmp("PF/BCN utilizado",R.s.pf_total,req.pfbcn,"doc. 02");
 if(cert&&cert.usado!=null)cmp("PF/BCN utilizado (programa × certificação)",R.s.pf_total,cert.usado,"doc. 13");
 if(req.dinheiro!=null)cmp("Saldo a pagar em dinheiro",R.s.cash,req.dinheiro,"doc. 02");
 if(req.saldoPrev!=null)cmp("Saldo previdenciário em dinheiro",S.prev.saldo,req.saldoPrev,"doc. 02");
 if(req.parcPrev!=null)cmp("Parcela previdenciária ("+S.prazoPrev+"x)",S.prev.parcela,req.parcPrev,"doc. 02");
 if(req.saldoDem!=null)cmp("Saldo dos demais créditos em dinheiro",S.dem.saldo,req.saldoDem,"doc. 02");
 if(req.parcDem!=null)cmp("Parcela dos demais créditos ("+S.prazoDem+"x)",S.dem.parcela,req.parcDem,"doc. 02");
 if(req.pf!=null)cmp("Saldo de prejuízo fiscal (requerimento × certificação do contador)",req.pf,cert?cert.pf:null,"docs. 02 e 13");
 if(req.bcn!=null)cmp("Saldo de base negativa da CSLL (requerimento × certificação)",req.bcn,cert?cert.bcn:null,"docs. 02 e 13");
 if(cert&&R.s.usos.length){const u=R.s.usos.find(x=>/fiscal/i.test(x.nome));if(u&&cert.pfCred!=null)cmp("Crédito do prejuízo fiscal (saldo × 25%)",u.credito,cert.pfCred,"doc. 13")}
 if(sit&&R.A){if(sit.bensTotal!=null)cmp("Total estimado dos bens (programa × situação econômica)",r2(R.A.tot.entradas),sit.bensTotal,"doc. 04");
  if(sit.disponivel!=null)cmp("Disponível para a classe tributária",r2(R.A.disponivel),sit.disponivel,"doc. 04");
  if(sit.saldoDinheiro!=null)cmp("Saldo a pagar em dinheiro (programa × situação econômica)",R.s.cash,sit.saldoDinheiro,"doc. 04");
  if(sit.aporte!=null)cmp("Aporte de terceiros (fluxo × situação econômica)",r2(R.A.tot.aporte),sit.aporte,"doc. 04")}
 if(fx&&fx.resumo&&R.A){const q=fx.resumo;cmp("Fluxo: parcelas da transação (programa × planilha 06)",r2(R.A.tot.parcelas),q.parcelas,"planilha 06");cmp("Fluxo: amortização extraordinária",r2(R.A.tot.amort),q.amort,"planilha 06");cmp("Fluxo: aporte de terceiros",r2(R.A.tot.aporte),q.aporte,"planilha 06");cmp("Fluxo: entradas da massa",r2(R.A.tot.entradas),q.entradas,"planilha 06")}
 if(exe&&Object.keys(exe.ex).length){const g={};S.insc.forEach(x=>{if(x.exec){g[x.exec]=g[x.exec]||{qtd:0,valor:0};g[x.exec].qtd++;g[x.exec].valor+=x.valor}});
  Object.entries(exe.ex).forEach(([k,v])=>{const p=g[k];rows.push({item:"Execução fiscal "+k+" (inscrições / valor)",prog:p?p.qtd+" / "+brl(p.valor):"não consta na relação",doc:v.qtd+" / "+brl(v.valor),fonte:"docs. 14 × 12",st:p&&p.qtd===v.qtd&&same(p.valor,v.valor)?"OK":"DIVERGE",dec:false,txt:true})});
  Object.keys(g).filter(k=>!exe.ex[k]).forEach(k=>rows.push({item:"Execução fiscal "+k,prog:g[k].qtd+" / "+brl(g[k].valor),doc:"não consta no doc. 12",fonte:"docs. 14 × 12",st:"DIVERGE",dec:false,txt:true}));
  if(exe.total){const aj=S.insc.filter(x=>x.exec);cmp("Total ajuizado (soma das execuções × doc. 12)",r2(sum(aj,x=>x.valor)),exe.total.valor,"docs. 14 × 12");rows.push({item:"Qtd. ajuizada (relação × doc. 12)",prog:String(aj.length),doc:String(exe.total.qtd),fonte:"docs. 14 × 12",st:aj.length===exe.total.qtd?"OK":"DIVERGE",txt:true})}}
 if(cr){rows.push({item:"Relação de credores: inscrições da PGFN (qtd.) × proposta",prog:String(S.insc.length),doc:String(cr.qtd),fonte:"docs. 14 × 07",st:cr.qtd===S.insc.length?"OK":"DIVERGE",txt:true});cmp("Relação de credores: valor da PGFN × proposta",R.T,cr.valor,"docs. 14 × 07")}
 return rows}
function regrasRFB(S,R){try{const keep=["contencioso","faixa","dte","rescisao","regularidade","contumaz","multa_penal","simples","pfbcn_mudanca","pfbcn_sucessora","pfbcn_regime","pfbcn_excepcional"];
  return triar(R.c).regras.filter(r=>keep.includes(r.id)).map(r=>({titulo:"RFB — "+r.titulo,status:r.status,detalhe:r.detalhe,base:r.base}))}catch(e){return[{titulo:"RFB — triagem",status:ALERTA,detalhe:"Não consegui executar a triagem da Receita: "+e.message,base:""}]}}
function regrasMassa(S,R,X,rows){const out=[],add=(t,st,d,b)=>out.push({titulo:t,status:st,detalhe:d,base:b}),s=R.s,pm=P.prazo_max_meses;
 const mod=modalidade(R.c)[0];
 if(S.sit==="falencia")add("Modalidade",INFO,"Massa falida: transação individual, qualquer valor (contribuinte irrecuperável).","Portaria PGFN 6.757/2022, art. 25 (irrecuperável: falido, recuperação judicial etc.) — confira o texto vigente; seus documentos citam arts. 46, II, 49 e 50");
 else if(S.sit==="rj")add("Modalidade",INFO,"Recuperação judicial: transação individual, qualquer valor (contribuinte irrecuperável).","Portaria PGFN 6.757/2022, art. 25 — confira o texto vigente");
 else add("Modalidade",mod==="individual"?OK:ALERTA,mod==="individual"?`Total de ${brl(R.T)}: faixa de proposta individual.`:`Total de ${brl(R.T)}: abaixo da faixa de proposta individual (${mod==="simplificada"?"só transação individual simplificada":"só adesão a edital"}). Empresa ativa só faz proposta individual se o valor consolidado atingir o piso da norma.`,"Faixas do programa v"+P.versao+" (R$ 1 mi / R$ 10 mi) — valores NÃO conferidos com o texto vigente da Portaria PGFN 6.757/2022; confirme antes de protocolar");
 if(S.sit==="ativa"){const cl=S.classe;
  add("Classe da Capag",!cl?BLOQ:["A","B"].includes(cl)?ALERTA:OK,!cl?"Informe a classe oficial (A–D) do Regularize. Sem ela não há como definir o desconto.":["A","B"].includes(cl)?`Classe ${cl}: sem desconto; só prazo (até 60 meses). O desconto acima é zero e não deve ser pedido.`:`Classe ${cl}: desconto possível dentro do teto.`,"Portaria PGFN 6.757/2022, arts. 19 a 26; Lei 13.988/2020, art. 11");
  if(["A","B"].includes(cl)&&S.prazoDem>60)add("Prazo máximo na classe A/B",BLOQ,`Prazo informado ${S.prazoDem} meses; classe ${cl} paga em até 60 meses sem desconto.`,"Lei 13.988/2020, art. 11, I");
  if(S.pf+S.bcn>0&&S.regime!=="lucro_real")add("PF/BCN fora do lucro real",ALERTA,"O programa calcula o uso de PF/BCN, mas empresa fora do lucro real só usa saldo cedido por empresa do grupo no lucro real. Revise.","Portaria 555, arts. 20 a 26 / norma da PGFN")}
 add("Desconto só sobre multa, juros e encargos",OK,"O principal permanece integral ("+brl(r2(sum(R.deb,d=>d.principal)))+").","Lei 13.988/2020, art. 11, I");
 add("Desconto dentro do teto de "+pct(s.teto_pct,0),s.excede?BLOQ:OK,`Desconto ${brl(s.desconto)} = ${s.desc_pct.toFixed(1).replace(".",",")}% do total; máximo permitido ${brl(s.desconto_max)}.`,"Lei 13.988/2020, art. 11, §2º, I");
 add("Prazo previdenciário",S.prazoPrev>pm.previdenciario?BLOQ:OK,`${S.prazoPrev} meses (máximo ${pm.previdenciario}).`,"CF, art. 195, §11");
 add("Prazo dos demais créditos",S.prazoDem>(["PF","MEI","ME","EPP","SANTA_CASA","COOPERATIVA","OSC","ENSINO"].includes(S.tipo)?pm.art8:pm.padrao)?BLOQ:OK,`${S.prazoDem} meses (máximo ${["PF","MEI","ME","EPP","SANTA_CASA","COOPERATIVA","OSC","ENSINO"].includes(S.tipo)?pm.art8:pm.padrao}).`,"Lei 13.988/2020, art. 11, §2º");
 add("PF/BCN até "+pct(P.pf_bcn.limite_pct_saldo,0)+" do saldo após o desconto",s.pf_total>s.pf_limite+0.01?BLOQ:OK,`Usado ${brl(s.pf_total)} de limite ${brl(s.pf_limite)}; crédito disponível ${brl(sum(s.usos.length?s.usos:[],u=>u.credito))}.`,"Lei 13.988/2020, art. 11, IV");
 if(s.rej.length)s.rej.forEach(r=>add("PF/BCN desconsiderado",ALERTA,r,"Portaria — PF/BCN"));
 if(X.cert&&X.cert.total!=null&&s.pf_total>X.cert.total+0.01)add("Crédito certificado insuficiente",BLOQ,`Usado ${brl(s.pf_total)} > total certificado ${brl(X.cert.total)}.`,"doc. 13");
 add("Composição das inscrições",R.oficial?OK:ALERTA,(S.compNota||"")+(R.oficial?"Composição oficial (principal, multa, juros, encargo) importada para todas as inscrições: valores calculados sobre o oficial; o campo de principal estimado é ignorado.":(R.casadas?`Composição importada cobre só ${R.casadas} de ${S.insc.length} inscrições${R.divComp?` e ${R.divComp} linha(s) não somam o valor da inscrição`:""}: as demais usam principal ESTIMADO. `:"")+`Principal ESTIMADO em ${pct(S.pctPrincipal)} do total. Todos os números abaixo mudam quando vier a composição oficial do Regularize.`),"Portaria PGFN — relação das inscrições");
 if(R.OP&&!R.OP.semDados){const m=R.OP.m;add("Fluxo de caixa operacional comporta as parcelas",m.viavel?OK:BLOQ,m.viavel?`Caixa mínimo projetado ${brl(m.caixa_min)} (${m.mes_min}); cobertura mínima das parcelas ${m.cob_min==null?"—":m.cob_min.toFixed(2).replace(".",",")}x.`:`Caixa fica abaixo do mínimo exigido (${brl(m.caixa_exigido)}) em ${m.meses_abaixo} mês(es), a partir de ${m.primeiro_abaixo}. Mínimo projetado ${brl(m.caixa_min)} em ${m.mes_min}: a empresa não sustenta o plano; aumente o prazo, reduza a entrada ou revise as premissas.`,"Premissas informadas por você (fluxo operacional)")}
 if(S.orgao==="RFB"){const i=out.findIndex(r=>r.titulo==="Modalidade");if(i>=0)out.splice(i,1);out.splice(0,0,...regrasRFB(S,R))}
 return out}
function pontosCegos(S,R,X,rows){const av=[],A=R.A,B=R.B,F=S.fluxo;
 if(!A){av.push(`Total de ${brl(R.T)} em ${S.insc.length} inscrições. Os números são a SIMULAÇÃO pelas regras do programa; o desconto efetivo depende do aceite do órgão, e a classe/valor da Capag vêm do Regularize, não do programa.`);
  if(S.sit==="ativa")av.push(`Empresa ativa: sem a condição de "irrecuperável", o desconto só existe nas classes C e D e é limitado a ${pct(R.s.teto_pct,0)} do total e aos acréscimos. Se a classe oficial for A ou B, a transação só dá prazo (e confessa a dívida): avalie se compensa em vez de discutir a cobrança.`);
  if(S.sit==="rj")av.push(`Recuperação judicial: a transação não substitui o plano. Verifique se o plano homologado e o quadro de credores comportam o pagamento, se há necessidade de autorização do juízo e se um eventual convolação em falência rescinde o acordo.`);
  if(!R.OP||R.OP.semDados)av.push(`O fluxo de caixa operacional não foi informado (receita mensal = 0): não há prova de que a empresa paga as parcelas. Preencha o bloco "Fluxo operacional" das premissas.`);
  else if(!R.OP.m.viavel)av.push(`O fluxo operacional informado NÃO sustenta as parcelas (caixa abaixo do mínimo em ${R.OP.m.meses_abaixo} mês(es)). Proposta inviável como está.`);
  if(X.bal&&X.bal.obrigTrib>0)av.push(`O balancete de ${X.bal.data} registra ${brl(X.bal.obrigTrib)} em obrigações tributárias a recolher no passivo circulante (ICMS, Simples Nacional, PIS/COFINS, IRPJ/CSLL etc.). Se estiverem vencidas e fora de parcelamento, são débitos novos que a transação não cobre: a regularidade fiscal exigida pode ficar comprometida e o fluxo precisa pagá-los (o programa não os incluiu no fluxo).`);
  if(X.bal&&(X.bal.empCP||X.bal.empLP||X.bal.parcFedCP||X.bal.parcEstCP||X.bal.parcEstLP))av.push(`Dívidas fora da transação (empréstimos e parcelamentos do balancete) foram lançadas no fluxo com cronograma ESTIMADO (curto prazo em 12 meses, longo prazo nos 48 meses seguintes). Troque pelo cronograma dos contratos.`);
  if(R.OP&&!R.OP.semDados){const o=R.OP,k=o.m.off,fc=sum(o.rows.slice(k,k+o.pl.n),r=>r.fco);if(fc<sum(o.pl.parcelas,x=>x.valor)+o.pl.entrada)av.push(`Nos ${o.pl.n} meses do plano a operação gera ${brl(r2(fc))} de fluxo operacional (após dívidas fora da transação), menos que as parcelas (${brl(r2(sum(o.pl.parcelas,x=>x.valor)+o.pl.entrada))}). O plano só fecha consumindo o caixa inicial de ${brl(S.op.cx)}; se esse caixa for comprometido para outro fim, a empresa não paga.`)}
  if(X.dre&&X.dre.res!=null&&X.dre.res<0)av.push(`A DRE de ${X.dre.data} mostra prejuízo de ${brl(Math.abs(X.dre.res))}. A Fazenda tende a questionar parcelas que dependem de lucro que a empresa não vem gerando.`);
  if(S.pf+S.bcn>0)av.push(`PF/BCN: uso de ${brl(R.s.pf_total)} baixa saldo de prejuízo fiscal e base negativa; exige certificação do contador e controle no e-Lalur/e-Lacs.`);
  av.push(`Transacionar é confissão irrevogável das ${S.insc.length} inscrições: abre-se mão de discutir prescrição, nulidades e a composição. Confirme que nenhuma inscrição incluída está prescrita ou paga.`);
  av.push(`Os parâmetros (tetos, prazos, percentuais, faixas) vêm da tabela do programa v${P.versao} e foram transcritos da norma sem conferência oficial: registre a conferência na aba Parâmetros antes de protocolar.`);
  const cr=X.cred;if(cr&&(cr.qtd!==S.insc.length||!same(cr.valor,R.T)))av.push(`A relação de credores lista ${cr.qtd} inscrições da PGFN (${brl(cr.valor)}), mas a proposta inclui ${S.insc.length} (${brl(R.T)}).`);
  return av}
 av.push(`Sua planilha 06 NÃO corrige as parcelas pela Selic. Se o termo corrigir as parcelas (confirme na norma e no termo; não tenho certeza de como será aplicado), com Selic de ${pct(S.selic)} a.m. + ${pct(P.correcao.adicional_mes_pagamento,0)} no mês de pagamento (premissa a atualizar), o aporte necessário sobe de ${brl(r2(A.tot.aporte))} para cerca de ${brl(r2(B.tot.aporte))} (diferença ${brl(r2(B.tot.aporte-A.tot.aporte))}). O aporte prometido ao juízo precisa cobrir esse custo, ou a massa inadimple e a transação é rescindida.`);
 if(A.mesesParado>0)av.push(`Nos meses anteriores à venda, ${brl(r2(A.caixaParado))} de caixa da massa ficam parados enquanto as parcelas são pagas com aporte de terceiros (${A.mesesParado} mês(es)). Usar esse caixa reduziria o aporte, mas deixaria a massa sem reserva para os extraconcursais.`);
 av.push(`Toda a estimativa de bens usa realização de ${pct(F.benspct,0)} dos valores contábeis (estoques ${brl(F.bens)}). Se o laudo de avaliação vier diferente, a amortização da venda (hoje ${brl(r2(A.tot.amort))}) e o aporte mudam; a sobra é só ${pct(F.sobra,0)} da venda depois de pagar administrador e trabalhistas.`);
 if(!S.fonteAporte.trim())av.push(`Aporte de terceiros de ${brl(r2(A.tot.aporte))} SEM fonte nem instrumento de compromisso. Sem isso, o plano não tem lastro: a PGFN tende a indeferir ou a massa não cumpre.`);
 const cr=X.cred;if(cr&&(cr.qtd!==S.insc.length||!same(cr.valor,R.T)))av.push(`A relação de credores lista ${cr.qtd} inscrições da PGFN (${brl(cr.valor)}), mas a proposta inclui ${S.insc.length} (${brl(R.T)}): ${cr.qtd-S.insc.length} inscrição(ões) / ${brl(r2(cr.valor-R.T))} fora da proposta. Defina e justifique as que ficam de fora (prescrição, pagamento etc.) ou a transação é parcial.`);
 if(R.s.pf_total>0)av.push(`Uso de PF/BCN de ${brl(R.s.pf_total)} consome ${brl(R.s.usos.reduce((a,u)=>a+u.base_consumida,0))} de base de prejuízo; o saldo remanescente do prejuízo fiscal e da base negativa será baixado. O contador deve conciliar e-Lalur/e-Lacs, e a certificação precisa explicar por que os dois saldos são idênticos (R$ ${(S.pf).toLocaleString("pt-BR",{minimumFractionDigits:2})}).`);
 av.push(`Transacionar é confissão irrevogável das ${S.insc.length} inscrições: a massa abre mão de discutir prescrição, nulidades e a própria composição. Antes de assinar, confirme que nenhuma inscrição incluída está prescrita ou paga (confira FGTS e execuções fiscais).`);
 av.push(`Os parâmetros (tetos, prazos, percentuais) vêm da tabela do programa v${P.versao} e foram transcritos da norma sem conferência oficial: registre a conferência na aba Parâmetros antes de protocolar.`);
 return av}
function checklistMassa(arqs,sit){const papeis=new Set(arqs.filter(a=>a.papel&&a.status==="lido").map(a=>a.papel));
 const L=PAPEIS.filter(p=>!(sit==="ativa"&&p[0]==="pedido_juizo")).map(p=>({num:p[2],desc:p[0]==="pedido_juizo"&&sit==="rj"?"Pedido de autorização ao juízo da recuperação judicial":p[3],ok:papeis.has(p[0])}));
 if(sit==="falencia")L.push({num:"06b",desc:"Fluxo de caixa projetado (planilha .xlsx)",ok:papeis.has("fluxo_xlsx")});return L}
function pendenciasMassa(S,R,X,regras,rows,arqs){const p=[];
 regras.filter(r=>r.status===BLOQ).forEach(r=>p.push(`BLOQUEIO — ${r.titulo}: ${r.detalhe}`));
 rows.filter(r=>r.st==="DIVERGE").forEach(r=>p.push(`DIVERGÊNCIA — ${r.item}: programa ${r.txt?r.prog:brl(r.prog)} × documento ${r.txt?r.doc:brl(r.doc)} (${r.fonte})`));
unicos(arqs).forEach(a=>{const ph=placeholders(a);if(ph.length)p.push(`PREENCHIMENTO — ${a.nomeCurto}: ${ph.length} campo(s) entre colchetes pendente(s)`)});
 checklistMassa(arqs,S.sit).filter(x=>!x.ok).forEach(x=>p.push(`DOCUMENTO — ${x.num} ${x.desc}: não importado`));
 if(!R.oficial)p.push("COMPOSIÇÃO — importe a composição oficial das inscrições (Regularize: principal, multa, juros, encargo); até lá o principal é estimado.");
 if(S.sit==="ativa"&&!S.classe)p.push("CAPAG — informe a classe oficial (A–D) e o valor da Capag do Regularize.");
 if(!R.A&&(!R.OP||R.OP.semDados))p.push("FLUXO — informe o fluxo de caixa operacional (receita, custos, despesas, caixa) para provar que a empresa paga as parcelas.");
 if(R.A&&!S.fonteAporte.trim())p.push(`APORTE — informe a fonte do aporte de ${brl(r2(R.A.tot.aporte))} e junte o instrumento de compromisso.`);
 const cf=conferencia(R.ref);if(!cf.ok)p.push("PARÂMETROS — "+cf.msg);
 return p}

/* ---------- interface ---------- */
const tagT=(c,t)=>`<span class="tag ${c}">${t}</span>`;
const pctIn=v=>String(+(v*100).toFixed(4)).replace(".",",");
const inp=(id,rot,val,tip="text",w="")=>`<label class="small" style="display:inline-block;margin:3px 10px 3px 0">${rot}<br><input id="${id}" type="${tip}" value="${esc(val??"")}" style="${w?"width:"+w+";":""}padding:4px"></label>`;
const numIn=id=>{const v=String($(id).value).trim();if(!v)return 0;const x=nAny(v.includes(",")||/\.\d{3}($|,)/.test(v)?v:v.replace(",","."));return x==null?0:x};
const pctOut=id=>numIn(id)/100;
function renderArqs(){const L=IMP.arqs;$("imp-arqs").innerHTML=!L.length?"":`<h3>Arquivos (${L.length})</h3>`+tab(["Arquivo","Tamanho","Identificado como","Situação","Campos pendentes"],L.filter(a=>!a.oculto).map(a=>{const p=PAPEIS.find(x=>x[0]===a.papel),ph=a.papel?placeholders(a).length:0;
  return[esc(a.nome),(a.tam/1024).toFixed(0)+" KB",esc(p?p[2]+" — "+p[3]:a.papel==="fluxo_xlsx"?"06 — Fluxo de caixa (planilha)":a.papel==="dre"?"05 — DRE (lida para o fluxo operacional)":a.papel==="balancete"?"05 — Balancete (lido para caixa e dívidas)":a.papel==="balanco"?"05 — Balanço patrimonial":a.papel==="composicao"?"Composição das inscrições (Regularize)":"—"),esc(a.status+(a.nota?" — "+a.nota:"")),ph?`<b>${ph}</b>`:"—"]}))}
const selIn=(id,rot,opts,cur)=>`<label class="small" style="display:inline-block;margin:3px 10px 3px 0">${rot}<br><select id="${id}" style="padding:4px" onchange="modoUI(1)">${opts.map(([v,t])=>`<option value="${v}"${v===cur?" selected":""}>${t}</option>`).join("")}</select></label>`;
function modoUI(ev){const m=$("pm_sit").value;if(ev)IMP.sitManual=true;document.querySelectorAll(".md-rfb").forEach(e=>e.style.display=$("pm_orgao").value==="RFB"?"":"none");document.querySelectorAll(".md-massa").forEach(e=>e.style.display=m==="falencia"?"":"none");document.querySelectorAll(".md-op").forEach(e=>e.style.display=m==="falencia"?"none":"");document.querySelectorAll(".md-ativa").forEach(e=>e.style.display=m==="ativa"?"":"none")}
function prefill(){const arqs=IMP.arqs.filter(a=>a.status==="lido"),id=identidade(arqs),rg=regimeSituacao(arqs);
 const X={insc:extrInscricoes(arqs),req:extrRequerimento(pref(arqs,"requerimento")),exe:extrExecucoes(pref(arqs,"processos_uniao")),cred:extrCredores(pref(arqs,"credores")),cert:extrCertificacao(pref(arqs,"certificacao")),sit:extrSituacao(pref(arqs,"situacao")),fx:extrFluxoXlsx(pref(arqs,"fluxo_xlsx")),rg,id};
 const comp=arqs.filter(a=>a.papel==="composicao").map(lerComposicao).filter(Boolean);X.comp=comp.length?Object.assign({},...comp):null;
 if(!X.comp&&X.insc.insc.length){const cl=composicaoLinhas(arqs,X.insc.insc);if(cl.n){X.comp=cl.comp;X.compNota=`Composição interpretada do PDF/texto "${cl.arq}" em ${cl.n} de ${X.insc.insc.length} inscrições, com a ordem de colunas ASSUMIDA (principal, multa, juros, encargo; só aceita linhas cuja soma fecha com o valor da inscrição). Confira: ${cl.amostra.join(" | ")}. `}}
 X.dre=extrDRE(arqs);X.bal=extrBalancete(arqs);
 const col=parseCola($("imp-cola")?$("imp-cola").value:"");X.cola=col;X.debitosFonte=X.insc.insc.length?"relação de inscrições dos documentos":"";
 if(col.items.length){X.insc={insc:col.items,resumo:{}};X.comp=Object.assign({},X.comp||{},col.comp);X.debitosFonte="relação colada por você"+(col.ign.length?` (${col.ign.length} linha(s) ignorada(s): ${col.ign.slice(0,3).join(" | ")})`:"")}
 else if(!X.insc.insc.length){const d=extrDebitos(arqs);if(d.items.length){X.insc={insc:d.items,resumo:{}};X.comp=d.comp;X.debitosFonte="tabela de débitos com principal/multa/juros nos documentos"}}
 IMP.X=X;
 const f=X.fx||{},q=X.req||{},sit=X.sit||{},T=sum(X.insc.insc,x=>x.valor);
 // fluxo operacional a partir da DRE e do balancete
 const dre=X.dre,bal=X.bal,regDef=rg.lucroReal===false?"lucro_presumido":"lucro_real",ab=x=>x==null?0:Math.abs(x),notas=[];
 const O={rec:0,ded:0,cv:0,fix:0,imp:regDef==="lucro_real"?0.34:0,cx:0,cxmin:0,cp:0,lp:0};
 if(dre&&dre.rb>0){const n=dre.meses,RB=dre.rb;O.rec=r2(RB/n);O.ded=(ab(dre.ded)+(regDef==="lucro_real"?0:ab(dre.ircs)))/RB;O.cv=ab(dre.cmv)/RB;O.fix=Math.max(0,r2((ab(dre.dv)+ab(dre.da)+ab(dre.dt)-(dre.outras||0))/n));O.cxmin=O.fix;
  notas.push(`DRE ${dre.data} (${n} meses, arquivo ${dre.arq}): receita bruta ${brl(RB)} ÷ ${n} = ${brl(O.rec)} por mês; deduções ${brl(ab(dre.ded))}${regDef==="lucro_real"?"":" + provisão de IR/CS "+brl(ab(dre.ircs))+" (tratada como imposto sobre a receita)"}; custo das mercadorias ${brl(ab(dre.cmv))}; despesas operacionais (vendas, administrativas, tributárias) ${brl(ab(dre.dv)+ab(dre.da)+ab(dre.dt))} ÷ ${n} = ${brl(O.fix)} por mês (inclui salários e aluguel; são tratadas como fixas).`);
  if(dre.df)notas.push(`As despesas financeiras da DRE (${brl(ab(dre.df))}) NÃO entram no fluxo: o serviço das dívidas atuais está no bloco "dívidas fora da transação".`);
  if(dre.res!=null&&dre.res<0)notas.push(`A DRE de ${dre.data} fecha com prejuízo de ${brl(ab(dre.res))}.`)}
 else notas.push("Não encontrei uma DRE legível (PDF com texto, .docx ou .xlsx com 'Demonstração do resultado em dd/mm/aaaa'): receita, custos e despesas ficam em zero.");
 if(bal){O.cx=bal.caixa||0;O.cp=r2((bal.empCP||0)+(bal.parcFedCP||0)+(bal.parcEstCP||0));O.lp=r2((bal.empLP||0)+(bal.parcFedLP||0)+(bal.parcEstLP||0));
  notas.push(`Balancete ${bal.data} (arquivo ${bal.arq}): caixa e equivalentes ${brl(bal.caixa)}; empréstimos e parcelamentos que continuam a pagar fora da transação: ${brl(O.cp)} no curto prazo (distribuídos em 12 meses) e ${brl(O.lp)} no longo prazo (distribuídos nos 48 meses seguintes) — cronograma ESTIMADO, substitua pelos contratos.`)}
 else notas.push("Não encontrei balancete legível: caixa inicial e dívidas fora da transação ficam em zero.");
 X.capag=extrCapag(arqs);if(X.capag)notas.push(`Capag lida de "${X.capag.arq||"documentos"}": classe ${X.capag.classe||"?"}${X.capag.valor!=null?", valor "+brl(X.capag.valor):""} — confira com o Regularize.`);
 X.notasOp=notas;X.O=O;
 X.orgaoDet=(()=>{const ids=X.insc.insc.map(x=>String(x.num));if(ids.length&&ids.every(i=>/^\d{2}[ .]?\d[ .]?\d{2}[ .]?\d{6}-?\d{2}$/.test(i.trim())))return"PGFN";if(rg.pgfn&&!rg.rfb)return"PGFN";return"RFB"})();
 const prin0=q.principal??r2(T*0.45);
 const hoje=new Date().toISOString().slice(0,10);
 const v=(a,b,c)=>a??b??c;
 const bens=r2(f.estoques!=null?(f.estoques||0)+(f.imob||0):(sit.bens??0));
 $("imp-prem").innerHTML=`<h3>Premissas (preenchidas dos documentos; edite o que for preciso e clique em Gerar)</h3><div class="box">
 ${selIn("pm_sit","Situação da empresa"+(rg.falencia||rg.rj?" (detectada nos documentos — confirme)":" (não detectei falência nem recuperação judicial — confirme)"),[["falencia","Massa falida / falida"],["rj","Em recuperação judicial"],["ativa","Sem recuperação judicial nem falência (empresa ativa)"]],rg.falencia?"falencia":rg.rj?"rj":"ativa")}
 ${selIn("pm_orgao","Órgão"+(X.insc.insc.length?" (sugerido pelo formato dos débitos)":""),[["RFB","Receita Federal (processos em contencioso administrativo)"],["PGFN","PGFN (inscrições em dívida ativa)"]],X.orgaoDet)}
 ${selIn("pm_regime","Regime tributário",[["lucro_real","Lucro real"],["lucro_presumido","Lucro presumido"],["simples","Simples Nacional"],["outro","Outro"]],rg.lucroReal===false?"lucro_presumido":"lucro_real")}
 ${selIn("pm_tipo","Tipo de contribuinte (define prazo máx. e teto)",[["demais","Demais pessoas jurídicas"],["ME","Microempresa (ME)"],["EPP","Empresa de pequeno porte (EPP)"],["MEI","MEI"],["PF","Pessoa física"],["SANTA_CASA","Santa Casa"],["COOPERATIVA","Cooperativa"],["OSC","OSC"],["ENSINO","Instituição de ensino"]],"demais")}<br>
 <span class="md-ativa">${selIn("pm_classe","Classe oficial da Capag (Regularize)",[["","— informe —"],["A","A"],["B","B"],["C","C"],["D","D"]],(X.capag&&X.capag.classe)||"")}${inp("pm_capag","Valor da Capag (60 meses, R$) — informativo",X.capag&&X.capag.valor!=null?String(X.capag.valor).replace(".",","):"0","text","140px")}</span>
 ${inp("pm_desc","Desconto pretendido (R$) — vazio = máximo permitido","","text","170px")}
 <span class="md-rfb">${selIn("pm_dte","DTE ativo no e-CAC?",[["0","Não confirmado"],["1","Sim"]],"0")}${selIn("pm_regf","Regularidade fiscal (sem débito fora do contencioso)?",[["0","Não confirmada"],["1","Sim"]],"0")}</span><br>
 ${inp("pm_nome","Requerente",id.nome,"text","330px")}${inp("pm_cnpj","CNPJ",id.cnpj,"text","160px")}${inp("pm_dprot","Data prevista do protocolo",hoje,"date")}<br>
 ${inp("pm_prin","Principal (R$) — ESTIMADO até a composição oficial",String(prin0).replace(".",","),"text","150px")}${inp("pm_ent","Entrada (% do saldo em dinheiro)",pctIn(0),"text","80px")}${inp("pm_pprev","Prazo previdenciário (meses)",v(f.pprev,q.prazoPrev,60),"number","80px")}${inp("pm_pdem","Prazo demais créditos (meses)",v(f.pdem,q.prazoDem,120),"number","80px")}${inp("pm_selic","Selic mensal projetada (%)",pctIn(P.correcao.selic_mensal_projetada),"text","80px")}<br>
 ${inp("pm_pf","Prejuízo fiscal (saldo)",v(q.pf,X.cert&&X.cert.pf,0),"text","140px")}${inp("pm_bcn","Base negativa CSLL (saldo)",v(q.bcn,X.cert&&X.cert.bcn,0),"text","140px")}
 ${inp("pm_inicio","Início das parcelas (AAAA-MM)",v(f.inicio,null,(()=>{const [yy,mm]=addMeses(new Date().getFullYear(),new Date().getMonth()+1,2);return ymStr(yy,mm)})()),"text","90px")}
 <div class="md-op"><h4 style="margin:8px 0 2px">Fluxo operacional (empresa em atividade) — calculado da DRE e do balancete; revise</h4>
 ${inp("pm_o_rec","Receita bruta mensal inicial",String(O.rec).replace(".",","),"text","130px")}${inp("pm_o_ded","Deduções s/ receita (%)",pctIn(O.ded),"text","70px")}${inp("pm_o_cv","Custos variáveis (% da receita)",pctIn(O.cv),"text","70px")}${inp("pm_o_fix","Despesas fixas mensais",String(O.fix).replace(".",","),"text","120px")}${inp("pm_o_imp","IRPJ/CSLL s/ lucro (%)",pctIn(O.imp),"text","70px")}<br>
 ${inp("pm_o_capex","Investimentos (capex) mensais","0","text","110px")}${inp("pm_o_cresc","Crescimento da receita (% a.a.)","0","text","70px")}${inp("pm_o_cx","Caixa inicial",String(O.cx).replace(".",","),"text","120px")}${inp("pm_o_cxmin","Caixa mínimo exigido (1 mês de despesas fixas)",String(O.cxmin).replace(".",","),"text","150px")}<br>
 ${inp("pm_o_cp","Dívidas fora da transação — curto prazo (12 meses)",String(O.cp).replace(".",","),"text","170px")}${inp("pm_o_lp","Dívidas fora da transação — longo prazo (48 meses seguintes)",String(O.lp).replace(".",","),"text","190px")}${inp("pm_o_serv","Outro serviço de dívidas (mensal)","0","text","120px")}
 <ul class="small">${notas.map(n=>`<li>${esc(n)}</li>`).join("")}</ul></div>
 <div class="md-massa"><h4 style="margin:8px 0 2px">Fluxo da massa</h4>
 ${inp("pm_caixa","Caixa",v(f.caixa,sit.caixa,0),"text","120px")}${inp("pm_mcaixa","Mês do caixa",v(f.mcaixa,"",1),"number","60px")}
 ${inp("pm_dup","Duplicatas a receber",v(f.dup,sit.dup,0),"text","120px")}${inp("pm_duppct","Realização (%)",pctIn(v(f.duppct,sit.duppct,0.1)),"text","60px")}${inp("pm_mdup","Mês",v(f.mdup,"",6),"number","60px")}<br>
 ${inp("pm_bens","Estoques + imobilizado + comodato",bens,"text","140px")}${inp("pm_benspct","Realização (%)",pctIn(v(f.benspct,sit.benspct,0.1)),"text","60px")}${inp("pm_mvenda","Mês da venda",v(f.mvenda,"",12),"number","60px")}${inp("pm_ajpct","Administrador judicial (% da venda)",pctIn(v(f.ajpct,sit.ajpct,0.05)),"text","60px")}<br>
 ${inp("pm_trab","Trabalhistas (classe I)",v(f.trab,sit.trab,0),"text","120px")}${inp("pm_extra","Extraconcursais",v(f.extra,sit.extra,0),"text","120px")}${inp("pm_mextra","Meses p/ pagar extraconc.",v(f.mextra,"",6),"number","60px")}${inp("pm_sobra","Sobra da venda p/ a Fazenda (%)",pctIn(v(f.sobra,"",1)),"text","60px")}<br>
 ${inp("pm_fonte","Fonte do aporte de terceiros (obrigatório para o gate)","","text","520px")}</div></div>
 <p><button class="btn" onclick="gerarTransacao()">Gerar / recalcular a transação</button></p>`;modoUI();
 $("pm_regime").addEventListener("change",()=>{const d=X.dre;if(!d||!(d.rb>0))return;const real=$("pm_regime").value==="lucro_real";$("pm_o_ded").value=pctIn((ab(d.ded)+(real?0:ab(d.ircs)))/d.rb);$("pm_o_imp").value=real?"34":"0"})}
function lerPremissas(){const X=IMP.X,insc=X.insc.insc;
 return{orgao:$("pm_orgao").value,dte:$("pm_dte").value==="1",regf:$("pm_regf").value==="1",sit:$("pm_sit").value,regime:$("pm_regime").value,tipo:$("pm_tipo").value,classe:$("pm_classe").value,capag:numIn("pm_capag"),descPedido:numIn("pm_desc"),op:{receita:numIn("pm_o_rec"),ded:pctOut("pm_o_ded"),cv:pctOut("pm_o_cv"),fix:numIn("pm_o_fix"),imp:pctOut("pm_o_imp"),capex:numIn("pm_o_capex"),cresc:pctOut("pm_o_cresc"),cx:numIn("pm_o_cx"),cxmin:numIn("pm_o_cxmin"),serv:numIn("pm_o_serv"),cp:numIn("pm_o_cp"),lp:numIn("pm_o_lp")},nome:$("pm_nome").value.trim(),cnpj:$("pm_cnpj").value.trim(),dataProt:$("pm_dprot").value||new Date().toISOString().slice(0,10),insc,composicao:X.comp,principal:numIn("pm_prin"),entradaPct:pctOut("pm_ent"),prazoPrev:Math.max(1,numIn("pm_pprev")),prazoDem:Math.max(1,numIn("pm_pdem")),selic:pctOut("pm_selic"),pf:numIn("pm_pf"),bcn:numIn("pm_bcn"),fonteAporte:$("pm_fonte").value,compNota:IMP.X.compNota||"",
  fluxo:{inicio:$("pm_inicio").value.trim(),caixa:numIn("pm_caixa"),mcaixa:numIn("pm_mcaixa")||1,dup:numIn("pm_dup"),duppct:pctOut("pm_duppct"),mdup:numIn("pm_mdup")||1,bens:numIn("pm_bens"),benspct:pctOut("pm_benspct"),mvenda:numIn("pm_mvenda")||12,ajpct:pctOut("pm_ajpct"),trab:numIn("pm_trab"),extra:numIn("pm_extra"),mextra:Math.max(1,numIn("pm_mextra")),sobra:pctOut("pm_sobra")}}}
async function importarArquivos(files){const fs=[...files];if(!fs.length)return;$("imp-estado").textContent="Lendo "+fs.length+" arquivo(s)…";
 for(const f of fs){const nome=f.webkitRelativePath||f.name;if(IMP.arqs.some(a=>a.nome===nome&&a.tam===f.size))continue;IMP.arqs.push(await lerArquivo(f))}
 $("imp-estado").textContent="";renderArqs();atualizarBotao()}
function atualizarBotao(){const n=IMP.arqs.filter(a=>a.status==="lido").length,cola=!!($("imp-cola")&&$("imp-cola").value.trim()),b=$("btn-gerar");b.disabled=!(n||cola);
 $("imp-gerar-info").innerHTML=!IMP.arqs.length?"":(n?`${n} documento(s) legível(is) pronto(s). `+(IMP.X?'<b>Há arquivos novos: clique em Gerar para reprocessar (refaz o formulário de premissas).</b>':"Clique em <b>Gerar a transação</b>."):'<span style="color:#b3261e">Nenhum arquivo legível (.docx, .xlsx, .pdf com texto, .csv, .txt).</span>')}
function gerarDosDocumentos(){const lidos=IMP.arqs.filter(a=>a.status==="lido"),cola=$("imp-cola")&&$("imp-cola").value.trim();if(!lidos.length&&!cola){$("imp-res").innerHTML='<div class="warn">Importe ao menos um documento legível antes de gerar.</div>';return}
 const fonte=$("pm_fonte")?$("pm_fonte").value:"",sit0=$("pm_sit")?$("pm_sit").value:"";prefill();if($("pm_fonte"))$("pm_fonte").value=fonte;if(sit0&&$("pm_sit")&&IMP.sitManual){$("pm_sit").value=sit0;modoUI()}const X=IMP.X;
 if(!X.insc.insc.length){$("imp-res").innerHTML=`<div class="warn"><b>Não encontrei a relação dos débitos (inscrições ou processos) nos documentos.</b> ${X.dre||X.bal?"O fluxo operacional já foi preenchido da DRE/balancete (veja as premissas acima). ":""}Para calcular a transação falta o valor dos débitos: importe a relação em .docx, .xlsx ou PDF com texto (tabela com número, principal, multa, juros) ou cole as linhas no campo "Cole a relação aqui" (número; tributo; principal; multa; juros; encargos) e clique em Gerar de novo.</div>`;return}
 gerarTransacao();$("imp-res").scrollIntoView({behavior:"smooth"})}
function limparImportacao(){IMP.arqs=[];IMP.R=null;IMP.S=null;IMP.X=null;atualizarBotao();$("imp-arqs").innerHTML="";$("imp-prem").innerHTML="";$("imp-res").innerHTML=""}
function csvLinhas(L){return"﻿"+L.map(r=>r.map(x=>typeof x==="number"?String(r2(x)).replace(".",","):'"'+String(x??"").replace(/"/g,'""')+'"').join(";")).join("\r\n")}
function opHTML(R){if(!R.OP||R.OP.semDados)return'<h3>Fluxo operacional</h3><div class="warn">Não informado (receita mensal = 0). Preencha o bloco "Fluxo operacional" das premissas e gere de novo; sem ele a proposta não prova capacidade de pagamento.</div>';const o=R.OP,m=o.m;
 return"<h3>Fluxo de caixa operacional × parcelas da transação</h3>"+`<p class="small">Entrada ${brl(o.pl.entrada)}; ${o.pl.n} parcelas (prev. + demais, com Selic projetada). Caixa mínimo ${brl(m.caixa_min)} em ${m.mes_min}; exigido ${brl(m.caixa_exigido)}; ${m.viavel?"nenhum mês abaixo do mínimo":m.meses_abaixo+" mês(es) abaixo, a partir de "+m.primeiro_abaixo}.</p>`+`<details open><summary>Fluxo mensal (${o.rows.length} meses)</summary>${tab(["Mês","Receita","EBITDA","Imposto","Fluxo operacional","Entrada","Parcela","Fluxo livre","Caixa","Cobertura"],o.rows.map(r=>[r.mes,brl(r.receita),brl(r.ebitda),brl(r.imposto),brl(r.fco),brl(r.entrada),brl(r.parcela),brl(r.livre),brl(r.caixa),r.cob==null?"—":r.cob.toFixed(2).replace(".",",")+"x"]))}</details>`}
function gerarTransacao(){if(!IMP.X)return;const S=lerPremissas();let R;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(S.fluxo.inicio)){$("imp-res").innerHTML='<div class="warn">Informe o início das parcelas no formato AAAA-MM (ex.: 2027-03).</div>';return}
 if(!S.insc.length){$("imp-res").innerHTML='<div class="warn"><b>Sem débitos para calcular.</b> Cole a relação no campo "Cole a relação aqui" ou importe o documento com a tabela, e clique em Gerar de novo.</div>';return}
 try{R=gerarMassa(S)}catch(e){$("imp-res").innerHTML=`<div class="warn">Erro no cálculo: ${esc(e.message)}. Confira as premissas.</div>`;console.error(e);return}
 const X=IMP.X,rows=montarAnalise(S,R,X),regras=regrasMassa(S,R,X,rows),av=pontosCegos(S,R,X,rows),chk=checklistMassa(IMP.arqs,S.sit),pend=pendenciasMassa(S,R,X,regras,rows,IMP.arqs);
 IMP.S=S;IMP.R=R;IMP.res={rows,regras,av,chk,pend,pronto:!pend.length};
 const s=R.s,A=R.A,B=R.B,div=rows.filter(r=>r.st==="DIVERGE").length,ok=rows.filter(r=>r.st==="OK").length;
 const phs=unicos(IMP.arqs).map(a=>({a,ph:placeholders(a)})).filter(x=>x.ph.length);
 const exec={};S.insc.forEach(x=>{const k=x.exec||"Não ajuizada";exec[k]=exec[k]||{q:0,v:0};exec[k].q++;exec[k].v+=x.valor});
 $("imp-res").innerHTML=`<hr><h2>Transação gerada</h2>
 <div class="box ${IMP.res.pronto?"good":"bad"}"><b>${IMP.res.pronto?"PRONTO PARA PROTOCOLO MANUAL":"NÃO PRONTO PARA PROTOCOLAR"}</b> — o programa não protocola (protocolo é manual, no Regularize/e-CAC, com o login do administrador judicial).${pend.length?`<details open><summary>${pend.length} pendência(s)</summary><ul>${pend.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></details>`:""}</div>
 <div class="grid"><div class="kpi">Total consolidado<b>${brl(R.T)}</b>${S.insc.length} inscrições</div><div class="kpi">Desconto<b>${brl(s.desconto)}</b>${s.desc_pct.toFixed(1).replace(".",",")}% do total</div><div class="kpi">PF/BCN utilizado<b>${brl(s.pf_total)}</b></div><div class="kpi">Saldo em dinheiro<b>${brl(s.cash)}</b></div><div class="kpi">Previdenciário<b>${S.prazoPrev}x ${brl(S.prev.parcela)}</b>saldo ${brl(S.prev.saldo)}</div><div class="kpi">Demais créditos<b>${S.prazoDem}x ${brl(S.dem.parcela)}</b>saldo ${brl(S.dem.saldo)}</div>${A?`<div class="kpi">Aporte de terceiros (como a planilha 06)<b>${brl(r2(A.tot.aporte))}</b></div><div class="kpi">Aporte com Selic ${pct(S.selic)} a.m.<b>${brl(r2(B.tot.aporte))}</b>premissa</div>`:(R.OP&&!R.OP.semDados?`<div class="kpi">Caixa mínimo projetado<b>${brl(R.OP.m.caixa_min)}</b>${R.OP.m.mes_min}</div><div class="kpi">Plano comporta?<b>${R.OP.m.viavel?"SIM":"NÃO"}</b>cobertura mín. ${R.OP.m.cob_min==null?"—":R.OP.m.cob_min.toFixed(2).replace(".",",")}x</div>`:'<div class="kpi">Fluxo operacional<b>não informado</b></div>')}</div>
 <div class="warn"><b>Escopo.</b> Situação: <b>${{falencia:"massa falida",rj:"recuperação judicial",ativa:"empresa ativa (sem RJ nem falência)"}[S.sit]}</b>. Esta aba calcula pelas regras de PGFN (dívida ativa), a partir dos seus documentos. As abas Resumo, Triagem, Proposta e Declarações pertencem ao fluxo da Receita Federal (Caso em JSON) e <b>não</b> usam estes dados.</div>
 <h3>Pontos cegos e alertas</h3>${av.map(a=>`<div class="warn">${esc(a)}</div>`).join("")}
 <h3>Regras</h3>${tab(["Regra","Status","Detalhe","Base"],regras.map(r=>[esc(r.titulo),tag(r.status),esc(r.detalhe),esc(r.base)]))}
 <h3>Conferência cruzada: programa × seus documentos</h3><p class="small">${ok} confere(m); ${div} diverge(m). Tolerância de R$ 0,05.</p>${tab(["Item","Programa","Documento","Fonte","Resultado"],rows.map(r=>[esc(r.item),r.txt?esc(r.prog):brl(r.prog),r.doc==null?"—":(r.txt?esc(r.doc):brl(r.doc)),esc(r.fonte),r.st==="OK"?tag("OK"):r.st==="DIVERGE"?tagT("BLOQUEIO","DIVERGE"):'<span class="small">não encontrado</span>']))}
 <h3>Cascata</h3>${tab(["Item","Valor"],[["Total consolidado das inscrições",brl(R.T)],["Principal"+(R.oficial?"":" (ESTIMADO)"),brl(r2(sum(R.deb,d=>d.principal)))],["Multa, juros e encargo legal",brl(R.acrT)],["(–) Desconto ("+(S.descPedido>0?"pretendido":"máximo permitido")+"; teto "+pct(s.teto_pct,0)+" = "+brl(s.teto_valor)+"; só sobre acréscimos"+(s.pode?"":"; classe sem direito a desconto")+")",brl(s.desconto)],["Saldo após o desconto",brl(s.saldo1)],["Limite de PF/BCN ("+pct(P.correcao?P.pf_bcn.limite_pct_saldo:0.7,0)+")",brl(s.pf_limite)],["(–) PF/BCN utilizado",brl(s.pf_total)],["Saldo a pagar em dinheiro",brl(s.cash)],["  Previdenciário ("+pct(R.sh,2)+" do total) — "+S.prazoPrev+" parcelas",brl(S.prev.saldo)],["  Demais créditos — "+S.prazoDem+" parcelas",brl(S.dem.saldo)]])}
 ${s.usos.length?"<h3>Uso de PF/BCN</h3>"+tab(["Origem","Saldo (base)","Alíquota","Crédito","Utilizado","Base consumida","Base remanescente (baixa e-Lalur/e-Lacs)"],s.usos.map(u=>[esc(u.nome),brl(u.saldo_base),pct(u.aliquota,0),brl(u.credito),brl(u.usado),brl(u.base_consumida),brl(u.base_remanescente)])):""}
 ${!A?opHTML(R):`<h3>Fluxo da massa (reprodução da planilha 06)</h3>`+tab(["Ano","Entradas da massa","Adm., trabalhistas e extraconc.","Parcelas","Amortização da venda","Aporte necessário","Saldo da transação no fim do ano"],A.anos.map(a=>[a.ano,brl(r2(a.entradas)),brl(r2(a.saidas)),brl(r2(a.parcelas)),brl(r2(a.amort)),brl(r2(a.aporte)),brl(r2(a.saldo))]).concat([["Total",brl(r2(A.tot.entradas)),brl(r2(A.tot.extras)),brl(r2(A.tot.parcelas)),brl(r2(A.tot.amort)),brl(r2(A.tot.aporte)),""]]))+`
 <details><summary>Fluxo mensal (${A.rows.length} meses)</summary>${tab(["Mês","Entradas","Adm.+trab.+extra","Parcela prev.","Parcela demais","Amortização","Aporte","Caixa","Saldo prev.","Saldo demais"],A.rows.map(r=>[r.mes,brl(r2(r.entradas)),brl(r2(r.aj+r.trab+r.ext)),brl(r2(r.parcPrev)),brl(r2(r.parcDem)),brl(r2(r.amort)),brl(r2(r.aporte)),brl(r2(r.caixa)),brl(r2(r.saldoPrev)),brl(r2(r.saldoDem))]))}</details>`}
 <h3>Checklist documental</h3>${tab(["Nº","Documento","Situação"],chk.map(x=>[x.num,esc(x.desc),x.ok?tag("OK"):tagT("ALERTA","NÃO IMPORTADO")]).concat(extrasSit(S.sit).map(e=>{const h=detectarExtra(e,IMP.arqs);return["—",esc(e.desc),h?`<span class="small">provável: ${esc(h)} (confirme)</span>`:'<span class="small">não encontrado (anexe na aba Documentos)</span>']})))}
 ${phs.length?"<h3>Campos entre colchetes ainda abertos nos documentos</h3>"+phs.map(x=>`<details><summary>${esc(x.a.nomeCurto)} (${x.ph.length})</summary><ul>${x.ph.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></details>`).join(""):""}
 <h3>Inscrições por execução fiscal</h3>${tab(["Execução fiscal","Inscrições","Valor"],Object.entries(exec).sort((a,b)=>b[1].v-a[1].v).map(([k,v])=>[esc(k),v.q,brl(r2(v.v))]))}
 <h3>Saídas</h3><div class="row noprint"><button class="btn" onclick="exportarMassa('doc')">Memória de cálculo (Word)</button><button class="btn s" onclick="exportarMassa('print')">Imprimir / PDF</button><button class="btn s" onclick="exportarMassa('parecer')">Parecer e pendências (Word)</button><button class="btn s" onclick="exportarMassa('csvfluxo')">Fluxo mensal (CSV)</button><button class="btn s" onclick="exportarMassa('csvinsc')">Inscrições (CSV)</button><button class="btn s" onclick="exportarMassa('csvconf')">Conferência (CSV)</button><button class="btn s" onclick="exportarMassa('json')">Caso (JSON)</button><button class="btn" onclick="exportarMassa('zip')">Pacote completo (.zip)</button></div>`}
function memoriaHTML(){const S=IMP.S,R=IMP.R,s=R.s,A=R.A,res=IMP.res;
 return`<p style="text-align:center;text-indent:0"><b>MEMÓRIA DE CÁLCULO DA TRANSAÇÃO</b></p><p style="text-indent:0">${esc(S.nome||"Requerente")} — CNPJ ${esc(S.cnpj)} — posição de referência ${fd(R.ref)}. Gerado pelo programa a partir dos documentos importados. Valores sujeitos à composição oficial das inscrições${R.oficial?" (importada)":" (principal estimado em "+pct(S.pctPrincipal)+")"}.</p>
 <h3>1. Cascata</h3>`+tab(["Item","Valor"],[["Total consolidado ("+S.insc.length+" inscrições)",brl(R.T)],["Principal",brl(r2(sum(R.deb,d=>d.principal)))],["Multa, juros e encargo legal",brl(R.acrT)],["Desconto",brl(s.desconto)],["Saldo após o desconto",brl(s.saldo1)],["PF/BCN utilizado (limite "+brl(s.pf_limite)+")",brl(s.pf_total)],["Saldo em dinheiro",brl(s.cash)],["Previdenciário: "+S.prazoPrev+" parcelas de "+brl(S.prev.parcela),brl(S.prev.saldo)],["Demais créditos: "+S.prazoDem+" parcelas de "+brl(S.dem.parcela),brl(S.dem.saldo)]])
 +(s.usos.length?"<h3>2. Uso de PF/BCN</h3>"+tab(["Origem","Saldo (base)","Alíquota","Crédito","Utilizado","Base remanescente"],s.usos.map(u=>[esc(u.nome),brl(u.saldo_base),pct(u.aliquota,0),brl(u.credito),brl(u.usado),brl(u.base_remanescente)])):"")
 +(!A?(R.OP&&!R.OP.semDados?"<h3>3. Fluxo de caixa operacional</h3>"+tab(["Mês","Receita","EBITDA","Fluxo operacional","Entrada+parcela","Fluxo livre","Caixa"],R.OP.rows.map(r=>[r.mes,brl(r.receita),brl(r.ebitda),brl(r.fco),brl(r2(r.entrada+r.parcela)),brl(r.livre),brl(r.caixa)])):"<h3>3. Fluxo de caixa</h3><p>"+PH("fluxo de caixa operacional não informado")+"</p>"):"<h3>3. Fluxo de caixa da massa</h3>"+tab(["Ano","Entradas","Adm./trab./extra.","Parcelas","Amortização","Aporte","Saldo da transação"],A.anos.map(a=>[a.ano,brl(r2(a.entradas)),brl(r2(a.saidas)),brl(r2(a.parcelas)),brl(r2(a.amort)),brl(r2(a.aporte)),brl(r2(a.saldo))]).concat([["Total",brl(r2(A.tot.entradas)),brl(r2(A.tot.extras)),brl(r2(A.tot.parcelas)),brl(r2(A.tot.amort)),brl(r2(A.tot.aporte)),""]])))
 +(!A?"":`<p style="text-indent:0">Ordem de pagamento: a massa paga primeiro os extraconcursais (Lei 11.101, art. 84) e os trabalhistas (art. 83, I); depois, a classe tributária. Antes da venda dos bens, as parcelas saem de aporte de terceiros${S.fonteAporte.trim()?" ("+esc(S.fonteAporte)+")":" ("+PH("fonte do aporte")+")"}.</p>`)
 +(!A?"":"<h3>4. Premissas</h3>"+tab(["Premissa","Valor"],[["Caixa",brl(S.fluxo.caixa)],["Duplicatas × realização",brl(S.fluxo.dup)+" × "+pct(S.fluxo.duppct,0)],["Estoques e imobilizado × realização",brl(S.fluxo.bens)+" × "+pct(S.fluxo.benspct,0)],["Administrador judicial",pct(S.fluxo.ajpct,0)+" dos bens vendidos"],["Trabalhistas",brl(S.fluxo.trab)],["Extraconcursais",brl(S.fluxo.extra)+" em "+S.fluxo.mextra+" meses"],["Início das parcelas",esc(S.fluxo.inicio)]]))}
function parecerMassaHTML(){const S=IMP.S,R=IMP.R,res=IMP.res;
 return`<p style="text-align:center;text-indent:0"><b>PARECER INTERNO — NÃO PROTOCOLAR</b></p><p style="text-indent:0">${esc(S.nome)} — ${fd(R.ref)} — parâmetros v${P.versao}<br><b>STATUS: ${res.pronto?"PRONTO PARA PROTOCOLO MANUAL":"NÃO PRONTO"}</b></p>`
 +(res.pend.length?"<h3>Pendências</h3><ul>"+res.pend.map(x=>`<li>${esc(x)}</li>`).join("")+"</ul>":"")
 +"<h3>Pontos cegos</h3><ul>"+res.av.map(x=>`<li>${esc(x)}</li>`).join("")+"</ul><h3>Regras</h3>"+tab(["Regra","Status","Detalhe","Base"],res.regras.map(r=>[esc(r.titulo),r.status,esc(r.detalhe),esc(r.base)]))
 +"<h3>Conferência cruzada</h3>"+tab(["Item","Programa","Documento","Fonte","Resultado"],res.rows.map(r=>[esc(r.item),r.txt?esc(r.prog):brl(r.prog),r.doc==null?"—":(r.txt?esc(r.doc):brl(r.doc)),esc(r.fonte),r.st]))
 +"<h3>Checklist</h3>"+tab(["Nº","Documento","Situação"],res.chk.map(x=>[x.num,esc(x.desc),x.ok?"importado":"NÃO IMPORTADO"]))
 +"<h3>Campos entre colchetes</h3>"+unicos(IMP.arqs).map(a=>({a,ph:placeholders(a)})).filter(x=>x.ph.length).map(x=>`<p style="text-indent:0"><b>${esc(x.a.nomeCurto)}</b></p><ul>${x.ph.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>`).join("")}
function csvConf(){return csvLinhas([["Item","Programa","Documento","Fonte","Resultado"]].concat(IMP.res.rows.map(r=>[r.item,r.prog,r.doc==null?"":r.doc,r.fonte,r.st])))}
function csvFluxoMassa(){const A=IMP.R.A;if(!A){const o=IMP.R.OP;return csvLinhas([["Mês","Receita","EBITDA","Imposto","Fluxo operacional","Entrada","Parcela","Fluxo livre","Caixa","Cobertura"]].concat(o&&o.rows?o.rows.map(r=>[r.mes,r.receita,r.ebitda,r.imposto,r.fco,r.entrada,r.parcela,r.livre,r.caixa,r.cob==null?"":r.cob]):[]))}return csvLinhas([["Mês","Entradas","Adm.","Trabalhistas","Extraconcursais","Parcela prev.","Parcela demais","Entrada","Amortização","Aporte","Caixa","Saldo prev.","Saldo demais"]].concat(A.rows.map(r=>[r.mes,r.entradas,r.aj,r.trab,r.ext,r.parcPrev,r.parcDem,r.entrada,r.amort,r.aporte,r.caixa,r.saldoPrev,r.saldoDem])))}
function csvInsc(){return csvLinhas([["Nº","Inscrição","Natureza","Inscrita em","Execução fiscal","Valor"]].concat(IMP.S.insc.map(x=>[x.n,x.num,NATROT[x.nat],x.data,x.exec||"Não ajuizada",x.valor])))}
function casoGerado(){const R=IMP.R,S=IMP.S;return JSON.stringify({_aviso:"Gerado pelo programa a partir de documentos importados (PGFN). Principal "+(R.oficial?"OFICIAL":"ESTIMADO")+".",orgao:"PGFN",caso_id:slug(S.nome||"caso"),contribuinte:R.c.contribuinte,debitos:R.deb,pf_bcn:R.c.pf_bcn,proposta:R.c.proposta,inscricoes:S.insc,premissas:{prazoPrev:S.prazoPrev,prazoDem:S.prazoDem,entradaPct:S.entradaPct,selic:S.selic,fluxo:S.fluxo,fluxo_operacional:S.op,fonteAporte:S.fonteAporte},situacao:S.sit,resultado:Object.assign({total:R.T,desconto:R.s.desconto,pf_bcn:R.s.pf_total,dinheiro:R.s.cash,previdenciario:S.prev,demais:S.dem},R.A?{aporte_sem_selic:r2(R.A.tot.aporte),aporte_com_selic:r2(R.B.tot.aporte)}:{fluxo_operacional_viavel:R.OP&&!R.OP.semDados?R.OP.m.viavel:null})},null,2)}
function exportarMassa(k){if(!IMP.R)return;const nome=slug(IMP.S.nome||"transacao");
 if(k==="doc")baixarBlob("Memoria_de_calculo_"+nome+".doc",new Blob([wordDoc("Memória de cálculo",memoriaHTML())],{type:"application/msword"}));
 else if(k==="parecer")baixarBlob("INTERNO_Parecer_pendencias_"+nome+".doc",new Blob([wordDoc("Parecer interno",parecerMassaHTML())],{type:"application/msword"}));
 else if(k==="print"){$("pk").innerHTML=memoriaHTML();imprimir("s-pk")}
 else if(k==="csvfluxo")baixarBlob("fluxo_mensal_"+nome+".csv",new Blob([csvFluxoMassa()],{type:"text/csv"}));
 else if(k==="csvinsc")baixarBlob("inscricoes_"+nome+".csv",new Blob([csvInsc()],{type:"text/csv"}));
 else if(k==="csvconf")baixarBlob("conferencia_"+nome+".csv",new Blob([csvConf()],{type:"text/csv"}));
 else if(k==="json")baixarBlob("caso_gerado_"+nome+".json",new Blob([casoGerado()],{type:"application/json"}));
 else if(k==="zip"){const f=[{nome:"01_Memoria_de_calculo.doc",dados:enc8(wordDoc("Memória de cálculo",memoriaHTML()))},{nome:"02_INTERNO_Parecer_e_pendencias.doc",dados:enc8(wordDoc("Parecer interno",parecerMassaHTML()))},{nome:"03_fluxo_mensal.csv",dados:enc8(csvFluxoMassa())},{nome:"04_inscricoes.csv",dados:enc8(csvInsc())},{nome:"05_conferencia.csv",dados:enc8(csvConf())},{nome:"06_caso_gerado.json",dados:enc8(casoGerado())},
  {nome:"00_LEIA-ME.txt",dados:enc8("Pacote gerado pelo programa. NÃO protocola: o protocolo é manual.\r\nStatus: "+(IMP.res.pronto?"PRONTO PARA PROTOCOLO MANUAL":"NÃO PRONTO")+"\r\n\r\nPendências:\r\n"+(IMP.res.pend.join("\r\n")||"nenhuma")+"\r\n\r\nOs arquivos 02 a 05 são internos: não anexe ao processo.\r\n")}];
  IMP.arqs.filter(a=>a.buf&&a.status==="lido").forEach(a=>f.push({nome:"documentos_importados/"+slug(a.nomeCurto),dados:new Uint8Array(a.buf)}));
  baixarBlob("pacote_"+nome+".zip",zip(f))}}
function iniciarImportacao(){const dz=$("imp-drop");["dragover","dragenter"].forEach(e=>dz.addEventListener(e,ev=>{ev.preventDefault();dz.style.background="#e6edf7"}));["dragleave","drop"].forEach(e=>dz.addEventListener(e,ev=>{ev.preventDefault();dz.style.background=""}));
 dz.addEventListener("drop",async ev=>{const items=ev.dataTransfer.items,fs=[];const walk=async en=>{if(en.isFile)await new Promise(r=>en.file(f=>{fs.push(f);r()},r));else if(en.isDirectory){const rd=en.createReader();let l;do{l=await new Promise(r=>rd.readEntries(r,()=>r([])));for(const x of l)await walk(x)}while(l.length)}};
  if(items&&items.length&&items[0].webkitGetAsEntry){for(const it of [...items]){const en=it.webkitGetAsEntry();if(en)await walk(en)}}else fs.push(...ev.dataTransfer.files);importarArquivos(fs)})}
