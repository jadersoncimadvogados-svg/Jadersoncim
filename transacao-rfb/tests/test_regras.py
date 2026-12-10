import copy
import datetime as dt
import json
from pathlib import Path

import pytest

from transacao_rfb import parametros, triagem, simulador, capag, agenda, pacote
from transacao_rfb.util import prazo

EX = Path(__file__).resolve().parent.parent / "exemplos" / "caso_exemplo.json"
REF = dt.date(2027, 1, 11)


@pytest.fixture
def P():
    return parametros.carregar(REF)


@pytest.fixture
def caso():
    return json.loads(EX.read_text(encoding="utf-8"))


def deb(principal, multa=0, juros=0, **kw):
    d = {"processo": "10000.000009/2020-09", "tributo": "IRPJ", "principal": principal, "multa": multa, "juros": juros, "encargos": 0,
         "contencioso_ativo": True, "exigibilidade_suspensa": True}
    d.update(kw)
    return d


def com_total(caso, total):
    caso["debitos"] = [deb(total * 0.5, total * 0.3, total * 0.2)]
    return caso


@pytest.mark.parametrize("total,esperado", [(999_999.99, "adesao"), (1_000_000, "simplificada"), (9_999_999.99, "simplificada"), (10_000_000, "individual")])
def test_faixas(caso, P, total, esperado):
    assert triagem.modalidade(com_total(caso, total), P)[0] == esperado


def test_recuperacao_judicial_qualquer_valor_e_individual(caso, P):
    caso = com_total(caso, 100_000)
    caso["contribuinte"]["situacao"] = "recuperacao_judicial"
    assert triagem.modalidade(caso, P)[0] == "individual"


def test_vigencia_sem_parametros():
    with pytest.raises(parametros.SemParametrosVigentes):
        parametros.carregar(dt.date(2026, 6, 1))


def test_abaixo_de_1_milhao_bloqueia(caso, P):
    caso = com_total(caso, 500_000)
    assert any(r["id"] == "faixa" for r in triagem.triar(caso, P, REF)["bloqueios"])


def test_desconto_nunca_toca_principal_e_respeita_capag(caso, P):
    s = pacote.analisar(caso, P)["s"]
    assert s["desconto"] == 4_100_000  # base 11,9 mi − Capag 7,8 mi
    assert s["base"] - s["desconto"] >= s["principal_saldo"]
    assert s["desconto"] <= s["acrescimos_elegiveis"]


def test_desconto_limitado_pelo_principal(caso, P):
    caso["capag"]["capag_60m"] = 1_000_000  # Capag < principal: desconto só até o principal
    s = pacote.analisar(caso, P)["s"]
    assert s["base"] - s["desconto"] == pytest.approx(s["principal_saldo"])


def test_classe_a_b_sem_desconto(caso, P):
    for classe in ("A", "B"):
        caso["capag"]["classe"] = classe
        assert pacote.analisar(caso, P)["s"]["desconto"] == 0


def test_desconto_pedido_acima_do_teto_bloqueia(caso, P):
    caso["proposta"]["desconto_pedido"] = 9_000_000
    A = pacote.analisar(caso, P)
    assert A["s"]["desconto_excede_teto"]
    assert any(r["id"] == "desc_teto" for r in A["tri"]["bloqueios"])


def test_desconto_com_classe_ab_pedido_bloqueia(caso, P):
    caso["capag"]["classe"] = "B"
    caso["proposta"]["desconto_pedido"] = 1_000_000
    assert any(r["id"] == "desc_classe" for r in triagem.triar(caso, P, REF)["bloqueios"])


def test_teto_70_para_art8(caso, P):
    caso["contribuinte"]["tipo"] = "EPP"
    assert triagem.teto_desconto_pct(caso, P) == 0.70 and triagem.prazo_max(caso, P)[0] == 145
    caso["contribuinte"]["tipo"] = "demais"
    assert triagem.teto_desconto_pct(caso, P) == 0.65 and triagem.prazo_max(caso, P)[0] == 120


def test_previdenciario_limita_60_meses(caso, P):
    caso["debitos"][0]["previdenciario"] = True
    assert triagem.prazo_max(caso, P)[0] == 60
    caso["proposta"]["prazo_meses"] = 120
    assert any(r["id"] == "prazo_pedido" for r in triagem.triar(caso, P, REF)["bloqueios"])
    assert pacote.analisar(caso, P)["s"]["prazo"] == 60


