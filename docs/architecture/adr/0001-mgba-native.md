# ADR-0001: mGBA nativo por C shim e Rust FFI

- Estado: Aceito como direção; integração ainda não implementada.
- Data: 2026-12-01

## Contexto

O produto precisa emular GB/GBC/GBA localmente. Uma integração nativa evita um protocolo de processo para o caminho quente de frames/áudio, mas cria riscos de ABI, ownership e threading.

## Decisão

Usar mGBA nativo através de um C shim pequeno, versionado e compilado contra uma tag/commit fixo, e expor uma superfície FFI mínima em `emulator-mgba-sys`. Encapsular `unsafe` no adaptador Rust. Não implementar CPU/PPU próprios. Não adotar branch móvel em builds reproduzíveis.

## Alternativa e critério de fallback

Libretro é alternativa somente se um bloqueio técnico comprovado impedir a integração mGBA proposta. Registrar evidências de incompatibilidade/licença/build e novo ADR antes de trocar; não substituir silenciosamente.

## Riscos e validação

- ABI/headers divergentes: gerar bindings a partir dos headers da mesma revisão e validar símbolos/arquiteturas no build.
- Ownership e callbacks: documentar lifetimes/invariantes, testar criação, execução e encerramento repetidos.
- Threading e timing de áudio/vídeo: definir afinidade e filas limitadas; medir latência e estabilidade com homebrew autorizado.
- Licença e redistribuição: revisar licença da revisão exata e dependências antes de empacotar.

## Consequências

O shim reduz a superfície C, mas exige manutenção por versão e validação nativa Windows/MSVC. Nenhuma compatibilidade foi comprovada nesta fase.
