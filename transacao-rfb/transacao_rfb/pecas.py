"""Gerador de peças (docx). Campos faltantes viram [PREENCHER: ...] e travam o gate."""
from .docx_util import Doc
from .util import brl, pct, fdata, pdata

PH = "[PREENCHER: {}]"


def ph(v, rot):
    return v if v not in (None, "", []) else PH.format(rot)


def _qualif(caso):
    c = caso["contribuinte"]
    rep = c.get("representante") or {}
    return [
        ("Razão social / nome", ph(c.get("razao_social"), "razão social")),
        ("CNPJ/CPF", ph(c.get("cnpj_cpf"), "CNPJ/CPF")),
        ("Tipo / regime", f"{c.get('tipo', '—')} / {str(c.get('regime', '—')).replace('_', ' ')}"),
        ("Situação", c.get("situacao", "ativa")),
        ("Endereço", ph(c.get("endereco"), "endereço")),
        ("Representante legal", f"{ph(rep.get('nome'), 'nome do representante')} (CPF {ph(rep.get('cpf'), 'CPF')}) — {rep.get('cargo', '')}"),
    ]


def _assinatura(d, caso, ref):
    a = caso["contribuinte"].get("advogado") or {}
    d.p(f"{ph(caso['contribuinte'].get('cidade'), 'cidade')}, {fdata(ref)}.", recuo=False)
    d.p("Termos em que pede deferimento.", recuo=False)
    d.p(f"\n{ph(a.get('nome'), 'advogado')}\nOAB {ph(a.get('oab'), 'OAB')}", centro=True)


def _tabela_debitos(d, caso):
    from .triagem import valor_debito
    d.tabela(["Processo (PAF)", "Tributo / fase / órgão", "Principal", "Multa + juros + encargos", "Total", "Depósito"],
             [[x["processo"], f"{x['tributo']} — {x.get('fase', '')} ({x.get('orgao', '')})", brl(x["principal"]),
               brl(x["multa"] + x["juros"] + x["encargos"]), brl(valor_debito(x)), brl(x.get("deposito", 0))] for x in caso["debitos"]])


def _tabela_plano(d, s):
    d.tabela(["Item", "Valor"], [
        ["Total consolidado dos débitos listados", brl(s["total_consolidado"])],
        ["(–) Depósitos convertidos em renda", brl(s["depositos"])],
        ["Base de cálculo", brl(s["base"])],
        [f"(–) Desconto pretendido (só multa, juros e encargos; {s['desconto_pct_do_total']:.2f}% do total)".replace(".", ","), brl(s["desconto"])],
        ["(–) Precatórios/créditos com sentença transitada", brl(s["precatorios"])],
        ["(–) Prejuízo fiscal / base negativa da CSLL", brl(s["pf_bcn_total"])],
        ["Saldo a pagar em dinheiro", brl(s["saldo_a_parcelar"])],
        [f"Entrada ({pct(s['entrada_pct'], 1)})", brl(s["plano"]["entrada"])],
        [f"Parcelas mensais ({s['prazo']}x), corrigidas pela Selic + 1% no mês do pagamento", f"1ª: {brl(s['plano']['parcelas'][0]['valor']) if s['plano']['parcelas'] else '—'}"],
    ])


def _texto_pf(d, s):
    if not s["pf_bcn_usos"]:
        return
    d.p("O uso de prejuízo fiscal (PF) e de base de cálculo negativa da CSLL (BCN) é requerido em caráter excepcional, nos limites do art. 7º, parágrafo único, e dos arts. 20 a 26 da Portaria RFB 555/2025, com os seguintes saldos:")
    d.tabela(["Origem", "Saldo (base)", "Alíquota", "Crédito", "Utilizado", "Base consumida"],
             [[u["nome"], brl(u["saldo_base"]), pct(u["aliquota"], 0), brl(u["credito"]), brl(u["usado"]), brl(u["saldo_base_consumido"])]
              for u in s["pf_bcn_usos"]])
    d.p("O contribuinte compromete-se a manter a escrituração e os documentos de PF/BCN, com a baixa dos valores utilizados, até o fim do prazo de 5 anos de homologação, e ciente de que o saldo glosado deverá ser pago à vista em 30 dias, com juros, sob pena de rescisão.")