def test_multa_penal_fora_da_base_de_desconto(caso, P):
    caso["debitos"][0]["multa_penal"] = True
    caso["debitos"][0]["multa_penal_valor"] = 1_000_000
    s = pacote.analisar(caso, P)["s"]
    assert s["multa_penal"] == 1_000_000
    assert s["acrescimos_elegiveis"] == 6_600_000 - 1_000_000


def test_deposito_converte_primeiro(caso, P):
    s = pacote.analisar(caso, P)["s"]
    assert s["depositos"] == 500_000 and s["base"] == 12_400_000 - 500_000
    caso["proposta"]["imputacao_deposito"] = "principal_primeiro"
    s2 = pacote.analisar(caso, P)["s"]
    assert s2["acrescimos_elegiveis"] > s["acrescimos_elegiveis"]  # imputar no principal preserva mais desconto


def test_pf_bcn_limite_70_do_saldo(caso, P):
    caso["pf_bcn"]["prejuizo_fiscal_proprio"] = 100_000_000
    caso["pf_bcn"]["base_negativa_proprio"] = 100_000_000
    s = pacote.analisar(caso, P)["s"]
    assert s["pf_bcn_total"] == pytest.approx(0.70 * s["saldo_pos_desconto"])
    assert s["saldo_a_parcelar"] == pytest.approx(0.30 * s["saldo_pos_desconto"])


def test_pf_bcn_creditos_aliquotas(caso, P):
    s = pacote.analisar(caso, P)["s"]
    assert s["pf_bcn_total"] == 8_000_000 * 0.25 + 8_000_000 * 0.09


def test_pf_bcn_fora_do_lucro_real_bloqueia_e_zera(caso, P):
    caso["contribuinte"]["regime"] = "lucro_presumido"
    A = pacote.analisar(caso, P)
    assert any(r["id"] == "pfbcn_regime" for r in A["tri"]["bloqueios"])
    assert A["s"]["pf_bcn_total"] == 0


def test_cessao_vinculo_posterior_e_sem_anuencia_rejeitadas(caso, P):
    caso["contribuinte"]["regime"] = "lucro_real"
    caso["pf_bcn"].update(prejuizo_fiscal_proprio=0, base_negativa_proprio=0, cedidos=[
        {"cedente": "Controladora SA", "prejuizo": 1_000_000, "base_negativa": 0, "data_vinculo": "2027-01-02", "anuencia": True, "lucro_real": True},
        {"cedente": "Coligada SA", "prejuizo": 1_000_000, "base_negativa": 0, "data_vinculo": "2020-01-02", "anuencia": False, "lucro_real": True}])
    A = pacote.analisar(caso, P)
    assert A["s"]["pf_bcn_total"] == 0
    assert len([r for r in A["tri"]["bloqueios"] if r["id"].startswith("pfbcn_cessao")]) == 2


def test_cessao_valida_e_usada_depois_dos_proprios(caso, P):
    caso["pf_bcn"]["cedidos"] = [{"cedente": "Controladora SA", "prejuizo": 1_000_000, "base_negativa": 0, "data_vinculo": "2020-01-02", "anuencia": True, "lucro_real": True}]
    usos = pacote.analisar(caso, P)["s"]["pf_bcn_usos"]
    assert [u["origem"] for u in usos] == ["próprio", "próprio", "cedido"]


def test_mudanca_de_controle_e_ramo_bloqueia(caso, P):
    caso["pf_bcn"].update(mudanca_controle=True, mudanca_ramo=True)
    assert any(r["id"] == "pfbcn_mudanca" for r in triagem.triar(caso, P, REF)["bloqueios"])


def test_parcelas_selic_e_adicional(P):
    pl = simulador.plano_pagamento(1_200_000, 0.0, 12, 0.01, 0.01)
    p1, p2 = pl["parcelas"][0], pl["parcelas"][1]
    assert p1["valor"] == pytest.approx(100_000 * (1 + 0.01), abs=0.01)           # 1ª: sem Selic acumulada, +1%
    assert p2["valor"] == pytest.approx(100_000 * 1.01 + 100_000 * 0.01, abs=0.01)  # 2ª: 1 mês de Selic, +1%


def test_entrada(P):
    pl = simulador.plano_pagamento(1_000_000, 0.10, 10, 0, 0)
    assert pl["entrada"] == 100_000 and pl["total"] == 1_000_000


