# Backlog posterior ao roadmap KB-00..09

Este backlog registra frentes explicitamente adiadas pelas fases KB-05, KB-07, KB-08 e KB-09. Ele nao altera o criterio de aceite do produto atual. Cada item precisa de fase propria, decisao de arquitetura, evidencia de licenca/proveniencia quando aplicavel e aprovacao de escopo antes da implementacao.

| ID | Frente | Resultado pretendido | Dependencias e criterios de aceite |
|---|---|---|---|
| FUT-01 | Extracao de memoria do jogo | Investigar leitura local de dados relevantes do jogo atraves de interfaces suportadas pelo mGBA, como texto/dialogos ou estado de progresso. | Definir dados e consoles suportados; usar ROM carregada localmente; nunca modificar ROM/saves; associar resultado ao SHA-256 da ROM e versao do core; fixtures homebrew devem provar cada formato; desativado quando o core nao fornecer dados verificaveis. |
| FUT-02 | Extracao de tiles | Inspecionar tiles/graficos usados para localizar texto e facilitar OCR em telas pixeladas. | Usar interfaces/debug APIs suportadas do core, sem implementar PPU; manter coordenadas nativas; comparar tiles com screenshot da mesma sequencia/frame; testar GB/GBC/GBA separadamente; medir custo de CPU/memoria e permitir desligar. |
| FUT-03 | Game Profile Studio | Criar perfis locais por plataforma + SHA-256/revisao da ROM para ROI, preprocessamento OCR, controles e metadados de jogo. | Schema versionado; importar/exportar perfil sem dados pessoais; validar limites de coordenadas contra resolucao nativa; perfis compartilhados nao podem embutir ROM, save ou captura privada; suportar reset e migracao. |
| FUT-04 | SRS | Rever vocabulos salvos com repeticao espacada, intervalos e progresso local. | Agenda SM-2 de quatro notas, versão do algoritmo, dias civis no fuso IANA do perfil com regras determinísticas para DST, histórico de revisão e exportação local estão implementados. Suspensão, arquivo reversível e recuperação de cartões estão implementados em schema v29; exclusão física permanece indisponível para preservar histórico. Não alegar eficácia pedagógica sem estudo. |
| FUT-05 | Gramatica ampliada | Acrescentar padroes gramaticais japoneses versionados e explicacoes ligadas aos tokens. | Cobrir exemplos positivos, negativos e ambiguos; proveniencia/licenca para bases externas; rotular heuristicas e limites; nunca apresentar parser parcial como analise completa ou nivel JLPT oficial. |
| FUT-06 | Acessibilidade | Tornar player e estudo utilizaveis por teclado, leitor de tela, alto contraste, reducao de movimento e escalonamento de texto. | Auditoria WCAG aplicavel ao desktop; foco visivel e ordem logica; nomes/estados acessiveis em controles; verificacoes automatizadas mais validacao manual com tecnologias assistivas; manter jogabilidade sem depender apenas de cor/audio. |
| FUT-07 | Portabilidade | Expandir alem do primeiro alvo Windows x64 mantendo core e dados locais. | Definir matriz de SO/arquiteturas; auditar Tauri, toolchain Rust, ligacao mGBA, audio, caminhos, sidecar OCR e empacotamento por alvo; CI nativa por plataforma; sem declarar suporte antes de build, instalacao e smoke reais. |

## Ordem sugerida

1. Game Profile Studio estabelece os contratos de configuracao por ROM e resolucao nativa.
2. Extracao de tiles e memoria dependem de prototipos homebrew e medicao do mGBA; podem avancar em paralelo somente apos os contratos de perfil.
3. SRS e gramatica ampliada podem ser especificados independentemente, preservando provenance e versao dos resultados.
4. Acessibilidade deve acompanhar cada nova interface; auditoria ampla antes de distribucao publica.
5. Portabilidade e um programa transversal com CI/instaladores independentes por alvo.

## Fora do backlog comprometido

Este documento nao autoriza engenharia reversa de protecoes, distribuicao de ROM/BIOS, upload de frames/saves, instalacao automatica de modelos ou alegacoes de licenca/compatibilidade ainda nao verificadas.
