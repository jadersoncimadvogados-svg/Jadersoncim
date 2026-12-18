"""Checklist documental do pedido de revisão (art. 30 da Portaria PGFN 6.757/2022 — rol "se for o caso" — + exigências do formulário REGULARIZE; art. 33 trata de manter dados atualizados na Receita).
Fonte: páginas de serviço da PGFN (gov.br), conferidas em 18/12/2026. Casamento por nome de arquivo (palavras-chave)."""
import unicodedata
from datetime import date, timedelta
from pathlib import Path

def _n(s): return unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()

# (id, descrição, base, obrigatório, tipos, palavras-chave [qualquer uma])
ITENS = [
 ("laudo", "Laudo técnico por profissional habilitado", "art. 30, I", True, "pj,pf", ["laudo"]),
 ("bp", "Balanço Patrimonial (2 últimos exercícios + em curso), assinado por contador", "art. 30, I", True, "pj", ["balanco", "bp_", "patrimonial"]),
 ("dre", "DRE (2 últimos exercícios + em curso), assinada por contador", "art. 30, I", True, "pj", ["dre", "resultado"]),
 ("dfc", "Fluxo de caixa método direto (2 exercícios completos + atual até último trimestre fechado)", "art. 30, I", True, "pj", ["fluxo", "dfc", "caixa"]),
 ("bens", "Relação detalhada de bens e direitos (país/exterior, localização, destinação)", "art. 30, II", False, "pj,pf", ["bens", "direitos"]),
 ("imoveis", "Imóveis: matrícula de inteiro teor atualizada + IPTU/ITR", "art. 30, II, a", False, "pj,pf", ["matricula", "iptu", "itr"]),
 ("veiculos", "Veículos: CRLV atualizado + IPVA", "art. 30, II, b", False, "pj,pf", ["crlv", "ipva", "veiculo"]),
 ("credores", "Relação nominal completa dos credores (natureza, classificação, valor, origem, vencimentos)", "art. 30, III", False, "pj,pf", ["credores"]),
 ("extratos", "Extratos bancários e de aplicações, com saldos", "art. 30, IV", False, "pj,pf", ["extrato", "aplicac"]),
 ("operacoes", "Descrição das operações de crédito/garantias/cessões", "art. 30, V", False, "pj,pf", ["operacoes", "operacao", "garantia"]),
 ("d_cadastral", "Declaração de informações cadastrais, patrimoniais e econômico-fiscais (rep. legal + contador p/ PJ)", "formulário REGULARIZE", True, "pj,pf", ["declaracao_cadastral", "cadastrais", "econômico", "economico"]),
 ("d_socios_desp", "Informações sobre despesas com sócios/partes relacionadas (rep. legal + contador)", "formulário REGULARIZE", True, "pj", ["despesas_socios", "partes_relacionadas_desp", "despesas com socios"]),
 ("d_socios_caixa", "Informações sobre saídas de caixa a sócios/partes relacionadas (rep. legal + contador)", "formulário REGULARIZE", True, "pj", ["saidas_caixa", "saidas de caixa"]),
 ("d_creditos_uniao", "Declaração sobre direitos creditórios contra a União", "formulário REGULARIZE", True, "pj,pf", ["creditorios", "creditos_uniao"]),
 ("d_alienacao", "Declaração de alienação, oneração ou ocultação de bens", "formulário REGULARIZE", True, "pj,pf", ["alienacao", "oneracao", "ocultacao"]),
 ("laudo_abnt", "Laudo de avaliação de ativos a valor de liquidação forçada (ABNT NBR 14.653) — se pretender excluir ativos do PLR", "orientação PGFN (análise da Capag-E)", False, "pj,pf", ["nbr", "14653", "liquidacao_forcada", "avaliacao"]),
 ("adm_judicial", "Relatório do administrador judicial (se devedor falido — instrui a proposta de transação individual)", "art. 49, p.ú., Port. 1.457/2024", False, "pj", ["administrador_judicial", "adm_judicial", "massa_falida"]),
 ("ciencia", "Comprovante da data de ciência da Capag contestada (para o prazo de 30 dias)", "prazo do serviço", True, "pj,pf", ["ciencia", "regularize_capag", "capag_p"]),
]

def prazo(ciencia: date, hoje: date | None = None) -> dict:
    """Art. 29: 30 dias contados da ciência da capacidade de pagamento. A Portaria NÃO define a forma de contagem (corridos x úteis); a data abaixo
    assume contagem contínua excluindo o dia da ciência. Confirmar antes de depender dela."""
    fim = ciencia + timedelta(days=30)
    hoje = hoje or date.today()
    return dict(ciencia=ciencia.isoformat(), limite_assumindo_dias_corridos=fim.isoformat(), dias_restantes=(fim - hoje).days)

def verificar(pasta: str, tipo: str = "pj") -> list:
    arqs = [(_n(p.name), p.name) for p in Path(pasta).rglob("*") if p.is_file()]
    out = []
    for id_, desc, base, obrig, tipos, kws in ITENS:
        if tipo not in tipos.split(","): continue
        achados = [orig for nome, orig in arqs if any(_n(k) in nome for k in kws)]
        out.append(dict(id=id_, descricao=desc, base=base, obrigatorio=obrig, arquivos=achados,
                        status="ok" if achados else ("FALTA" if obrig else "não enviado (opcional)")))
    return out
