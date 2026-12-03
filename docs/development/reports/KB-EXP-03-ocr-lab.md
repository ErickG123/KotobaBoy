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

## CER manual e exportação local (2026-12-03)

O resultado por região agora aceita texto de referência autorizado, com limite de 2.048 code points. O CER usa Levenshtein em code points Unicode exatos: não normaliza NFC/NFKC, não remove espaços nem pontuação; dakuten, kana/kanji variants e pontuação são comparados literalmente. Referência vazia ou texto fora do limite retorna indisponível. O painel mostra CER bruto e corrigido.

O comando **Exportar métricas JSON** baixa schema v1 com motor local, timestamp, tamanho da imagem, pré-processamento, coordenadas nativas, textos OCR/corrigido/referência, CER e latência. Não inclui pixels nem nome/caminho do arquivo de origem; a exportação é iniciada pelo usuário e tem limite de 2 MiB. Imagem e correções seguem temporárias na sessão.

Evidência observada: testes cobrem diferença de dakuten precomposto/decomposto, pontuação, entrada vazia e limites. `npm run check` passou: arquitetura 172 TypeScript/9 testes, lint/formato, Angular 149/149, Clippy e 114 testes Rust; três integrações live OCR/Ollama foram ignoradas. `npm run build` passou Angular production e Tauri Release locked. O build mantém aviso SCSS do emulador de 11,16 KiB frente a 8 KiB.

EXP-03 permanece PARCIAL: não há corpus autorizado train/holdout, comparação real de providers, métricas p50/p95/memória, benchmark de qualidade, segmentação/armazenamento de glifos ou teste visual e OCR real de múltiplas regiões no app instalado. O CER individual é uma métrica de edição para a referência digitada, não uma estimativa de acurácia geral.
