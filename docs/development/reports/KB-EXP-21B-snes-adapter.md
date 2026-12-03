# KB-EXP-21B — Adapter SNES

**Status: BLOQUEADO.** Nenhum core SNES foi adicionado, baixado ou anunciado como suportado.

## Auditoria de candidatos

- Snes9x upstream declara uso/distribuição sem custo para fins não comerciais e pede permissão aos titulares para uso comercial; o README upstream publica seus próprios builds, mas isso não prova ABI estável adequado ao runtime do KotobaBoy. Fonte primária: [LICENSE oficial do Snes9x](https://github.com/snes9xgit/snes9x/blob/master/LICENSE) e [repositório oficial](https://github.com/snes9xgit/snes9x).
- bsnes upstream contém `GPLv3.txt` e código sob GPLv3, o que exigiria análise de distribuição/integração antes de qualquer empacotamento. Fonte primária: [repositório oficial libretro/bsnes](https://github.com/libretro/bsnes).
- Nenhum dos dois foi compilado para este workspace, ligado ao adapter ou validado com ROM homebrew, saída CPAL, saves, estados, timing ou shutdown.

## Gate de desbloqueio

Escolher um candidato com compatibilidade de licença para a distribuição pretendida; fixar revisão e checksums; documentar ABI/core ownership e threading; integrar em crate isolado; testar fixture homebrew autorizada de imagem/áudio/input e instalação limpa. O sistema não distribui ROMs/BIOS. Sem essas evidências, manter apenas GB/GBC/GBA via mGBA.