COMPROMISSOS = [
    "desistir das impugnações e dos recursos administrativos relativos aos débitos transacionados e renunciar ao direito sobre o qual se fundam;",
    "renunciar às alegações de direito sobre as quais se fundem ações judiciais que tratem dos mesmos débitos, requerendo a extinção do processo com resolução de mérito, nos termos do art. 487, III, \"c\", do CPC;",
    "não utilizar pessoa jurídica ou natural interposta para ocultar o real devedor ou beneficiário, não alienar ou onerar bens para frustrar a cobrança e não utilizar a transação de forma abusiva;",
    "autorizar a compensação de restituições e o uso de precatórios para amortização das prestações;",
    "autorizar o acesso da Receita Federal à Escrituração Contábil Digital (ECD);",
    "manter a adesão ao Domicílio Tributário Eletrônico (DTE) e a regularidade fiscal perante a RFB e a PGFN durante toda a transação, regularizando em 90 dias os débitos que vencerem após a transação;",
    "informar à RFB, ainda que não intimado, os fatos que impliquem rescisão do acordo.",
]


def proposta(caso, P, tri, s, fluxo, ref, caminho):
    mod = tri["modalidade"]
    c = caso["contribuinte"]
    nar = caso.get("narrativa") or {}
    simples = mod == "simplificada"
    d = Doc()
    d.p("ILUSTRÍSSIMO(A) SENHOR(A) AUDITOR(A)-FISCAL DA RECEITA FEDERAL DO BRASIL — EQUIPE NACIONAL DE TRANSAÇÃO DE CRÉDITOS TRIBUTÁRIOS (ENAT)", negrito=True, recuo=False)
    d.p(f"{ph(c.get('razao_social'), 'razão social')}, CNPJ/CPF {ph(c.get('cnpj_cpf'), 'CNPJ/CPF')}, por seu advogado, vem, com fundamento no art. 171 do CTN, no art. 10-A da Lei 13.988/2020 e "
        + ("nos arts. 29, § 1º, e 36" if simples else "nos arts. 29 e 32") + " da Portaria RFB 555/2025, apresentar PROPOSTA DE TRANSAÇÃO TRIBUTÁRIA "
        + ("INDIVIDUAL SIMPLIFICADA" if simples else "INDIVIDUAL") + ", nos termos seguintes.")
    d.secao("I — QUALIFICAÇÃO DO REQUERENTE" + ("" if simples else ", SÓCIOS, ADMINISTRADORES E GRUPO ECONÔMICO"))
    d.tabela(["Campo", "Informação"], _qualif(caso))
    if not simples:
        d.p("Sócios, controladores, administradores, gestores e representantes legais:", recuo=False)
        socios = c.get("socios") or []
        d.tabela(["Nome", "CPF/CNPJ", "Papel", "Participação"],
                 [[s_["nome"], s_["cpf_cnpj"], s_["papel"], s_.get("participacao", "")] for s_ in socios]
                 or [[PH.format("sócios/administradores"), "", "", ""]])
        d.p("Empresas do mesmo grupo econômico (de fato ou de direito):", recuo=False)
        ge = caso.get("grupo_economico") or []
        d.tabela(["Razão social", "CNPJ", "Vínculo"], [[g["razao_social"], g["cnpj"], g["vinculo"]] for g in ge]
                 or [["(nenhuma informada — confirmar)", "", ""]])
    d.secao("II — DOS DÉBITOS E DO ENQUADRAMENTO")
    d.p(f"Os débitos abaixo encontram-se em contencioso administrativo fiscal, com exigibilidade suspensa (CTN, art. 151, III), totalizando {brl(s['total_consolidado'])}, "
        f"valor que enquadra a proposta na modalidade {mod} ({tri['base_modalidade']}).")
    _tabela_debitos(d, caso)
    if not simples:
        d.secao("III — DAS CAUSAS DA SITUAÇÃO ECONÔMICA, PATRIMONIAL E FINANCEIRA E DA CAPACIDADE DE PAGAMENTO (art. 32, II)")
        d.p(ph(nar.get("causas_crise"), "causas concretas da crise, com datas e documentos"))
        cap = caso.get("capag") or {}
        d.p(f"Capacidade de pagamento presumida (Capag-p) informada pelo Regularize: {brl(cap['capag_60m']) if cap.get('capag_60m') else PH.format('Capag em 60 meses')}, "
            f"classe {cap.get('classe') or PH.format('classe')}. " + ph(nar.get("capacidade_pagamento"), "análise da capacidade de pagamento (Capag-e, se contestar a presumida)"))
    d.secao("IV — DO PLANO " + ("DE PAGAMENTO (art. 36, parágrafo único)" if simples else "DE RECUPERAÇÃO FISCAL (art. 32, III)"))
    d.p("O contribuinte propõe a extinção dos créditos pelos seguintes meios:")
    _tabela_plano(d, s)
    _texto_pf(d, s)
    if s["depositos"]:
        d.p("Os depósitos existentes serão convertidos em renda da União antes da aplicação de qualquer desconto, que incidirá apenas sobre o saldo (Lei 13.988/2020, art. 10-A).")
    if s["precatorios"]:
        d.p(f"Requer-se, ainda, a amortização com precatórios/créditos com sentença transitada em julgado no valor de {brl(s['precatorios'])} (art. 7º, VI).")
    d.p("O desconto pleiteado incide exclusivamente sobre multa, juros e encargos, jamais sobre o principal, e não excede o teto de "
        f"{pct(s['teto_pct'], 0)} (arts. 8º e 15 da Portaria 555/2025). O contribuinte não pleiteia redução de multa de natureza penal "
        "nem cumula o desconto com outro benefício legal sobre os mesmos débitos (art. 17).")
    if not simples:
        d.secao("V — DOS DOCUMENTOS QUE COMPROVAM AS ALEGAÇÕES (art. 32, IV)")
        itens = [i["descricao"] for i in caso.get("_checklist", []) if i["ok"]]
        itens += ["Anexo — Plano de pagamento, uso de PF/BCN e fluxo de caixa projetado (planilha)", "Declarações do art. 32, VI a VIII (peça apartada)"]
        d.lista(itens, "–")
        pend = [i["descricao"] for i in caso.get("_checklist", []) if i["obrigatorio"] and not i["ok"]]
        if pend:
            d.p(PH.format("documentos obrigatórios ainda não reunidos: " + "; ".join(pend)))
        d.secao("VI — DOS BENS E DIREITOS PARA ARROLAMENTO E DEMAIS GARANTIAS (art. 32, V)")
        bens = nar.get("bens") or []
        d.tabela(["Bem/direito", "Localização", "Matrícula/registro", "Valor de avaliação", "Destinação"],
                 [[b["descricao"], b.get("localizacao", ""), b.get("registro", ""), brl(b.get("valor", 0)), b.get("destinacao", "")] for b in bens]
                 or [[PH.format("relação de bens e direitos, com laudo de avaliação"), "", "", "", ""]])
        d.secao("VII — DAS DECLARAÇÕES (art. 32, VI a VIII)")
        d.p("Seguem, em peça apartada e assinada pelo representante legal, as declarações de ausência de interposta pessoa, sobre alienação/oneração/ocultação de bens e o compromisso de não alienar ou onerar bens sem comunicar a RFB.")
        d.secao("VIII — DOS COMPROMISSOS (art. 5º da Portaria 555/2025 e art. 3º da Lei 13.988/2020)")
    else:
        d.secao("V — DOS COMPROMISSOS (art. 5º da Portaria 555/2025 e art. 3º da Lei 13.988/2020)")
    d.p("O requerente, ciente de que a transação deferida importa confissão irrevogável e irretratável dos débitos (Lei 13.988/2020, art. 3º, § 1º; Portaria 555/2025, art. 11), compromete-se a:")
    d.lista(COMPROMISSOS, "–")
    d.secao("DO PEDIDO")
    d.lista([
        "o recebimento e o processamento da presente proposta em processo próprio, sem prejuízo dos prazos processuais dos processos administrativos listados, que continuam em curso (art. 13);",
        "a designação de reunião para discussão da proposta, se necessário (art. 29-B)" + (", e a apresentação de contraproposta no mesmo processo, se não deferida de imediato (art. 37, § 1º);" if simples else ";"),
        "o deferimento da proposta nos termos do plano acima ou, subsidiariamente, de contraproposta que respeite os limites da Lei 13.988/2020 e da Portaria 555/2025;",
        "a notificação de eventual pendência no Domicílio Tributário Eletrônico, para saneamento no prazo de 10 dias (art. 33, § 1º).",
    ], "–")
    _assinatura(d, caso, ref)
    d.salvar(caminho)


