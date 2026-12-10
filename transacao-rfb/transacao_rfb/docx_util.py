from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, Cm


class Doc:
    def __init__(self, titulo=None):
        self.d = Document()
        s = self.d.sections[0]
        s.left_margin = s.right_margin = Cm(3)
        s.top_margin = s.bottom_margin = Cm(2.5)
        st = self.d.styles["Normal"]
        st.font.name = "Times New Roman"
        st.font.size = Pt(12)
        if titulo:
            self.titulo(titulo)

    def titulo(self, t, centro=True):
        p = self.d.add_paragraph()
        r = p.add_run(t)
        r.bold = True
        r.font.size = Pt(13)
        if centro:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        return p

    def secao(self, t):
        p = self.d.add_paragraph()
        p.paragraph_format.space_before = Pt(12)
        r = p.add_run(t)
        r.bold = True

    def p(self, t, negrito=False, centro=False, recuo=True):
        par = self.d.add_paragraph()
        r = par.add_run(t)
        r.bold = negrito
        par.alignment = WD_ALIGN_PARAGRAPH.CENTER if centro else WD_ALIGN_PARAGRAPH.JUSTIFY
        if recuo and not centro:
            par.paragraph_format.first_line_indent = Cm(1.25)
        return par

    def lista(self, itens, marca="•"):
        for i in itens:
            par = self.d.add_paragraph(f"{marca} {i}")
            par.paragraph_format.left_indent = Cm(1)
            par.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    def tabela(self, cab, linhas, larguras=None):
        t = self.d.add_table(rows=1, cols=len(cab))
        t.style = "Table Grid"
        for i, c in enumerate(cab):
            cel = t.rows[0].cells[i]
            cel.text = ""
            cel.paragraphs[0].add_run(str(c)).bold = True
        for l in linhas:
            cells = t.add_row().cells
            for i, v in enumerate(l):
                cells[i].text = str(v)
        for row in t.rows:
            for c in row.cells:
                for par in c.paragraphs:
                    for r in par.runs:
                        r.font.size = Pt(10)
        self.d.add_paragraph()
        return t

    def quebra(self):
        self.d.add_page_break()

    def salvar(self, caminho):
        self.d.save(caminho)
