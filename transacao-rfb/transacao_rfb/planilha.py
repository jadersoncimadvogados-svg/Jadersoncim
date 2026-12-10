from openpyxl import Workbook
from openpyxl.chart import LineChart, Reference
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

MOEDA = '#,##0.00;[Red]-#,##0.00'
CAB = PatternFill("solid", fgColor="DDE6F0")


def _aba(wb, nome, cab, linhas, larg=None, fmt_moeda_cols=()):
    ws = wb.create_sheet(nome[:31])
    ws.append(cab)
    for c in ws[1]:
        c.font = Font(bold=True)
        c.fill = CAB
        c.alignment = Alignment(wrap_text=True, vertical="top")
    for l in linhas:
        ws.append(l)
    for i, c in enumerate(cab, 1):
        ws.column_dimensions[get_column_letter(i)].width = (larg or {}).get(i - 1, max(14, min(60, len(str(c)) + 4)))
    for col in fmt_moeda_cols:
        for row in ws.iter_rows(min_row=2, min_col=col + 1, max_col=col + 1):
            for c in row:
                if isinstance(c.value, (int, float)):
                    c.number_format = MOEDA
    ws.freeze_panes = "A2"
    return ws


def _debitos(wb, caso):
    from .triagem import valor_debito
    _aba(wb, "Débitos", ["PAF", "Tributo", "Fase/órgão", "Principal", "Multa", "Juros", "Encargos", "Total", "Depósito", "Multa penal?", "Previdenciário?", "Simples?", "Próx. prazo processual"],
         [[d["processo"], d["tributo"], d.get("fase", ""), d["principal"], d["multa"], d["juros"], d["encargos"], valor_debito(d), d.get("deposito", 0),
           "Sim" if d.get("multa_penal") else "Não", "Sim" if d.get("previdenciario") else "Não", "Sim" if d.get("simples") else "Não", d.get("proximo_prazo_processual", "")]
          for d in caso["debitos"]], {0: 24, 1: 18, 2: 22}, (3, 4, 5, 6, 7, 8))


def _plano(wb, s):
    ws = _aba(wb, "Plano de pagamento", ["Parcela", "Principal da parcela", "Correção Selic (premissa)", "Adicional 1% (mês do pagto)", "Valor"],
              [["Entrada", s["plano"]["entrada"], 0, 0, s["plano"]["entrada"]]]
              + [[p["k"], p["principal_parcela"], p["correcao_selic"], p["adicional_1pct"], p["valor"]] for p in s["plano"]["parcelas"]]
              + [["TOTAL", None, None, None, s["total_pago_nominal"]]], None, (1, 2, 3, 4))
    return ws


def _pfbcn(wb, s):
    _aba(wb, "PF-BCN", ["Origem", "Saldo (base)", "Alíquota", "Crédito", "Utilizado", "Base consumida", "Base remanescente (baixa e-Lalur/e-Lacs)"],
         [[u["nome"], u["saldo_base"], u["aliquota"], u["credito"], u["usado"], u["saldo_base_consumido"], u["saldo_base_remanescente"]] for u in s["pf_bcn_usos"]]
         + [[f"Limite de uso (70% do saldo pós-desconto): {s['pf_bcn_limite']:,.2f}"]] + [[r] for r in s["pf_bcn_rejeitados"]], {0: 50}, (1, 3, 4, 5, 6))


