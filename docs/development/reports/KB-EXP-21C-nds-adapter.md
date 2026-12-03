# KB-EXP-21C — Adapter Nintendo DS

**Status: BLOQUEADO.** O produto não declara suporte a Nintendo DS; mGBA continua limitado a GB/GBC/GBA.

## Auditoria

O repositório oficial melonDS é GPL-3.0; isso demanda revisão da distribuição e da arquitetura de integração antes do empacotamento. O código upstream contém caminhos de verificação/carregamento de BIOS/firmware e distingue FreeBIOS/direct boot de boot por firmware. Fontes primárias: [LICENSE do melonDS](https://github.com/melonDS-emu/melonDS/blob/master/LICENSE), [código de verificação de firmware](https://github.com/melonDS-emu/melonDS/blob/master/src/frontend/qt_sdl/EmuInstance.cpp), [código NDS](https://github.com/melonDS-emu/melonDS/blob/master/src/NDS.cpp).

Nenhum core foi integrado ou validado com duas telas, toque, input, áudio, OCR por ROI, saves, firmware do usuário ou instalação limpa. Nenhum firmware ou jogo foi baixado.

## Gate de desbloqueio

Revisão de licença, firmware legalmente fornecido/importado, build Windows reproduzível e adapter separado; fixtures homebrew autorizadas para layout/touch/saves; validação que mantém GBA/GBC sem regressão. Não criar caminhos de import que contornem proteção de firmware.
