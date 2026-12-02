# KotobaBoy — expansão funcional 2.0

**Pacote de execução para Codex — 24 fases principais + 6 complementares (30 prompts).**

Este pacote complementa o bootstrap KB-00..09 e as revisões de CI, visual, estrutura e runtime. Mantém Angular feature-based, Tauri 2, Rust, mGBA, SQLite e OCR local. Não contém implementação do projeto, ROMs, binários, instaladores ou credenciais. As capacidades existentes precisam ser identificadas no repositório real.

## Como utilizar

1. Extraia o ZIP. Abra a raiz real do KotobaBoy no Codex. Use `REGRAS-GLOBAIS.md` como referência e envie `prompts/EXP-00-runtime-stabilization.md` integralmente primeiro. Cada prompt já incorpora as regras essenciais, por isso funciona individualmente.
2. Este pacote já está em `docs/roadmap/expansao/`; mantenha a matriz e os relatórios atualizados neste diretório e em `docs/development/`. Execute uma fase de cada vez. Não envie todos os prompts em paralelo.
3. Leia o relatório e os testes da fase anterior; se uma dependência obrigatória estiver bloqueada, não inicie fases dependentes. Se a capacidade existir, valide e reutilize em vez de recriar.
4. A ordem abaixo é recomendada. Fases complementares são parte do pacote completo e têm gates independentes: execute-as quando as dependências estiverem comprovadas. Para release principal, não é necessário incorporar consoles adicionais; para declarar o escopo completo, todas as capacidades solicitadas devem ser comprovadas ou registradas como pendentes.
5. Ao final de cada fase, atualize o status da matriz com referências aos arquivos e evidências. Use `EXP-22` para verificar todo o escopo selecionado e `EXP-23` somente após os gates de segurança, dados e runtime.

## Ordem de execução

| Fase | Objetivo | Pré-requisitos |
|---|---|---|
| [EXP-00](prompts/EXP-00-runtime-stabilization.md) | Estabilização e inventário do runtime | Bootstrap existente; nenhum EXP anterior |
| [EXP-01](prompts/EXP-01-emulator-experience.md) | Experiência avançada de emulação | EXP-00 |
| [EXP-01A](prompts/EXP-01A-recording-cheats.md) | Gravação de vídeo e gerenciamento de cheats | EXP-01 |
| [EXP-02](prompts/EXP-02-smart-dialogue-detection.md) | Detecção automática de diálogos | EXP-00, EXP-01 para eventos de ciclo de vida |
| [EXP-03](prompts/EXP-03-ocr-lab.md) | OCR Lab, glifos e múltiplas regiões | EXP-00, EXP-02 |
| [EXP-04](prompts/EXP-04-advanced-game-profiles.md) | Perfis avançados, leitura de memória e tiles | EXP-01, EXP-02, EXP-03 |
| [EXP-05](prompts/EXP-05-translation-memory.md) | Memória de tradução e glossários | EXP-00, EXP-03; EXP-04 para perfis especializados |
| [EXP-06](prompts/EXP-06-context-engine.md) | Contexto da aventura, personagens e antisspoiler | EXP-04, EXP-05 |
| [EXP-07](prompts/EXP-07-progressive-assistance.md) | Assistência progressiva e imersão adaptável | EXP-05, EXP-06 |
| [EXP-08](prompts/EXP-08-knowledge-engine.md) | Mapa pessoal de conhecimento linguístico | EXP-07, EXP-05 |
| [EXP-09](prompts/EXP-09-advanced-grammar.md) | Gramática avançada, nuances e caderno | EXP-05, EXP-06, EXP-08 |
| [EXP-10](prompts/EXP-10-translation-overlay.md) | Overlay de tradução e legendas | EXP-02, EXP-05, EXP-07 |
| [EXP-11](prompts/EXP-11-japanese-audio.md) | Áudio japonês para aprendizagem | EXP-00, EXP-05, EXP-07 |
| [EXP-12](prompts/EXP-12-interactive-exercises.md) | Exercícios interativos e revisão espaçada | EXP-07, EXP-08, EXP-09; EXP-11 para exercícios de áudio |
| [EXP-12A](prompts/EXP-12A-kanji-handwriting.md) | Treino de escrita de kanji | EXP-09, EXP-12 |
| [EXP-13](prompts/EXP-13-adventure-timeline.md) | Linha do tempo da aventura e anotações | EXP-01, EXP-06, EXP-08, EXP-12 |
| [EXP-14](prompts/EXP-14-game-difficulty.md) | Dificuldade linguística e recomendações de jogos | EXP-08, EXP-09, EXP-13 |
| [EXP-15](prompts/EXP-15-kotoba-companion.md) | Assistente contextual de aprendizado | EXP-05, EXP-06, EXP-09, EXP-13 |
| [EXP-16](prompts/EXP-16-developer-studio.md) | Developer Studio e inspeção técnica | EXP-03, EXP-04, EXP-01 |
| [EXP-17](prompts/EXP-17-component-manager.md) | Gerenciamento de componentes, modelos e dependências | EXP-00, EXP-03, EXP-05, EXP-11 |
| [EXP-18](prompts/EXP-18-extension-system.md) | Providers e sistema de extensões | EXP-04, EXP-05, EXP-11, EXP-17 |
| [EXP-19](prompts/EXP-19-advanced-analytics.md) | Estatísticas, relatórios e acompanhamento | EXP-08, EXP-12, EXP-13, EXP-14 |
| [EXP-20](prompts/EXP-20-backup-portability.md) | Backup, perfis, portabilidade e privacidade | EXP-13, EXP-17, EXP-19 |
| [EXP-20A](prompts/EXP-20A-second-screen-mobile.md) | Segunda tela e companion mobile | EXP-07, EXP-12, EXP-13, EXP-20 |
| [EXP-21](prompts/EXP-21-content-source-api.md) | Abstração de fontes de conteúdo e estudo independente | EXP-03, EXP-05, EXP-08, EXP-09, EXP-12 |
| [EXP-21A](prompts/EXP-21A-reading-sources.md) | Leitores de mangás, manuais, novels e documentos | EXP-21, EXP-03, EXP-06 |
| [EXP-21B](prompts/EXP-21B-snes-adapter.md) | Expansão de emulação para SNES | EXP-21, EXP-00, EXP-01 |
| [EXP-21C](prompts/EXP-21C-nds-adapter.md) | Expansão de emulação para Nintendo DS | EXP-21, EXP-00, EXP-01; EXP-21B recomendado como experiência, não dependência rígida |
| [EXP-22](prompts/EXP-22-quality-assurance.md) | Consolidação de testes, segurança e desempenho | EXP-00..21 e adicionais selecionados |
| [EXP-23](prompts/EXP-23-release-2-0.md) | Release, empacotamento e distribuição | EXP-22 aprovado para escopo declarado; demais fases selecionadas comprovadas |