def declaracoes(caso, ref, caminho):
    c = caso["contribuinte"]
    nar = caso.get("narrativa") or {}
    rep = c.get("representante") or {}
    d = Doc("DECLARAÇÕES E COMPROMISSOS — TRANSAÇÃO TRIBUTÁRIA INDIVIDUAL")
    d.p(f"{ph(c.get('razao_social'), 'razão social')}, CNPJ/CPF {ph(c.get('cnpj_cpf'), 'CNPJ/CPF')}, representada por {ph(rep.get('nome'), 'representante legal')}, "
        f"CPF {ph(rep.get('cpf'), 'CPF')}, DECLARA, sob as penas da lei, em cumprimento ao art. 32 da Portaria RFB 555/2025:")
    d.secao("1. Interposta pessoa (art. 32, VI)")
    d.p("Não utiliza pessoa natural ou jurídica interposta para ocultar o real devedor ou beneficiário dos bens, direitos e valores relacionados à transação.")
    d.secao("2. Alienação, oneração ou ocultação de bens (art. 32, VII)")
    if nar.get("alienou_bens"):
        d.p("RECONHECE que alienou, onerou ou ocultou bens com o fim de frustrar a cobrança dos débitos, conforme descrito: "
            + ph(nar.get("alienacao_descricao"), "descrição das operações")
            + ". Em atenção ao art. 32, §§ 3º e 4º, oferece em arrolamento os bens alienados ou outros de valor equivalente, relacionados na proposta.")
    elif nar.get("alienou_bens") is False:
        d.p("NÃO alienou, onerou nem ocultou bens ou direitos com o propósito de frustrar o recolhimento dos créditos tributários.")
    else:
        d.p(PH.format("definir 'alienou_bens' (true/false) em narrativa — declaração de alienação é decisão do cliente"))
    d.secao("3. Compromisso quanto a bens (art. 32, VIII)")
    d.p("Compromete-se a não alienar nem onerar bens e direitos sem comunicar previamente a Receita Federal, quando a lei exigir.")
    d.secao("4. Veracidade das informações patrimoniais")
    d.p("Declara a veracidade das informações patrimoniais prestadas, ciente de que a inexatidão pode ensejar rescisão do acordo (art. 39) e responsabilização.")
    d.secao("5. Compromissos do art. 5º da Portaria 555/2025")
    d.lista(COMPROMISSOS, "–")
    d.secao("6. Ciência dos efeitos")
    d.p("Está ciente de que a transação deferida é confissão irrevogável dos débitos; de que a rescisão restabelece a cobrança sem os descontos, com dedução do que foi pago, e impede nova transação por 2 anos; e de que a proposta não suspende a exigibilidade até ser aceita (art. 10) nem os prazos processuais (art. 13).")
    d.p(f"{ph(c.get('cidade'), 'cidade')}, {fdata(ref)}.", recuo=False)
    d.p(f"\n________________________________\n{ph(rep.get('nome'), 'representante legal')}\n(assinatura eletrônica gov.br)", centro=True)
    d.salvar(caminho)


