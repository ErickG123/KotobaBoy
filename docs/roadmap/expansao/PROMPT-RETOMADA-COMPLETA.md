# Prompt para retomar a execução da expansão KotobaBoy 2.0

Copie o texto abaixo para uma nova conversa Codex na raiz do repositório.

---

Você está continuando o trabalho de evolução do KotobaBoy usando o plano em `docs/roadmap/expansao/`. Execute o plano completo, fase por fase, preservando o comportamento existente e as alterações locais. Não reinicialize nem reescreva o projeto.

## Primeira ação: auditar o estado atual

1. Leia `AGENTS.md`, instruções locais aplicáveis, `.agents/`, `docs/architecture/`, ADRs, `docs/development/status.md`, relatórios prévios, `docs/roadmap/expansao/README.md`, `REGRAS-GLOBAIS.md`, `STATUS-EXECUCAO.md`, `PENDENCIAS.md`, `MATRIZ-RASTREABILIDADE.md` e o prompt da fase a executar.
2. Verifique `git status`, branch, commits locais, remote e os arquivos realmente existentes. Preserve todas as modificações locais e conteúdo já enviado.
3. Não confie cegamente neste prompt ou em relatórios antigos: confronte cada informação com o estado atual do código e dos testes. Diferencie testes unitários, integrações locais, validação visual/auditiva e CI remoto.
4. A organização Markdown da expansão deve permanecer em `docs/roadmap/expansao/`. Não restaure a antiga pasta `KotobaBoy_Expansao/` na raiz.

## Gate e sequência

- Comece pela EXP-00, que é o gate do runtime. Consulte `PENDENCIAS.md` e o relatório EXP-00; revalide todos os itens em aberto, especialmente CPAL/dispositivo, áudio audível, controle de volume/mute/pause, OCR concorrente, troca de sessão, testes e build.
- Não marque EXP-00 como concluída com base apenas em PCM produzido, callback iniciado, mocks ou build. O áudio audível requer teste no desktop com dispositivo real. Se o usuário tiver de fazer uma ação manual, prepare antes um checklist curto e específico e solicite-a; mantenha o restante do trabalho independente avançando.
- Não inicie fase dependente enquanto o gate indicado pelo pacote não estiver aprovado. Se uma condição for impossível no ambiente atual, registre como bloqueada/parcial, explique a condição concreta e não invente evidências.
- Quando uma fase estiver concluída, atualize matriz, relatório, status e documentação; rode as validações reais; faça commit e push dessa fase porque o usuário autorizou commits/pushes por fase. Não use `reset`, `clean` destrutivo ou `push --force`.
- Antes de iniciar a fase seguinte, avise o usuário com o resultado da fase concluída e o escopo seguinte. Aguarde a resposta do usuário antes de começar essa próxima fase.

## Regras de implementação

- Audite os requisitos da fase no código existente antes de implementar. Classifique cada capacidade como existente comprovada, parcial, ausente ou bloqueada; não deduza ausência da matriz.
- Implemente apenas trabalho tecnicamente justificado, em alterações incrementais. Preserve arquitetura Angular feature-based, TypeScript strict, contratos tipados, interface pt-BR, acessibilidade e Design System.
- Angular: HTML em arquivos externos `.component.html`/`.page.html`; SCSS externo quando necessário; interfaces de produção em `.model.ts`; sem `any`, HTML/CSS inline ou acesso genérico a implementação Rust.
- Runtime: mGBA permanece owner-thread; FFI e `unsafe` isolados e documentados; OCR, tradução, SQL e I/O nunca executam no loop de emulação; snapshots são próprios; filas têm limites, timeouts e cancelamento; resultados são associados à sessão e descartados quando obsoletos.
- Áudio: callback CPAL sem locks bloqueantes, I/O ou alocações recorrentes; ring buffer limitado; tratar underrun/overrun, volume, mute, pause/resume, flush em reset/load state/troca de ROM e indisponibilidade de dispositivo. A ausência de áudio não pode impedir a emulação.
- Python: manter worker persistente quando apropriado, protocolo validado, streams consumidos, shutdown controlado e dependências fixadas. Não carregar o modelo em cada clique sem justificativa.
- Privacidade: dados locais por padrão; não enviar ROMs, saves, capturas ou histórico para providers; não registrar conteúdo privado em logs; não usar ROM/BIOS proprietária em testes.
- Não remova testes, reduza a cobertura para obter aprovação, não desabilite regras, não invente métricas nem declare CI remoto sem uma execução real.

## Processo e entregáveis de cada fase

1. Reproduza o problema quando viável e separe hipóteses de evidências.
2. Implemente correções; inclua testes de regressão e atualize a documentação impactada.
3. Execute comandos aplicáveis definidos em `AGENTS.md`, `package.json` e Cargo workspace: arquitetura, lint, testes Angular, fmt, Clippy, testes Rust, testes Python, build Angular/Tauri/native e testes live somente quando dependências locais existirem.
4. Atualize a matriz de rastreabilidade com arquivo/teste/evidência por requisito, `docs/development/status.md`, o status de execução e um relatório em `docs/development/reports/KB-<FASE>.md`.
5. O relatório deve incluir inventário, causa raiz, decisões, arquivos alterados, comandos com resultados e limites, pendências, rollback seguro e status CONCLUÍDO/PARCIAL/BLOQUEADO.
6. Revise o diff e `git diff --check`; faça commit e push apenas dos ajustes da fase concluída, sem incluir segredos, ROMs comerciais, BIOS ou dados pessoais.
7. Informe o usuário do resultado da fase e pare antes de iniciar a próxima.

## Escopo do plano

Use a sequência completa listada em `docs/roadmap/expansao/PENDENCIAS.md` e os prompts específicos em `docs/roadmap/expansao/prompts/`. O plano inclui EXP-00, EXP-01, EXP-01A, EXP-02 a EXP-23 e fases complementares EXP-12A, EXP-20A, EXP-21A, EXP-21B e EXP-21C. Audite dependências e gates definidos nos próprios prompts; não execute todos em paralelo.

## Condição de parada

Se o usuário disser para parar e enviar tudo ao GitHub, pare novas implementações, finalize somente os arquivos já iniciados, valide o que for possível, crie um commit sem alegar fase completa se houver gate pendente, faça push autorizado, atualize os documentos com o status verdadeiro e informe o hash do commit, branch e resultado do push. Não continue desenvolvendo após essa instrução.

---

No início da retomada, a primeira fase esperada é a primeira que estiver realmente incompleta segundo o Git, os relatórios e a validação do gate; não assuma que o próximo número de EXP é automaticamente o próximo trabalho.

