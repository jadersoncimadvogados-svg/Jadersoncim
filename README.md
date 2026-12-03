# Jaderson Cim Advogados

Repositório do site e automações do escritório Jaderson Cim Advogados.

## Monitoramento DJEN (Windows)

Script que consulta o **DJEN — Diário da Justiça Eletrônico Nacional** (CNJ) todo dia para as OABs do escritório:

- OAB/SC 33.863
- OAB/SP 411.766
- OAB/MG 198.189

### Por que rodar localmente

A API pública do CNJ (`comunicaapi.pje.jus.br`) **geobloqueia IPs fora do Brasil**: tanto o GitHub Actions quanto serviços de cloud dos EUA recebem HTTP 403. Rodando no seu PC, com IP residencial brasileiro, passa normalmente.

### Instalação (uma vez)

1. **Instale o Python 3.10+** em <https://www.python.org/downloads/>. Marque **"Add Python to PATH"** na instalação.
2. **Clone o repositório** numa pasta estável (por exemplo `C:\Users\<voce>\Jadersoncim`):
   ```powershell
   cd $env:USERPROFILE
   git clone https://github.com/jadersoncimadvogados-svg/Jadersoncim.git
   cd Jadersoncim
   ```
3. **Teste o script uma vez** (deve listar as publicações do período em `publicacoes\<data>.md`):
   ```powershell
   py -3 scripts\monitor_djen.py
   ```
4. **Agende a execução diária** (todo dia às 07:00):
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\install-schedule.ps1
   ```

### Dia a dia

- As publicações aparecem em `publicacoes\AAAA-MM-DD.md` (legível) e `.json` (estruturado).
- Logs de execução ficam em `logs\djen-AAAA-MM-DD.log`.
- Para versionar os resultados, basta `git add publicacoes/ state/ && git commit && git push` manualmente, ou criar um segundo script agendado que faça isso.

### Testar/desinstalar

```powershell
# Rodar a tarefa agora, sem esperar o horário:
Start-ScheduledTask -TaskName "DJEN Monitor"

# Remover a tarefa:
Unregister-ScheduledTask -TaskName "DJEN Monitor" -Confirm:$false
```

### Configuração

Edite `config/oabs.json` para ajustar OABs, janela de busca ou paginação:

```json
{
  "oabs": [
    { "uf": "SC", "numero": "33863" },
    { "uf": "SP", "numero": "411766" },
    { "uf": "MG", "numero": "198189" }
  ],
  "dias_retroativos": 7,
  "itens_por_pagina": 100
}
```
