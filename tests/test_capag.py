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
