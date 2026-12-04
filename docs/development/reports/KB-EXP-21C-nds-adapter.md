# KB-EXP-21C — Adapter Nintendo DS

**Status: BLOQUEADO.** O produto não declara suporte a Nintendo DS; mGBA continua limitado a GB/GBC/GBA.

## Auditoria

O repositório oficial melonDS é GPL-3.0; isso demanda revisão da distribuição e da arquitetura de integração antes do empacotamento. O código upstream contém caminhos de verificação/carregamento de BIOS/firmware e distingue FreeBIOS/direct boot de boot por firmware. Fontes primárias: [LICENSE do melonDS](https://github.com/melonDS-emu/melonDS/blob/master/LICENSE), [código de verificação de firmware](https://github.com/melonDS-emu/melonDS/blob/master/src/frontend/qt_sdl/EmuInstance.cpp), [código NDS](https://github.com/melonDS-emu/melonDS/blob/master/src/NDS.cpp).

Nenhum core foi integrado ou validado com duas telas, toque, input, áudio, OCR por ROI, saves, firmware do usuário ou instalação limpa. Nenhum firmware ou jogo foi baixado.

## Gate de desbloqueio

Revisão de licença, firmware legalmente fornecido/importado, build Windows reproduzível e adapter separado; fixtures homebrew autorizadas para layout/touch/saves; validação que mantém GBA/GBC sem regressão. Não criar caminhos de import que contornem proteção de firmware.

## Auditoria adicional da retomada — 2026-12-03

A licença oficial atual contém GNU GPL versão 3: https://github.com/melonDS-emu/melonDS/blob/master/LICENSE. Não há análise de distribuição aprovada, revisão fixada com build Windows, ABI ou firmware DS legal disponível para teste. Nenhum core/firmware/jogo foi baixado ou integrado. As provas obrigatórias de duas telas, touch, áudio, OCR por tela, save/restore e regressão GBA permanecem sem evidência. **BLOQUEADO**, condicionado a revisão legal, requisitos e import explícitos de firmware autorizado, build reproduzível e fixtures homebrew.

## Revalidação de gate — 2026-12-03

O check/build completo atual passou (schema v24, Angular 164/164, workspace Rust e Tauri Release), sem adicionar dependência de SNES. Isso não reduz o bloqueio: licença/autorização, ABI, build Windows e fixture homebrew continuam necessários antes de suporte anunciado.