@pytest.mark.parametrize("irr,consec,justif,status", [
    (20e6, 4, False, "BLOQUEIO"), (20e6, 4, True, "ALERTA"), (10e6, 4, False, "ALERTA"), (0, 0, False, "ALERTA"), ])
def test_contumaz_exige_tres_elementos(caso, P, irr, consec, justif, status):
    caso["devedor_contumaz"] = {"irregular_fora_contencioso": irr, "ativo_total": 10e6, "periodos_consecutivos": consec, "justificativa_objetiva": justif}
    r = [x for x in triagem.triar(caso, P, REF)["regras"] if x["id"] == "contumaz"][0]
    # (0,0,False): só 'injustificada' → 1 elemento → OK
    assert r["status"] == ("OK" if irr == 0 else status)


def test_contumaz_acima_de_15mi_mas_abaixo_do_ativo_nao_e_substancial(caso, P):
    caso["devedor_contumaz"] = {"irregular_fora_contencioso": 16e6, "ativo_total": 40e6, "periodos_consecutivos": 6}
    r = [x for x in triagem.triar(caso, P, REF)["regras"] if x["id"] == "contumaz"][0]
    assert r["status"] == "ALERTA"  # reiterada + injustificada, mas não substancial: nunca BLOQUEIO


def test_rescisao_menos_de_2_anos_bloqueia(caso, P):
    caso["contribuinte"]["rescisao_anterior"] = "2025-06-01"
    assert any(r["id"] == "rescisao" for r in triagem.triar(caso, P, REF)["bloqueios"])
    caso["contribuinte"]["rescisao_anterior"] = "2024-12-01"
    assert not any(r["id"] == "rescisao" for r in triagem.triar(caso, P, REF)["bloqueios"])


def test_debito_sem_contencioso_bloqueia(caso, P):
    caso["debitos"][0]["contencioso_ativo"] = False
    assert any(r["id"] == "contencioso" for r in triagem.triar(caso, P, REF)["bloqueios"])


def test_sem_dte_bloqueia(caso, P):
    caso["contribuinte"]["dte_ativo"] = False
    assert any(r["id"] == "dte" for r in triagem.triar(caso, P, REF)["bloqueios"])


def test_prazo_processual_na_janela_gera_alerta(caso, P):
    ids = [r["id"] for r in triagem.triar(caso, P, REF)["alertas"]]
    assert any(i.startswith("prazo_proc_") for i in ids)


def test_capag_presumida_grupo2(P):
    v = {"V1": 400_000, "V6": 3_000_000, "V7": 999}  # V7 ignorado porque V6 ≠ 0
    assert capag.capag_presumida("grupo2_pj_ativa_fora_simples", v, P) == pytest.approx(5 * (0.10 * 400_000 + 0.50 * 3_000_000))
    v = {"V6": 0, "V7": 1_000_000, "V8": 0, "V9": 100, "V10": 100}
    assert capag.capag_presumida("grupo2_pj_ativa_fora_simples", v, P) == pytest.approx(5 * 0.40 * 1_000_000 + 0.8 * 200)
    v = {"V8": 1_000, "V9": 5_000, "V10": 5_000}  # garantia integral exclui V9/V10
    assert capag.capag_presumida("grupo2_pj_ativa_fora_simples", v, P) == pytest.approx(1_000)


def test_capag_presumida_pf(P):
    v = {"V1": 10, "V2": 10, "V3": 10, "V4": 100, "V5": 0, "V6": 50, "V7": 50}
    assert capag.capag_presumida("grupo1_pf", v, P) == pytest.approx(5 * (3 + 1 + 10) + 80)


def test_prazo_cai_no_dia_util():
    assert prazo(dt.date(2027, 1, 1), 10) == dt.date(2027, 1, 11)       # 11/01/2027 é segunda
    assert prazo(dt.date(2027, 1, 2), 10) == dt.date(2027, 1, 12)       # 12/01 terça
    assert prazo(dt.date(2027, 1, 5), 10).weekday() < 5                 # 15/01 sexta
    assert prazo(dt.date(2027, 1, 7), 10) == dt.date(2027, 1, 18)       # 17/01 domingo → segunda


def test_agenda_dupla_contem_prazo_processual_e_da_transacao(caso, P):
    caso["eventos"] = [{"tipo": "sanar_pendencia", "data": "2027-02-01"}]
    ev = agenda.montar(caso, P, REF)
    tipos = {e["tipo"] for e in ev}
    assert tipos == {"PROCESSUAL", "TRANSAÇÃO"}
    assert "BEGIN:VCALENDAR" in agenda.ics(ev)


