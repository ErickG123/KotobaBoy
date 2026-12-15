# Workflow: Correção de Bug (Bugfix)

1. Reproduzir o problema com teste ou comando observável e identificar a causa raiz.
2. Ler as regras aplicáveis em `.agents/rules/` (ex.: `runtime-and-ffi.md` para áudio/OCR, `playwright.md` para E2E).
3. Criar teste de regressão que falhe antes da correção sempre que viável.
4. Implementar a correção mínima e coesa sem quebrar contratos existentes.
5. Validar o cenário original e as suítes relacionadas; registrar evidências reais.
