# Instruções do repositório KotobaBoy

## Objetivo e escopo
Aplicativo desktop local-first para aprendizado de japonês com jogos GB/GBC/GBA, usando Angular standalone, TypeScript strict, SCSS, Tauri 2, Rust stable MSVC, mGBA nativo, SQLite, Lindera e worker Python isolado para OCR. Windows x64 é o primeiro alvo; preserve portabilidade. Não implemente CPU/PPU próprios.

## Regras de trabalho
- Antes de modificar, inspecione Git, arquivos, toolchains e documentação. Preserve alterações existentes. Não use `reset --hard`, `clean` destrutivo, force push ou commits sem solicitação. Não crie projeto dentro de outro acidentalmente.
- Prefira fontes oficiais e versões estáveis compatíveis. Fixe versões, tags/commits, hashes e dependências transitivas quando aplicável. Não use branch flutuante em builds reproduzíveis, downloads de binários aleatórios ou scripts remotos não revisados.
- Execute apenas passos permitidos. Se faltar autorização administrativa, rede, reinício, SDK ou ROM de teste, registre o bloqueio e o comando exato. Não contorne permissões, desabilite proteções ou instale dependências globais sem necessidade. Não simule sucesso.
- Não baixe, distribua nem commite ROMs comerciais, BIOS proprietárias ou assets protegidos. Use homebrew autorizado e fixtures próprias; ROM pessoal somente por importação local explícita. Sem telemetria por padrão; não envie frames, ROMs ou saves a terceiros.
- Angular feature-based; Cargo workspace em Rust; contratos tipados; erros estruturados; DI por interfaces somente com necessidade concreta; módulos pequenos e coesos. UI em pt-BR, textos japoneses preservados e ícones em vez de emojis.
- Rust seguro por padrão. Restrinja `unsafe` ao adaptador FFI e documente invariantes, lifetimes e threading. Não bloqueie a thread de UI; use filas limitadas e cancelamento. Mantenha capabilities Tauri mínimas, CSP e sem acesso genérico a shell/filesystem remoto.
- Scripts PowerShell idempotentes com `-WhatIf` ou modo check quando pertinente, saída clara, exit codes, suporte a caminhos com espaços e logs sem segredos.
- Ao terminar cada fase, rode os testes disponíveis, registre comandos reais e resultados em `docs/development/reports/KB-XX.md`, atualize `docs/development/status.md` e README se necessário. Classifique CONCLUÍDA, PARCIAL ou BLOQUEADA; liste arquivos, versões, riscos, pendências, evidências e próximos comandos. Não chame mocks de integração real. Não avance de fase sem solicitação.

## Convenções de dados
- Identifique ROMs por SHA-256; perfil por plataforma + hash/revisão.
- Guarde coordenadas na resolução nativa.
- Mantenha diálogo bruto separado de texto normalizado/corrigido.
- Marque níveis JLPT como estimativas; registre proveniência e versão em todos os resultados.

## Segurança e privacidade
Trate ROMs, saves, frames e dados pessoais como locais. Não inclua conteúdo privado em logs, telemetria ou relatórios. Dependências externas devem ficar em diretórios ignorados ou submodule fixado. Ignore modelos, cache, ROMs, saves, `target/`, `dist/` e `.env`.