def test_fluxo_e_cobertura(caso, P):
    A = pacote.analisar(caso, P)
    m = A["fluxo"]["metricas"]
    assert m["offset_pagamento"] == 5
    linhas = A["fluxo"]["linhas"]
    assert sum(l["parcela"] for l in linhas) == pytest.approx(sum(p["valor"] for p in A["s"]["plano"]["parcelas"]), abs=1)
    assert A["fluxo"]["linhas"][5]["entrada"] == A["s"]["plano"]["entrada"]


def test_validar_caso_rejeita_incompleto():
    assert pacote.validar_caso({"contribuinte": {}})
    assert pacote.validar_caso({"contribuinte": {"tipo": "demais"}, "debitos": [{"processo": "x"}], "capag": {}, "proposta": {}})


# ---------- gate ----------
def _gerar(caso, P, tmp_path, conf=True):
    arq = tmp_path / "conf.json"
    if conf:
        parametros.registrar_conferencia("Teste", REF, arq)
    return pacote.gerar(caso, P, tmp_path / "saida", hoje=REF, arquivo_conferencia=arq)


def test_gate_nao_libera_sem_conferencia_nem_preenchimento(caso, P, tmp_path):
    r = _gerar(caso, P, tmp_path, conf=False)
    assert not r["pronto"]
    texto = " ".join(r["pendencias"])
    assert "PARÂMETROS" in texto and "PREENCHIMENTO" in texto


def test_gate_libera_quando_tudo_pronto(caso, P, tmp_path):
    caso["narrativa"].update(causas_crise="Perda de cliente-âncora em 2023.", capacidade_pagamento="Conforme fluxo anexo.",
                             bens=[{"descricao": "Imóvel", "localizacao": "Cidade/UF", "registro": "Mat. 1", "valor": 3_000_000, "destinacao": "sede"}])
    caso["grupo_economico"] = [{"razao_social": "Holding Exemplo", "cnpj": "00.000.000/0002-00", "vinculo": "controladora"}]
    for k in ("grupo_economico", "relacao_credores", "relacao_bens", "declaracao_interposta", "declaracao_alienacao", "compromisso_bens", "docs_pf_bcn", "procuracao_advogado"):
        caso["documentos_disponiveis"][k] = True
    r = _gerar(caso, P, tmp_path)
    assert r["pronto"], r["pendencias"]
    out = tmp_path / "saida"
    assert (out / "01_PARA_PROTOCOLO" / "01_Proposta_de_Transacao.docx").exists()
    assert (out / "03_INTERNO" / "AGENDA_DUPLA.ics").exists()


def test_gate_nao_libera_com_bloqueio_mesmo_conferido(caso, P, tmp_path):
    caso["contribuinte"]["dte_ativo"] = False
    r = _gerar(caso, P, tmp_path)
    assert not r["pronto"] and any(p.startswith("BLOQUEIO") for p in r["pendencias"])


def test_conferencia_vence(P, tmp_path):
    arq = tmp_path / "c.json"
    parametros.registrar_conferencia("X", REF - dt.timedelta(days=30), arq)
    assert not parametros.status_conferencia(P, REF, arq)[0]


def test_gerar_simplificada_nao_exige_itens_exclusivos_da_individual(caso, P, tmp_path):
    caso["debitos"] = [d for d in caso["debitos"][:1]]
    caso["debitos"][0].update(principal=1_000_000, multa=500_000, juros=300_000, deposito=0)
    caso["pgfn"] = {}
    r = _gerar(caso, P, tmp_path)
    assert r["analise"]["tri"]["modalidade"] == "simplificada"
    assert not (tmp_path / "saida" / "01_PARA_PROTOCOLO" / "02_Declaracoes_art32.docx").exists()
    assert not any("art. 32, VI" in p for p in r["pendencias"])


def test_gerar_adesao_nao_produz_proposta_e_fica_bloqueado(caso, P, tmp_path):
    caso["debitos"] = [caso["debitos"][0]]
    caso["debitos"][0].update(principal=100_000, multa=50_000, juros=20_000, deposito=0)
    r = _gerar(caso, P, tmp_path)
    assert not r["pronto"]
    assert not list((tmp_path / "saida" / "01_PARA_PROTOCOLO").glob("*"))
