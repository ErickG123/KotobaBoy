# KB-EXP-03 — OCR Lab, glifos e múltiplas regiões

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-00, EXP-02.

## Objetivo
Implementar e validar o escopo descrito abaixo no repositório existente, com integração funcional, documentação e evidências reais. Não entregar apenas propostas.

## Instruções obrigatórias para execução pelo Codex

Trabalhe na raiz do repositório KotobaBoy existente (Angular/TypeScript strict/SCSS, Tauri 2, Rust/Cargo Workspace, mGBA, SQLite e worker Python quando aplicável). O prompt é uma especificação de evolução, não afirma que os módulos já existem. Leia AGENTS.md, instruções locais, `.agents/`, ADRs, relatórios das fases anteriores, scripts e manifests. Registre `git status` e preserve alterações locais. Verifique pré-requisitos e rastreie os requisitos desta fase na matriz do pacote; adapte nomes e caminhos à estrutura real. Se uma capacidade já estiver implementada e comprovada, reutilize e teste; se parcial, complete; se ausente, implemente; se bloqueada, explique e não simule. Não crie scaffolds vazios ou refatore módulos alheios sem justificativa.

- Angular feature-based: HTML em `.component.html`, estilos próprios em `.component.scss`, sem template/styles inline em TS; interfaces de produção exclusivamente em `.model.ts`, exceções geradas/`.d.ts` justificadas; contratos e aliases semânticos, TypeScript strict, sem `any` para contornar erros. Componentes delegam I/O a serviços/adapters. Core/shared não importam features. Sem emojis na UI, preserve tokens do Design System e acessibilidade (teclado, foco, contraste, estados reais).
- Rust: mantenha mGBA como motor de GB/GBC/GBA, FFI encapsulada e invariantes de `unsafe` documentadas; verifique APIs na revisão efetiva antes de codificar. Owner thread do core, snapshots independentes, locks curtos, sem I/O/inferência/SQL no loop ou callback de áudio; filas e caches limitados, cancelamento, timeout, shutdown e isolamento por sessão. Python com dependências travadas e worker persistente quando apropriado. Não introduza novos frameworks ou providers sem necessidade.
- Local-first e privacidade: dados por perfil, rede desativável, consentimento explícito para providers externos, nenhum segredo no frontend/logs, nenhum envio de ROM/saves/screenshots ou histórico completo por padrão; verificar licenças de código, dados, modelos e assets. Somente ROMs homebrew/fixtures autorizadas ou arquivos locais legalmente fornecidos. Não baixar/distribuir ROMs/BIOS proprietárias. Imports/downloads validados, operações destrutivas com confirmação/backup, migrações testadas e reversibilidade quando viável.
- Não invente métricas, confiança de OCR, dados de estudo ou classificações oficiais JLPT; use estados desconhecido/indisponível e fontes reais. IA é apoio, não autoridade. Não remova testes, desabilite lint, force downgrade global ou declare CI remoto verde sem execução. Não faça commits, pushes, tags, releases públicas ou instalações privilegiadas sem autorização aplicável.

### Fluxo de entrega
1. Inventário: identifique arquivos, módulos, contratos, dependências, testes e baseline; reproduza problemas e indique hipóteses versus evidência. Registre plano curto e dependências efetivas.
2. Especifique alterações (estado, invariantes, schema/migração, mensagens de erro, UX e testes), implemente incrementalmente, mantendo contratos existentes ou migração documentada. Atualize documentação e regras de agentes apenas se necessário; regras essenciais também devem ser verificáveis por lint/AST/testes.
3. Execute comandos reais definidos pelo repo. Quando aplicável: lint/architecture e typecheck Angular, unit/E2E, build frontend, `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --locked -- -D warnings`, `cargo test --workspace --locked`, testes Python e build Tauri/native. Ajuste features compatíveis; não trate comando ilustrativo como script existente. Valide desktop real e diferencie mocks, testes locais e CI remoto. Use imagens/ROMs de teste legais; não envie dados privados em evidências.
4. Produza relatório em caminho coerente com a convenção existente (sugestão abaixo), com arquivos alterados, requisito → implementação → teste/evidência, comandos e códigos de saída, limitações, decisões, migrations, pendências, rollback e status `CONCLUÍDO`, `PARCIAL` ou `BLOQUEADO`. Só marque CONCLUÍDO se todos os requisitos obrigatórios aplicáveis tiverem evidência. Em caso de blocker, conclua partes independentes seguras e não avance dependentes sem aprovação técnica. Não invente execução.

## Especificação específica da fase

### Especificação e implementação
- Crie laboratório separado da partida: importação de imagem autorizada ou snapshot, visual original/processado lado a lado, seleção de uma ou mais regiões com zoom pixel-perfect, ordem de leitura, texto horizontal/vertical quando suportado, edição e comparação de resultados. Coordenadas sempre na resolução original; clamp e validação de bounds. Perfis podem definir diálogo, menu, status e regiões adicionais, com prioridade e regras próprias.
- Providers Manga OCR e alternativas (PaddleOCR/Tesseract somente quando compatíveis e instalados; não presumir suporte ou precisão). Defina capacidade, versão, timeout e erros; pipeline configurável de crop, upscaling nearest-neighbor, grayscale, contraste, threshold e outras etapas opcionais. Compare por CER com normalização explicitada (preservar dakuten, pontuação e variantes), latência p50/p95, memória e cold/warm. Separe dataset treino/calibração de holdout; não publicar imagens protegidas sem permissão.
- Banco de glifos por jogo/fonte/revisão: armazene imagem normalizada/hash/label confirmado, proveniência e versão. Segmente apenas se a fonte permitir; rejeite ambiguidades por threshold e margem; não confundir kana, kanji semelhantes ou glifos compostos. Correções textuais não implicam segmentação certa. Use matching de templates antes de retreino; fallback OCR e edição manual. Não sobrescreva texto original, mantenha versões e opção de desfazer/limpar aprendizado.
- Permita processamento multi-ROI independente e ordenação de resultados, compartilhando snapshot e fila limitada; evitar duplicação e saturação. Tela de comparação com export JSON/CSV de métricas e configuração, sem imagens por padrão.
### Contratos e persistência
`OcrProviderCapabilities`, `PreprocessPipeline`, `RegionProfile`, `OcrRun`, `OcrCorrection`, `GlyphTemplate`, `BenchmarkCase`; guardar versão do engine/modelo, pipeline, ground truth autorizado, raw/corrected, confidências apenas reais e origem. Migration e exclusão de assets órfãos.
### Testes e aceite
Teste crop fora da tela, mapeamento de zoom, regiões sobrepostas, leitura vertical suportada, falha de provider, cancelamento, correção/reversão, glifos conflitantes e fallback. CER reproduzível em corpus holdout (método e tamanho reportados); benchmark comparativo real, sem afirmar melhora se não comprovada. Valide OCR multi-região com emulação ativa e zero alterações no frame bruto.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-03-ocr-lab.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