def pedido_revisao_capag(caso, ref, caminho):
    c = caso["contribuinte"]
    cap = caso.get("capag") or {}
    d = Doc("PEDIDO DE REVISÃO DA CAPACIDADE DE PAGAMENTO (Capag-e)")
    d.p("MODELO CONTINGENTE — usar somente se a Capag-p estiver incorreta. Prazo: 30 dias da ciência da Capag informada (Portaria PGFN 6.757/2022, art. 29; Portaria RFB 555, art. 19, § 2º).", negrito=True, recuo=False)
    d.p(f"{ph(c.get('razao_social'), 'razão social')}, CNPJ {ph(c.get('cnpj_cpf'), 'CNPJ')}, ciente da Capag-p de {brl(cap['capag_60m']) if cap.get('capag_60m') else PH.format('valor')} (classe {cap.get('classe') or PH.format('classe')}), requer a REVISÃO, "
        f"informando Capag estimada em {brl(cap['capag_efetiva_60m']) if cap.get('capag_efetiva_60m') else PH.format('Capag-e estimada')}, conforme metodologia e documentos anexos.")
    d.secao("Metodologia")
    d.p(ph((caso.get("narrativa") or {}).get("metodologia_capag_e"), "metodologia do laudo da Capag-e"))
    d.secao("Documentos que instruem o pedido (arts. 27 a 34-B da Portaria PGFN 6.757/2022)")
    d.lista(["laudo de profissional habilitado;", "balanço e DRE e fluxo de caixa pelo método direto dos dois últimos exercícios e do corrente;",
             "relação de bens com matrículas e documentos;", "relação de credores;", "extratos e operações de crédito."], "–")
    _assinatura(d, caso, ref)
    d.salvar(caminho)


