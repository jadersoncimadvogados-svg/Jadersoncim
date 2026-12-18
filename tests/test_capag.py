import unittest, tempfile, pathlib
from capag import formulas, rating, checklist, revisao

class T(unittest.TestCase):
    def test_pj_formula(self):
        r = formulas.calcular(2, {"V6": 1000, "V8": 100})
        self.assertAlmostEqual(r["capag_p"], 5*0.5*1000 + 100)
    def test_substituta_so_sem_garantia(self):
        com = formulas.calcular(2, {"V8": 100, "V9": 1000})["capag_p"]
        sem = formulas.calcular(2, {"V9": 1000})["capag_p"]
        self.assertEqual(com, 100); self.assertEqual(sem, 800)
    def test_v7_dctf_so_sem_receita(self):
        self.assertEqual(formulas.calcular(2, {"V6": 10, "V7": 999})["capag_p"], 25)
    def test_pf(self):
        self.assertAlmostEqual(formulas.calcular(1, {"V1": 100, "V3": 10})["capag_p"], 5*(30+10))
    def test_rating(self):
        self.assertEqual(rating.classificar(200, 100)["rating"], "A/B")
        self.assertEqual(rating.classificar(100, 100)["rating"], "A/B")
        self.assertEqual(rating.classificar(50, 100)["rating"], "C")
        self.assertEqual(rating.classificar(500, 100, ["falencia"])["rating"], "D")
        self.assertEqual(rating.divida_para_classificacao({"divida_pgfn": 10, "divida_rfb_definitiva": 5, "divida_contencioso_rfb": 99}), 15)
    def test_checklist(self):
        with tempfile.TemporaryDirectory() as d:
            (pathlib.Path(d)/"Laudo_tecnico.pdf").write_text("x")
            st = {i["id"]: i["status"] for i in checklist.verificar(d, "pj")}
            self.assertEqual(st["laudo"], "ok"); self.assertEqual(st["bp"], "FALTA")
    def test_alerta_risco(self):
        caso = {"grupo": 2, "divida_consolidada": 100, "variaveis_capag_p": {"V6": 1},
                "efetiva": {"resultado_operacional_anual": 1000}}
        self.assertTrue(any("RISCO" in a for a in revisao.analisar(caso)["alertas"]))
if __name__ == "__main__": unittest.main()

class TC(unittest.TestCase):
    def test_pf_efetiva_exclui_impenhoravel(self):
        e = revisao.capag_efetiva({"renda_liquida_anual": 10, "bens": [
            {"valor_liquidacao_forcada": 100, "impenhoravel": True}, {"valor_liquidacao_forcada": 7}]})
        self.assertEqual(e["capag_e"], 5*10 + 7)
    def test_carteira(self):
        import json, tempfile
        from capag import carteira
        casos = json.load(open("exemplos/carteira.json"))["casos"]
        with tempfile.TemporaryDirectory() as d:
            ls = carteira.processar(casos, d)
            self.assertEqual(len(ls), 4); self.assertTrue((pathlib.Path(d)/"resumo.md").exists())

class TR(unittest.TestCase):
    def test_regularize_sintetico(self):
        from datetime import date
        from capag import regularize
        def bloco(n, d, sit, v, rec, pr, mu, ju, en, proc="Não há registros"):
            return (f"{n}\n{d}\nEMPRESA FICTICIA\n00.000.000/0001-00\n{sit}\nR$ {v}\nInformações Gerais\n"
                    f"Natureza da inscrição: TRIBUTARIA\nReceita da dívida: {rec}\nData da extinção: Não há registros\n"
                    f"Nº único do processo judicial: {proc}\nValores da Dívida\nPrincipal\nR$ {pr}\nMulta\nR$ {mu}\n"
                    f"Juros de mora\nR$ {ju}\nEncargo legal\nR$ {en}\n")
        txt = ("Valor total da dívida*: R$ 300,00\n"
               + bloco("11 1 11 111111-11", "01/01/2000", "ATIVA", "100,00", "1507 - DIV ATIVA-SIMPLES NACIONAL", "70,00", "10,00", "10,00", "10,00")
               + bloco("22 2 22 222222-22", "01/01/2025", "AJUIZADA", "200,00", "0220 - COFINS", "140,00", "20,00", "20,00", "20,00", "123-\n45.2026"))
        r = regularize.ler(txt, date(2026, 12, 18))
        self.assertEqual(r["n"], 2); self.assertTrue(r["confere"])
        self.assertEqual(r["simples"], 100.0); self.assertEqual(r["ajuizadas"], 200.0)
        self.assertEqual(r["mais_15_anos"], ["11 1 11 111111-11"])
        self.assertEqual(r["inscricoes"][1]["processo_judicial"], "123-45.2026")