def _fluxo(wb, fl):
    cab = ["Mês", "Receita", "(-) Deduções", "(-) Custos variáveis", "(-) Despesas fixas", "EBITDA", "(-) Imposto s/ lucro", "(-) Capex",
           "(-) Serviço outras dívidas", "(+) Outras entradas", "(-) Outras saídas", "FCO pré-transação", "(-) Entrada", "(-) Parcela", "Fluxo livre", "Caixa acumulado", "Cobertura (FCO/transação)"]
    chaves = ["mes", "receita", "deducoes", "custos_variaveis", "despesas_fixas", "ebitda", "imposto_lucro", "capex", "servico_outras_dividas", "outras_entradas", "outras_saidas",
              "fco_pre_transacao", "entrada", "parcela", "fluxo_livre", "caixa_acumulado", "cobertura"]
    ws = _aba(wb, "Fluxo de caixa", cab, [[r[k] for k in chaves] for r in fl["linhas"]], None, range(1, 16))
    ch = LineChart()
    ch.title = "Caixa acumulado e FCO pré-transação"
    ch.height, ch.width = 9, 24
    for col in (12, 16):
        ch.add_data(Reference(ws, min_col=col, min_row=1, max_row=len(fl["linhas"]) + 1), titles_from_data=True)
    ch.set_categories(Reference(ws, min_col=1, min_row=2, max_row=len(fl["linhas"]) + 1))
    ws.add_chart(ch, "S2")


def anexo_protocolo(caso, s, fl, caminho):
    wb = Workbook()
    wb.remove(wb.active)
    _debitos(wb, caso)
    _plano(wb, s)
    if s["pf_bcn_usos"]:
        _pfbcn(wb, s)
    if fl:
        _fluxo(wb, fl)
    wb.save(caminho)


def interno(caso, tri, cens, lit, fl, agenda, checklist, capag_info, prazo_min, caminho):
    wb = Workbook()
    ws = wb.active
    ws.title = "Resumo"
    ws.append(["Triagem — regra", "Status", "Detalhe", "Base"])
    for c in ws[1]:
        c.font = Font(bold=True)
        c.fill = CAB
    for r in tri["regras"]:
        ws.append([r["titulo"], r["status"], r["detalhe"], r["base"]])
    for col, w in zip("ABCD", (45, 12, 110, 55)):
        ws.column_dimensions[col].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical="top")
    _debitos(wb, caso)
    cab = ["Cenário", "Total consolidado", "Depósitos", "Base", "Classe", "Capag", "Desconto máx.", "Desconto", "Desc. % do total", "PF/BCN", "Precatórios",
           "Saldo a parcelar", "Prazo", "Entrada", "1ª parcela", "Total pago (nominal)", "Valor presente"]
    _aba(wb, "Cenários", cab,
         [[c["rotulo"], c["total_consolidado"], c["depositos"], c["base"], c["classe"], c["capag"], c["desconto_max"], c["desconto"], c["desconto_pct_do_total"],
           c["pf_bcn_total"], c["precatorios"], c["saldo_a_parcelar"], c["prazo"], c["plano"]["entrada"],
           c["plano"]["parcelas"][0]["valor"] if c["plano"]["parcelas"] else 0, c["total_pago_nominal"], c["valor_presente"]] for c in cens]
         + [[], ["LITIGAR: valor esperado a pagar (sem êxito × valor × Selic no período + custos)", None, None, None, None, None, None, None, None, None, None, None, lit["prazo_anos"], None, None, lit["valor_esperado"]]],
         {0: 60}, (1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 16))
    _plano(wb, cens[0])
    if cens[0]["pf_bcn_usos"]:
        _pfbcn(wb, cens[0])
    if fl:
        _fluxo(wb, fl)
        m = fl["metricas"]
        _aba(wb, "Métricas do fluxo", ["Métrica", "Valor"],
             [[k, v] for k, v in m.items()] + [["prazo_minimo_viavel_meses", prazo_min if prazo_min else "nenhum até o teto"]], {0: 40, 1: 30})
    _aba(wb, "Agenda dupla", ["Data", "Tipo", "Evento", "Base"], [[e["data"].strftime("%d/%m/%Y"), e["tipo"], e["titulo"], e["base"]] for e in agenda], {2: 90, 3: 60})
    _aba(wb, "Checklist", ["Item", "Obrigatório", "Disponível", "Base"], [[i["descricao"], "Sim" if i["obrigatorio"] else "Não", "SIM" if i["ok"] else "PENDENTE", i["base"]] for i in checklist], {0: 100, 3: 40})
    wb.save(caminho)