def recurso_indeferimento(caso, ref, caminho):
    c = caso["contribuinte"]
    d = Doc("RECURSO CONTRA INDEFERIMENTO DE PROPOSTA DE TRANSAÇÃO")
    d.p("MODELO CONTINGENTE — prazo de 10 dias da ciência da decisão (Portaria RFB 555/2025, arts. 34, § 1º, e 37, § 4º). A autoridade pode reconsiderar em 5 dias; se não, decide o delegado dirigente do processo de trabalho, em última instância.", negrito=True, recuo=False)
    d.p(f"{ph(c.get('razao_social'), 'razão social')}, nos autos do processo de transação nº {ph((caso.get('proposta') or {}).get('processo_transacao'), 'nº do processo digital')}, recorre da decisão de indeferimento ciente em {PH.format('data da ciência')}, pelos fundamentos seguintes:")
    d.secao("Fundamentos")
    d.p(PH.format("rebater, ponto a ponto, os fundamentos do indeferimento; apontar requisito atendido e prova nos autos"))
    d.secao("Pedido")
    d.p("Reconsideração pela autoridade prolatora (5 dias) ou, mantida a decisão, provimento do recurso para deferir a proposta ou, subsidiariamente, abrir a negociação de contraproposta.")
    _assinatura(d, caso, ref)
    d.salvar(caminho)


def desistencias(caso, ref, caminho):
    c = caso["contribuinte"]
    d = Doc("DESISTÊNCIA E RENÚNCIA — PROTOCOLAR SOMENTE APÓS O TERMO DE TRANSAÇÃO")
    d.p("MODELO CONTINGENTE — após a assinatura do termo (ou pagamento do DARF, na simplificada), protocolar as desistências. NÃO protocolar antes: a transação ainda pode ser indeferida e a defesa se perderia.", negrito=True, recuo=False)
    d.secao("A) Processos administrativos (PAF)")
    for x in caso["debitos"]:
        d.p(f"{ph(c.get('razao_social'), 'razão social')} desiste da {x.get('fase', 'impugnação/recurso')} no PAF nº {x['processo']} ({x['tributo']}), perante {x.get('orgao', 'DRJ/CARF')}, e renuncia ao direito em que se funda, em razão do termo de transação nº {PH.format('nº do termo')}.")
    d.secao("B) Ações judiciais sobre os mesmos débitos (CPC, art. 487, III, \"c\")")
    acoes = caso.get("acoes_judiciais") or []
    if not acoes:
        d.p("(nenhuma ação judicial informada — confirmar com o cliente antes de dispensar)")
    for a in acoes:
        d.p(f"Nos autos nº {a['numero']} ({a.get('juizo', '')}), o autor RENUNCIA ao direito sobre o qual se funda a ação, em relação aos débitos transacionados, requerendo a extinção com resolução de mérito (CPC, art. 487, III, \"c\").")
    _assinatura(d, caso, ref)
    d.salvar(caminho)
