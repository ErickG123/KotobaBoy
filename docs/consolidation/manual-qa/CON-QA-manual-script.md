# Roteiro Consolidado de QA Manual e Hardware — KotobaBoy 2.0

Este roteiro consolida todos os critérios que exigem validação humana ou hardware físico e que **não** podem ser aprovados exclusivamente por mocks ou automação headless.

| ID | Fase | Funcionalidade | Prioridade | Pré-requisitos / Hardware | Passos principais | Resultado esperado | Status |
|---|---|---|---|---|---|---|---|
| MQA-001 | EXP-00 | Saída audível de áudio (build atual) | Alta | Binário instalado + alto-falante/fone | Abrir ROM GB/GBA, ajustar volume e alternar Mute/Ativar áudio | Áudio audível sem chiado contínuo; mute silencia imediatamente | PENDING |
| MQA-002 | EXP-00 | Desconexão e reconexão de dispositivo CPAL | Alta | Dispositivo de áudio removível (USB/BT) | Desconectar fone/DAC durante jogo ativo e reconectar | Emulação não trava; Configurações mostra erro real se indisponível | PENDING |
| MQA-003 | EXP-01 | Gamepad físico, calibração e deadzone | Alta | Controle XInput/DirectInput | Mapear botões/eixos em `/emulator`, calibrar centro e testar gameplay | Botões e analógico respondem conforme perfil por ROM sem drift | PENDING |
| MQA-004 | EXP-01 / EXP-10 | Fullscreen, escala inteira e DPI Windows | Média | Monitor 1080p/1440p com escala >100% | Alternar tela cheia, arrastar legenda DOM e capturar PNG composto | Proporção intacta; OCR usa framebuffer bruto sem legenda | PENDING |
| MQA-005 | EXP-05 / EXP-07 | Fluxo visual de revisão, modos JLPT e pausa | Média | ROM + diálogos salvos | Alternar Manual/Assistido/Imersão/Estudo/JLPT e revisar tradução | UI atualiza sem perder intenção de pausa do usuário | PENDING |
| MQA-006 | EXP-11 | TTS japonês real, microfone e ducking | Média | Microfone + saída de áudio | Reproduzir fala `ja-JP` durante jogo e testar shadowing consentido | Áudio do jogo reduz (ducking) e restaura ao encerrar fala | PENDING |
| MQA-007 | EXP-12A | Escrita de kanji com caneta/toque | Baixa | Mesa digitalizadora ou tela touch | Desenhar kanji em `/kanji-handwriting` e exportar SVG/PNG | Traços suaves, contagem correta e export local íntegro | PENDING |
| MQA-008 | EXP-12 | Importação de pacote no Anki Desktop | Baixa | Anki instalado localmente | Exportar cartões e importar no Anki | Cartões, leituras e campos importados corretamente | PENDING |
| MQA-009 | EXP-20A | Companion Mobile PWA em dispositivo físico | Baixa | Celular Android/iOS + host HTTPS | Importar pacote JSON exportado no desktop, revisar offline e reimportar | Revisões offline sincronizam por merge causal sem perda | PENDING |
| MQA-010 | EXP-22 / EXP-23 | Instalação limpa, upgrade e desinstalação NSIS | Alta | Instalador NSIS sobre instalação anterior | Instalar versão 2.0 sobre instalação prévia com dados de teste | Dados SQLite/saves preservados após migration até schema v31 | PENDING |
