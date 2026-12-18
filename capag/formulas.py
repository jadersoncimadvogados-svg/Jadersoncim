"""Capag-P (capacidade de pagamento presumida) — fórmulas publicadas pela PGFN.

Fonte: https://www.gov.br/pgfn/pt-br/servicos/orientacoes-contribuintes/consultar-a-capacidade-de-pagamento
(página atualizada em 05/12/2025; coeficientes copiados dessa página, conferir sempre a versão vigente no REGULARIZE).

Estrutura: Capag-P = 5 * soma(coef*V) [variáveis anuais]  +  soma(coef*V) [variáveis de estoque/patrimônio].
Variáveis "substitutas" só entram quando a variável principal é zero/ausente (regra descrita na própria página).
"""
from dataclasses import dataclass, field

@dataclass(frozen=True)
class Var:
    nome: str
    desc: str
    coef: float
    anual: bool                 # entra dentro do 5*( ... )
    so_se_zero: str | None = None   # só usa se a variável indicada for zero/ausente

@dataclass(frozen=True)
class Grupo:
    codigo: int
    nome: str
    vars: tuple
    avisos: tuple = ()

G = {
 1: Grupo(1, "Pessoa física", (
    Var("V1", "Rendimento isento (DIRPF)", .3, True),
    Var("V2", "Rendimento tributável declarado por terceiros (DIRF)", .1, True),
    Var("V3", "Rendimentos de capital/aplicações (DIRF)", 1.0, True),
    Var("V4", "Bens e direitos (DIRPF)", .8, False),
    Var("V5", "Garantias integrais anotadas na PGFN", .9, False),
    Var("V6", "Veículos em nome do contribuinte", .8, False, so_se_zero="V4"),
    Var("V7", "Aquisições imobiliárias 5 anos (DOI)", .8, False, so_se_zero="V4"))),
 2: Grupo(2, "PJ ativa, não optante do Simples", (
    Var("V1", "Pagamentos DARF/DAS/DAE (2 anos)", .10, True),
    Var("V2", "Rendimentos da atividade (DIRF 1708/3280/5944/8045)", .10, True),
    Var("V3", "Imposto retido por terceiros (DIRF)", .10, True),
    Var("V4", "NF de saída emitidas (ano-1)", .05, True),
    Var("V5", "NF de saída em que é destinatário", .05, True),
    Var("V6", "Receita bruta total (ECF)", .50, True),
    Var("V7", "Débitos declarados em DCTF", .40, True, so_se_zero="V6"),
    Var("V8", "Garantias integrais na PGFN", 1.0, False),
    Var("V9", "Veículos", .8, False, so_se_zero="V8"),
    Var("V10", "Aquisições imobiliárias 5 anos (DOI)", .8, False, so_se_zero="V8"))),
 3: Grupo(3, "PJ ativa, optante do Simples Nacional", (
    Var("V1", "Receita bruta PGDAS", .03, True),
    Var("V2", "Pagamentos DARF/DAS/DAE (2 anos)", .09, True),
    Var("V3", "Rendimentos da atividade (DIRF)", .01, True),
    Var("V4", "Imposto retido por terceiros (DIRF)", .25, True),
    Var("V5", "Rendimentos de aplicação financeira (DIRF)", .50, True),
    Var("V6", "NF de saída em que é destinatário", .08, True),
    Var("V7", "Garantias integrais na PGFN", .70, False),
    Var("V8", "Veículos", .80, False, so_se_zero="V7"),
    Var("V9", "Aquisições imobiliárias 5 anos (DOI)", .80, False, so_se_zero="V7")),
    avisos=("A página da PGFN descreve V4 e V5 com os mesmos códigos de DIRF; confirmar no REGULARIZE a que cada uma se refere.",)),
 4: Grupo(4, "MEI", (
    Var("V1", "Receita bruta PGMEI", .03, True),
    Var("V2", "Pagamentos DARF/DAS/DAE (2 anos)", .09, True),
    Var("V3", "Contribuições patronais DCTFWeb", .02, True),
    Var("V4", "Imposto retido por terceiros (DIRF)", .50, True),
    Var("V5", "Rendimentos de aplicação financeira (DIRF)", .02, True),
    Var("V6", "NF de saída em que é adquirente", .43, True),
    Var("V7", "Garantias integrais na PGFN", .70, False),
    Var("V8", "Veículos", .70, False, so_se_zero="V7"),
    Var("V9", "Aquisições imobiliárias 5 anos (DOI)", .50, False, so_se_zero="V7"),
    Var("V10", "Capacidade de pagamento do MEI (pessoa física)", .50, False))),
 5: Grupo(5, "PJ inativa (nula, baixada, suspensa, inapta)", (
    Var("V1", "Receita bruta PGMEI", .03, True),
    Var("V2", "Receita bruta PGDAS", .03, True),
    Var("V3", "Pagamentos DARF/DAS/DAE (2 anos)", .25, True),
    Var("V4", "Contribuições patronais DCTFWeb", 1.50, True),
    Var("V5", "Imposto retido por terceiros (DIRF)", 2.00, True),
    Var("V6", "Rendimentos de aplicação financeira (DIRF)", 2.00, True),
    Var("V7", "NF de saída em que é destinatário", .50, True),
    Var("V8", "Saldo de parcelamentos/negociações PGFN e RFB", .50, False),
    Var("V9", "Garantias integrais na PGFN", 1.0, False),
    Var("V10", "Veículos", .70, False, so_se_zero="V9"),
    Var("V11", "Aquisições imobiliárias 5 anos (DOI)", .50, False, so_se_zero="V9")),
    avisos=("A descrição de V10/V11 no grupo 5 está truncada/duplicada na página da PGFN; a regra 'no lugar da garantia' foi presumida. Conferir no REGULARIZE.",)),
}

def calcular(grupo: int, valores: dict) -> dict:
    """Retorna capag_p e a contribuição de cada variável (útil para achar onde contestar)."""
    g = G[grupo]
    v = {k.upper(): float(x or 0) for k, x in valores.items()}
    detalhe, anual, estoque = [], 0.0, 0.0
    for var in g.vars:
        val = v.get(var.nome, 0.0)
        usada = True
        if var.so_se_zero and v.get(var.so_se_zero, 0.0) != 0:
            usada = False
        contrib = var.coef * val * (5 if var.anual else 1) if usada else 0.0
        if usada:
            if var.anual: anual += var.coef * val
            else: estoque += var.coef * val
        detalhe.append(dict(var=var.nome, desc=var.desc, valor=val, coef=var.coef,
                            multiplicador=5 if var.anual else 1, usada=usada, contribuicao=contrib))
    total = 5 * anual + estoque
    return dict(grupo=grupo, nome=g.nome, capag_p=total, detalhe=detalhe, avisos=list(g.avisos))
