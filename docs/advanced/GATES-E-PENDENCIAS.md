# Gates e pendências históricas

Este documento é um mapa de encaminhamento, não uma nova auditoria. ADV não substitui CON. ADV-00 deve reconciliar a lista com o código e relatórios atuais; as fases abaixo somente complementam o que faltar.

| Pendência informada | Fase responsável ou integração | Evidência necessária |
|---|---|---|
| Áudio, OCR concorrente e benchmark pareado | ADV-05/21/22, CON-02 | Frames e consumo PCM durante OCR real, áudio audível verificado separadamente, baseline comparável |
| Rewind, slots, kbst, filtros, gamepad | ADV-05/22, CON-02 | Restauração observável, QA de hardware |
| Gravação A/V | ADV-21, CON-03 | ADR/licenças, streams, timestamps, drift e reprodução |
| Detecção, corpus, OCR Lab, glifos | ADV-02/03/04/05 | Holdout independente, CER, precision/recall, falsos positivos e latência |
| VRAM/OAM, hooks e perfis | ADV-02/03 | Decoders por console, bounds, fixture runner, extração real ou bloqueio |
| Tradução, contexto, assistência e conhecimento | ADV-06/11/12 | Isolamento, revisões, pausa, revelações sem atribuição artificial |
| JLPT, gramática, dialetos, flexões, sense keys | ADV-06/07/08/09/22 | Licença, proveniência, corpus e revisão humana; desconhecido explícito |
| Overlay, DPI e PNG opt-in | ADV-14/16/21/22 | Comparação real, framebuffer OCR original |
| TTS, waveform, shadowing, ducking | ADV-06/19/22 | Motor/voz licenciados, PCM real, QA de mic e voz |
| Exercícios, rubricas, mídia, Anki, kanji | ADV-06/09/10/22 | Rubricas versionadas e revisadas, reprocessamento, QA físico |
| Timeline e replay | ADV-04/05/16 | Branching e restauração; determinismo medido |
| Recomendações e analytics | ADV-01/06/22 | Cobertura observada versus integral, fuso/DST, export real |
| Companion e antisspoiler | ADV-10/11/12/22 | Rubrica, consentimento, streaming, cancelamento, limites de contexto |
| Developer Studio | ADV-02/03/17/21 | Visualizadores reais, IPC, CPU/RSS e CER |
| Catálogo assinado e runtime OCR | ADV-19 | Transação, rollback, autenticação, Windows limpo |
| Portable Mode e backups externos | ADV-16 | Fault injection, integridade e recuperação |
| Segunda tela, LAN/PWA e mobile | ADV-14/22, CON-14 | Pareamento autenticado, conflitos, HTTPS autorizado, QA físico |
| Fontes de leitura | ADV-11/16/22, CON-15 | Contexto por capítulo, lifecycle, CSP e workers |
| Plugins executáveis | CON-16 / ADV-23 | Sandbox Windows, mediação, limites, revogação; manter bloqueio até prova |
| SNES e Nintendo DS | CON-17 / ADV-23 | Revisão legal, ABI, build, fixtures autorizadas e firmware quando necessário |
| Quality Gate e release | ADV-18/22/23 | CI remoto real, upgrade instalado, QA manual, legal, assinatura e aprovação |

## Gates independentes

- Hardware: gamepad, caneta/toque, microfone, TTS/áudio audível, desconexão de dispositivo, multi-monitor e DPI físico. Automação parcial não substitui observação física.
- Dados: corpus autorizado, splits independentes, bases JLPT/sense keys e revisão linguística/pedagógica humana. Não fabrique ground truth.
- Legal: verificar licenças efetivas de código e conteúdo, inclusive distribuição; manter novos consoles e plugins bloqueados até aprovação adequada.
- Distribuição: assinatura de produção real, upgrade NSIS, Windows limpo, CI remoto do commit candidato, aprovação explícita. Sem publicação automática.

## Decisão

Só atualize um estado para VERIFIED quando os critérios e evidências da fase original e do ADV correspondente forem atendidos. Se a revisão histórica não for reproduzível, registre BASELINE_UNAVAILABLE. Escopo de release alternativo exige autorização; não retire funcionalidades silenciosamente.
