# KB-EXP-03 — OCR Lab, glifos e múltiplas regiões

**Status: PARCIAL** · Atualizado em 2026-12-02

## Implementado

- Página separada do jogo em `/ocr-lab`, com importação explícita de PNG/JPEG/WebP local, limites de 20 MiB, 16 megapixels e 8192 pixels por lado.
- Seleção de até 32 regiões na resolução original, correção geométrica e ordem de execução, prévia processada com os seis modos existentes, execução sequencial no worker Manga OCR, cancelamento, texto original e correção manual em memória.
- Limite de saída processada por região (12 megapixels) e liberação de URLs/canvas temporários. Imagens e correções não são persistidas ou enviadas a provedores externos.

## Evidência

- `npm run check`: passou; 34 testes Angular, arquitetura, lint, formatação, Clippy e testes do workspace Rust.
- `npm run build`: passou com rota lazy `ocr-lab-page`. O orçamento de estilos da página do emulador continua com aviso, já registrado em KB-EXP-01A.
- Testes de geometria cobrem arrasto em direções diferentes, mapeamento para pixels nativos e rejeição/clamp nos limites.

## Limites e próximos passos

- Não foram adicionados PaddleOCR/Tesseract, comparação de providers, dataset/holdout, CER, latência p50/p95, export de métricas ou benchmark real.
- Banco de glifos, correspondência de templates, desambiguação, versionamento persistido e desfazer/limpar aprendizado não foram implementados. Correção no laboratório é temporária.
- Não houve teste visual de imagem importada nem OCR real em múltiplas regiões; confirmar na rodada de QA solicitada pelo usuário.
