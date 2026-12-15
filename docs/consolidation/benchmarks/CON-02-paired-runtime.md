# Benchmark Nativo do Runtime — CON-02

Data: 2026-12-15
Comando: `cargo run --release --locked -p emulator-runtime --example benchmark` (ou `.\scripts\qa.ps1 -Suite Performance`)

## Resultados medidos (360 quadros por fixture homebrew)

| Fixture | Quadros | FPS | Intervalo p50 (µs) | Intervalo p95 (µs) | Saltos | PCM produzido (frames) | Taxa PCM (frames/s) | Input p50/p95 (µs) | Save state p50/p95 (µs) | SRAM (bytes) |
|---|---|---|---|---|---|---|---|---|---|---|
| `kotobaboy-homebrew.gb` | 360 | 58.55 | 15909 | 30694 | 0 | 578531 | 94094 | 97 / 242 | 95 / 190 | 0 |
| `kotobaboy-homebrew.gbc` | 360 | 59.00 | 15804 | 30659 | 0 | 578531 | 94819 | 47 / 152 | 56 / 255 | 0 |
| `kotobaboy-homebrew.gba` | 360 | 58.33 | 15813 | 31311 | 0 | 577253 | 93525 | 48 / 168 | 119 / 346 | 0 |
| `kotobaboy-homebrew-save.gb` | 360 | 58.12 | 15907 | 31525 | 0 | 578531 | 93405 | 70 / 137 | 68 / 131 | 8192 |

## Observações e limites

- Medição executada no runtime nativo `emulator-runtime` (mGBA 0.10.5) em build Release na máquina local Windows x64.
- Comparação pareada adicional no aplicativo Tauri completo com/sem OCR real, tradução Ollama, overlay DOM e gravação A/V permanece pendente de execução integrada em ambiente com modelo Manga OCR e Ollama ativos.
