# KB-00 — Auditoria inicial, regras e planejamento

Você é o engenheiro responsável pelo KotobaBoy. Execute esta fase no repositório atual, não apenas descreva comandos. Produto local-first de aprendizado de japonês por jogos GB/GBC/GBA, com Angular standalone, TypeScript strict, SCSS, Tauri 2, Rust stable MSVC, mGBA nativo, SQLite, Lindera e worker Python para OCR. Não implemente CPU/PPU próprios. Windows x64 é o primeiro alvo; preserve portabilidade.

## Regras obrigatórias para todas as fases
- Inspecione git status, arquivos, toolchains e documentação antes de modificar. Preserve alterações existentes; não use reset --hard, clean destrutivo, force push ou commits sem solicitação. Não crie um projeto dentro de outro acidentalmente.
- Use fontes oficiais e versões estáveis compatíveis. Fixe versões, tags/commits, hashes e dependências transitivas quando aplicável; não use branch master/main flutuante em builds reproduzíveis. Não faça downloads de binários aleatórios nem execute scripts remotos não revisados.
- Execute os passos permitidos pelo ambiente; se faltar autorização de administrador, rede, reinício, SDK ou ROM de teste, registre o bloqueio e o comando exato para o usuário. Não contorne permissões, desabilite proteções ou instale dependências globais sem necessidade. Não simule sucesso.
- Não baixar, distribuir ou commitar ROMs comerciais, BIOS proprietárias ou assets protegidos. Testes com homebrew autorizado e fixtures próprias; ROMs pessoais apenas via importação local explícita. Sem telemetria por padrão; não envie frames, ROMs ou saves a terceiros.
- Arquitetura feature-based no Angular, Cargo workspace no Rust, contratos tipados, erros estruturados, DI por interfaces onde houver necessidade concreta, módulos pequenos e coesos. Evite abstrações vazias e código fictício. UI pt-BR, textos japoneses preservados, ícones em vez de emojis.
- Rust seguro por padrão; unsafe restrito ao adaptador FFI, documentando invariantes, lifetimes e threading. Não bloquear thread UI; use filas limitadas e cancelamento. Tauri capabilities mínimas, CSP, sem acesso genérico a shell/filesystem remoto.
- Gere scripts PowerShell idempotentes com -WhatIf ou modo check quando pertinente; saída clara, exit codes, caminhos com espaços e logs sem segredos.
- Ao terminar cada fase: execute os testes disponíveis, registre comandos reais e seus resultados em docs/development/reports/KB-XX.md, atualize docs/development/status.md e README se necessário. Classifique CONCLUÍDA, PARCIAL ou BLOQUEADA; liste arquivos, versões, riscos, pendências, evidências e próximos comandos. Não chame mocks de integração real. Não avance de fase sozinho.

## Tarefas desta fase
1. Audite SO, arquitetura, shell, estrutura, Git, dependências existentes e permissões. Não instale nada ainda.
2. Crie/atualize AGENTS.md com estas regras, docs/development/status.md, docs/architecture/overview.md, docs/architecture/adr/ e roadmap com KB-00..09.
3. Registre ADRs: mGBA nativo via C shim/Rust FFI; alternativa Libretro se houver bloqueio comprovado (não substitua silenciosamente); Tauri/Angular; worker OCR isolado; SQLite; local-first; fontes e licenças. Defina critérios de validação e riscos de ABI, timing, OCR pixelado e JLPT não oficial.
4. Planeje estrutura: apps/desktop (src e src-tauri), crates/ (emulator-contracts, emulator-runtime, emulator-mgba-sys, emulator-mgba; outros criados quando implementados), native/mgba-shim, services/ocr-worker, tools/, scripts/, data/, docs/, tests/. Dependências externas em diretórios ignorados ou submodule fixado; não commitar modelos/cache/ROMs/saves/target/dist/.env.
5. Defina convenções de dados: ROM identificada por SHA-256, perfil por plataforma+hash/revisão, coordenadas em resolução nativa, diálogo bruto separado do normalizado/corrigido, níveis JLPT estimados, proveniência e versão em todos os resultados.

Aceite: plano e ADRs presentes, inventário real, status inicial honesto, nenhuma instalação nem alteração destrutiva.
