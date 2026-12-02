# ADR-0003: OCR em worker local isolado

- Estado: Aceito como direção; worker ainda não implementado.
- Data: 2026-12-01

## Decisão

Executar OCR em worker Python local isolado para evitar bloquear a UI e limitar falhas/dependências nativas. Definir mensagens versionadas, fila limitada, cancelamento e encerramento limpo. Não enviar frames a serviços externos.

## Dados e validação

Preservar texto bruto separado de texto normalizado/corrigido; fornecer coordenadas na resolução nativa, confiança, proveniência e versão do modelo. Medir precisão/recall e latência em fixtures próprias, incluindo texto pixelado. Verificar disponibilidade de wheels e fixar dependências na fase de implementação.

## Riscos

OCR de fontes pixeladas pode falhar ou exigir pré-processamento; o benchmark deve tornar essa limitação explícita. O worker não deve carregar ROM ou save quando só precisa do frame.
