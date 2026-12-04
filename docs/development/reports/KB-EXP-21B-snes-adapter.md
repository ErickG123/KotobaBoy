# KB-EXP-21B — Adapter SNES

**Status: BLOQUEADO.** Nenhum core SNES foi adicionado, baixado ou anunciado como suportado.

## Auditoria de candidatos

- Snes9x upstream declara uso/distribuição sem custo para fins não comerciais e pede permissão aos titulares para uso comercial; o README upstream publica seus próprios builds, mas isso não prova ABI estável adequado ao runtime do KotobaBoy. Fonte primária: [LICENSE oficial do Snes9x](https://github.com/snes9xgit/snes9x/blob/master/LICENSE) e [repositório oficial](https://github.com/snes9xgit/snes9x).
- bsnes upstream contém `GPLv3.txt` e código sob GPLv3, o que exigiria análise de distribuição/integração antes de qualquer empacotamento. Fonte primária: [repositório oficial libretro/bsnes](https://github.com/libretro/bsnes).
- Nenhum dos dois foi compilado para este workspace, ligado ao adapter ou validado com ROM homebrew, saída CPAL, saves, estados, timing ou shutdown.

## Gate de desbloqueio

Escolher um candidato com compatibilidade de licença para a distribuição pretendida; fixar revisão e checksums; documentar ABI/core ownership e threading; integrar em crate isolado; testar fixture homebrew autorizada de imagem/áudio/input e instalação limpa. O sistema não distribui ROMs/BIOS. Sem essas evidências, manter apenas GB/GBC/GBA via mGBA.

## Auditoria adicional da retomada — 2026-12-03

A leitura da licença oficial atual confirmou que a distribuição do Snes9x é concedida para fins não comerciais, o port Libretro não recebe direitos comerciais e usuários comerciais devem buscar permissão dos titulares. Nenhuma autorização específica para KotobaBoy está registrada. O texto foi revisado no upstream: https://github.com/snes9xgit/snes9x/blob/master/LICENSE (trechos sobre port Libretro e uso comercial).

O candidato bsnes/libretro é GPLv3 conforme o repositório oficial consultado: https://github.com/libretro/bsnes. Uma distribuição combinada exigiria revisão de cumprimento da licença e de entrega de código-fonte. Nenhum candidato foi fixado, compilado ou testado neste workspace; nenhum adapter/capacidade SNES foi criado. **BLOQUEADO**, condicionado a autorização/seleção legal, ABI verificável, build Windows reprodutível e fixture homebrew para vídeo/áudio/input/save.

## Revalidação de gate — 2026-12-03

Após o check/build completos atuais (schema v24; 182 TypeScript, Angular 164/164, workspace Rust; Tauri Release), as condições de bloqueio de 21B/21C não mudaram. Nenhum adapter, firmware, jogo ou core adicional foi baixado/integrado. EXP-21B continua bloqueada por licença/autorização e ausência de ABI/build/fixture. EXP-21C continua bloqueada por revisão de GPLv3, firmware autorizado, ABI/build e fixtures de duas telas/touch. Não anunciar suporte.