## Gates por ciclo

- **Estabilidade (00):** áudio real, OCR real assíncrono, emulação responsiva e governança. Bloqueia etapas que dependem do runtime.
- **Emulação e extração (01–04):** controles, snapshots, OCR e perfis, testes de compatibilidade por console.
- **Motor linguístico (05–09):** tradução, contexto, ajuda, conhecimento e gramática com proveniência.
- **Experiência (10–16):** overlay, áudio de estudo, exercícios, timeline, recomendação, companion e inspetores.
- **Produto e plataforma (17–21):** instalação, providers, analytics, dados e fontes de conteúdo; expansões opcionais com validação separada.
- **Consolidação (22–23):** QA, segurança, instalação limpa, escopo e release verificáveis.

## Referências de navegação e validação

- [Status de execução e gate atual](STATUS-EXECUCAO.md) e [relatório EXP-00](../../development/reports/KB-EXP-00-runtime-stabilization.md).
- [Regras globais](REGRAS-GLOBAIS.md) — convenções, limites e fluxo.
- [Matriz em Markdown](MATRIZ-RASTREABILIDADE.md) e [CSV](MATRIZ-RASTREABILIDADE.csv) — rastreabilidade e situação verificada em 2026-12-02.
- [Modelo de relatório](MODELO-RELATORIO.md) — formato sugerido para evidências.
- [Prompt de retomada](RETOMADA.md) — após interrupção ou troca de contexto.

## Observações

CPAL, FSRS, providers, codecs, modelos, bibliotecas de documentos e cores adicionais são candidatos, não decisões finais: valide a disponibilidade, API, compatibilidade, licença e benefícios na versão real antes de introduzi-los. Metas numéricas são propostas para medir com corpus/hardware explicitados, não resultados obtidos. A versão 2.0 é nome de planejamento; respeite a estratégia de versionamento real. Não há garantia de OCR universal, classificação JLPT oficial, antisspoiler absoluto ou suporte a todos os jogos. SNES e Nintendo DS devem permanecer atrás de gates independentes; não substituir mGBA.

Referências oficiais para o agente consultar conforme necessidade: https://github.com/mgba-emu/mgba ; https://v2.tauri.app/ ; https://angular.dev/ ; https://doc.rust-lang.org/cargo/ ; https://github.com/kha-white/manga-ocr ; https://www.edrdg.org/ ; https://github.com/KanjiVG/kanjivg . Valide versões e licenças na execução; este pacote não realizou pesquisa externa nem testes do repositório.
