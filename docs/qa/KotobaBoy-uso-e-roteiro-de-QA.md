# KotobaBoy — Guia de uso e roteiro de QA

Este roteiro cobre as funcionalidades existentes e as entregas EXP-19 a EXP-21A, incluindo a janela companion da EXP-20A. Registre **Passou / Falhou / Não testado**, versão, máquina e observações. Não use ROM comercial ou BIOS proprietária nos testes; prefira a fixture homebrew do repositório ou conteúdo local autorizado.

## 1. Preparação

- Execute na raiz do repositório `npm run check` e `npm run build`. Os comandos usam toolchain instalado e podem levar alguns minutos.
- Abra `target/release/kotobaboy-desktop.exe` após o build release (ou use o launcher configurado no ambiente).
- Para testar emulação, carregue `tests/fixtures/generated/kotobaboy-homebrew-audio.gb` pela Biblioteca.
- Para testes automáticos, o áudio do PC pode ficar mutado. Para confirmar **som audível**, desmute o Windows e o dispositivo de saída, confira o volume do app e teste um trecho com som contínuo da fixture.
- Para testes OCR live, confirme o worker/modelo local configurado. Os testes da suite que exigem modelos externos podem aparecer como ignorados.

## 2. Uso rápido

### Biblioteca e emulador

1. Abra **Biblioteca** e carregue uma ROM GB/GBC/GBA local autorizada.
2. Em **Emulador**, teste input, pausa/retomada, reset e controles de volume/mute.
3. No painel de aprendizado, capture diálogo, corrija texto, rode análise e confira a origem da sessão.
4. Use a barra lateral para acessar **Histórico**, **Vocabulário**, **Gramática**, **Revisão diária**, **Contexto da aventura** e ferramentas avançadas.

### Estatísticas de estudo (`/analytics`)

1. Crie ou selecione um perfil de estudante.
2. Escolha uma janela de 7, 30, 90 ou 365 dias; opcionalmente filtre por SHA-256 exato da ROM.
3. Confira exposições, consultas, ajuda revelada, respostas avaliadas, taxa correta e revisões SRS. Sem denominador, a taxa deve aparecer como indisponível (—).
4. Ajuste e salve a meta diária de revisões, de 1 a 500.
5. Exporte CSV, JSON ou Markdown apenas quando desejar. O relatório agrupa por dia civil no fuso salvo no perfil e inclui período, amostra e versão do cálculo. Capturas de diálogo sem vínculo seguro não são atribuídas ao perfil.

### Cartões e revisão (`/study`)

1. Selecione um perfil. Crie um cartão com frente, verso e, opcionalmente, frase de origem revisada; faça uma revisão quando aparecer como vencido e escolha sua autoavaliação.
2. Exporte até 5.000 cartões como pacote JSON KotobaBoy v2, CSV UTF-8 ou TSV de três campos (frente/verso/tags) para importar manualmente no Anki. Confira o manifesto `sections: ["cards"]`; frases de origem devem ficar ausentes por padrão. Marque explicitamente **Incluir frases de origem selecionadas no pacote JSON/CSV** para incluí-las. Os arquivos não incluem histórico SRS, agenda, mídia nem identificadores da ROM/captura.
3. Para importar, escolha um JSON KotobaBoy v1 com até 10 MiB e 5.000 cartões. A operação é atômica, fica no perfil selecionado e deduplica cartões repetidos.
4. Na lista **Cartões do perfil**, suspenda um cartão vencido e confirme que ele sai da revisão diária; retome-o e confira que volta sem mudar o histórico. Arquive o cartão, confirme que sai da revisão e do pacote ativo, depois restaure-o e confira que as revisões anteriores continuam registradas.
5. Para exercícios, confirme uma correção no Histórico (salve explicitamente o texto corrigido, mesmo se decidiu manter o texto OCR). Em `/study`, selecione essa fonte confirmada e uma partícula ou forma conjugada; responda antes de revelar e confira que apenas a forma original, com NFC e trim externo, é aceita.
5. Use **Preparar cartão vinculado à captura** e salve o cartão. Confira origem, SHA da ROM e isolamento do perfil no Histórico/backup; as respostas do exercício não são salvas.

### Segunda tela de estudo (`/emulator`)

1. Carregue ROM homebrew autorizada e clique em **Segunda tela de estudo**. Confirme que abre uma janela separada e o jogo segue na janela principal.
2. Faça captura OCR; confirme que texto e análise japonesa local aparecem na janela secundária. Edite manualmente o texto e confira que o painel segue a captura mais recente.
3. Inicie outra captura e troque de ROM durante OCR. Confirme que texto/resposta atrasados da sessão anterior não substituem a sessão nova.
4. Feche e reabra a segunda janela; o jogo, áudio e runtime devem continuar ativos. A tela mostra apenas dados em memória enquanto o app está aberto.
5. Teste segundo monitor, DPI diferente, mover/restaurar a janela, desconectar o monitor e retornar à janela principal. Registre comportamento de foco e posição.
6. Se a tela congelar, feche somente a janela secundária; não encerre o jogo. Não teste envio de dados pela rede: pareamento/mobile ainda não estão implementados.
### Backup (`/backups`)

1. Selecione **Escolher destino e criar backup** e escolha um nome novo com extensão `.kbbackup`.
2. Confira o local, tamanho e SHA-256 do arquivo exibidos ao final.
3. O backup desta versão contém o banco SQLite, inclusive histórico e notas pessoais; mantenha-o em local protegido.
4. Use **Selecionar backup para verificar** e confira schema, manifesto, integridade e hash. A pré-visualização não altera o banco.
5. ROMs, BIOS, saves de cartucho, save states, capturas PNG, caches e arquivos externos ficam fora do pacote. A restauracao substitui o banco SQLite local e cria automaticamente um arquivo de rollback no diretorio do banco.

### Fontes de leitura locais (`/reading-sources`)

1. Importe um PDF autorizado, sem senha, com até 50 páginas e no máximo 64 MiB. Confirme que abre no desktop, renderiza a primeira página e inicia OCR local. Navegue pelas páginas, alterne RTL/LTR, zoom e ajuste à largura; selecione regiões e teste OCR de uma região e de várias em ordem manual.
2. Importe um CBZ autorizado com páginas PNG e JPEG. Confirme ordenação natural, visualização e OCR; verifique que imagens JPEG são convertidas para PNG localmente. Troque perfil, feche e reabra o arquivo, e confirme que posição, direção e zoom são restaurados apenas no mesmo perfil.
3. Teste PDF vazio/inválido/protegido por senha, acima de 50 páginas/64 MiB, e página acima de 8 MiB/16 MP. Para CBZ, teste ZIP inválido, nome `../` ou caminho absoluto, entrada duplicada, 501 entradas, 51 páginas e páginas acima dos limites de bytes/dimensões. Confirme erro recuperável e sem travar a tela.
4. Navegue para outra rota durante renderização/descompactação/OCR; confirme cancelamento, responsividade e revogação das URLs temporárias. Com monitor de rede, confirme que arquivos e OCR não saem do app e que não ocorre acesso externo.
5. Selecione várias páginas PNG autorizadas, com nomes como page1.png/page2.png. Confira ordenação natural, botões e setas do teclado em RTL/LTR, zoom e ajuste à largura. Navegue, feche a tela e reabra o mesmo conjunto com o mesmo perfil; confirme a restauração de página, direção e zoom.
6. Em PNG, PDF e CBZ, marque vários balões, reordene-os com os controles de subir/descer e use **Reconhecer todas na ordem**; confira que o texto combinado segue a ordem escolhida. Repita com teclado: Enter cria uma região central, setas movem, Shift+setas redimensionam e Escape limpa todas. Confira que somente cada recorte é enviado ao worker OCR.
7. Teste 51 arquivos PNG, conjunto PNG acima de 64 MiB, imagem acima de 8 MiB/16 MP e formato PNG inválido; confirme erro sem travar a tela.
8. Cole texto japonês autorizado ou importe um `.txt` local. Confira o limite de 200.000 caracteres, nome da fonte e hash de conteúdo; execute **Analisar localmente** para tokenização e padrões gramaticais candidatos.
9. Selecione um perfil e salve texto reconhecido. Confira que a ação salva snapshot e metadados localmente, sem persistir o PNG, CBZ ou PDF original. Troque de perfil, reabra um item, exclua e confirme o isolamento do histórico.
10. Importe um EPUB local autorizado, sem DRM. Confira que os capítulos aparecem como texto na ordem declarada pelo spine, parágrafos permanecem separados e `<ruby>` preserva a leitura em parênteses. O EPUB original, HTML, CSS, imagens, áudio e outros recursos não devem ser persistidos, renderizados nem requisitados pela rede.
11. Teste EPUB inválido/sem `container.xml`, OPF ou XHTML, XML com DTD/ENTITY, spine com referência ausente, referência HTTPS/absoluta, caminho escapado e entrada ZIP duplicada. Teste também 51 itens no spine, capítulo acima de 2 MiB, mais de 50 capítulos, ZIP acima de 64 MiB/2.000 entradas e texto acima de 200.000 caracteres; erros devem ser recuperáveis.
12. Saia da rota enquanto um EPUB com muitos capítulos está sendo lido; confirme cancelamento e responsividade. Salve explicitamente um snapshot textual e confirme que reabrir histórico não restaura o EPUB nem seus arquivos originais.

5. Cole texto japones autorizado ou importe um `.txt` local.
6. Confira o limite de 200.000 caracteres, nome da fonte e hash de conteudo.
7. Clique em **Analisar localmente** para tokenizacao e padroes gramaticais candidatos.
8. Selecione um perfil e use **Salvar texto reconhecido**; confira que a acao salva o snapshot textual e metadados localmente, sem persistir a imagem PNG.
9. Troque de perfil e confirme que o historico e isolado. Reabra um item e confirme que o texto retorna, mas a imagem precisa ser importada novamente para novo OCR.
10. Exclua um item salvo e confirme que ele desaparece. Uma fonte nao salva deve continuar volatil e sumir ao sair da pagina.


### Glossário e memória de tradução (EXP-05)

- [ ] No Histórico, salve variantes natural, literal e explicativa para um diálogo e confirme que cada versão fica listada com horário.
- [ ] Altere o texto corrigido e confirme que a revisão antiga não aparece como tradução compatível; retorne ao texto exato e confirme que o histórico local volta a ser elegível.
- [ ] Restaure uma revisão antiga e confirme que ela é adicionada como nova versão, mantendo as demais no histórico.
- [ ] Para uma ROM de teste autorizada, aprove uma variante natural e traduza de novo o mesmo texto/contexto exatos; confirme a precedência humana. Mude ROM, pontuação ou contexto e confirme que a revisão não é reutilizada como exata.
- [ ] Use **Buscar traduções semelhantes** em texto próximo. Confirme que a sugestão mostra o texto de origem e a similaridade textual, não altera campos e requer decisão manual.
- [ ] Marque um termo `excludeFromReview`; confirme que ele não é oferecido pelo gerador de exercícios de vocabulário, mas que o diálogo/captura e as consultas continuam no Histórico.
- [ ] Confira importação/exportação JSON e CSV com prévia, aliases japoneses, aspas, quebra de linha, duplicata e célula iniciada por `=`, `+`, `-` ou `@`.
## 3. Checklist de QA manual

### A. Áudio e controles

- [ ] ROM homebrew produz som audível com PC desmutado e saída selecionada.
- [ ] Volume baixo/alto altera a saída; mute silencia e desmute restaura o áudio.
- [ ] Pausa interrompe áudio; retomada não deixa fila antiga atrasada.
- [ ] Reset e troca de ROM não reproduzem áudio obsoleto.
- [ ] Fechar a ROM encerra a saída; reabrir volta ao estado esperado.
- [ ] Com dispositivo de saída desconectado, a UI apresenta estado compreensível e o app continua utilizável.

#### Fala japonesa e shadowing (EXP-11)

- [ ] No painel de estudo, confira se as opções listadas são vozes japonesas locais. Se nenhuma estiver instalada, confirme que o app informa a indisponibilidade sem travar o estudo.
- [ ] Reproduza uma palavra e uma frase; teste leitura em kana para uma palavra ambígua, velocidade normal/0,7x, volume e até três repetições.
- [ ] Cancele uma fala e inicie outra imediatamente; confirme que a fala anterior não altera o estado nem interrompe a nova.
- [ ] Use o desafio de escuta: reproduza, tente recordar e revele a resposta.
- [ ] Teste shadowing somente após consentir com o microfone; confira gravação temporária, replay e encerramento ao sair. Repita negando a permissão e confirme que TTS continua disponível.
- [ ] Se ducking estiver ativado, fale enquanto o jogo toca; confirme redução gradual do jogo e restauração do volume previamente salvo após término, cancelamento, pausa ou troca de ROM.
- [ ] Faça as verificações de audibilidade com o PC e a saída desmutados. O mute pode permanecer ligado durante testes automatizados.

### B. OCR junto do emulador

- [ ] Inicie OCR real enquanto o jogo roda; janela, vídeo e input continuam responsivos.
- [ ] Compare FPS/áudio antes, durante e depois; anote underruns observados no Developer Studio.
- [ ] Feche ou troque de ROM durante uma inferência; resposta antiga não substitui captura da nova sessão.
- [ ] Cancele OCR e confirme que a tela volta ao estado normal.

### Detecção automática de diálogo (EXP-02)

- [ ] Use uma ROM/homebrew autorizado com texto estático, digitação gradual, cursor piscante, rolagem, menu, transição e região sem texto. Selecione a região, ative **Detectar diálogo** e confira que a amostragem indicada é 4 Hz.
- [ ] Confira candidatos, ignorados, amostras adiadas durante OCR e última latência. Ignore um falso candidato; confirme que o mesmo frame não volta a ser emitido na mesma sessão.
- [ ] Enquanto OCR estiver ocupado, observe o contador de amostras adiadas. Troque/reset/rebobine a sessão e confirme que o estado e os contadores reiniciam sem resultado obsoleto.
- [ ] Repita com detecção desligada e captura manual. Registre jogo/hash local, região e resultados sem salvar ou distribuir ROM comercial. Os contadores não são precisão/recall; não trate esta rodada manual como corpus representativo.

### C. Analytics e perfil

- [ ] Dois perfis mostram eventos isolados.
- [ ] Evento sem consulta não aparece como compreensão.
- [ ] Filtro de jogo não inclui evidência de outro SHA-256.
- [ ] Período sem dados mostra estado vazio; dias sem eventos não geram linhas falsas.
- [ ] Meta aceita 1 e 500 e rejeita zero ou valor acima de 500.
- [ ] Revise o conteúdo exportado e confirme data UTC, período, perfil e versão do algoritmo.

### D. Backup

- [ ] Crie backup com o banco aberto e confirme sucesso/integridade.
- [ ] Tente escolher um destino existente: a ferramenta deve recusar sem sobrescrever.
- [ ] Compare SHA-256 mostrado pela UI com `Get-FileHash -Algorithm SHA256 <arquivo>` no PowerShell.
- [ ] Pré-visualize o backup criado; confirme manifesto, schema atual, integridade e hash sem alterar o banco.
- [ ] Pré-visualize um arquivo corrompido ou schema futuro; confirme erro claro e que o banco ativo permanece intacto.
- [ ] Confira que o arquivo não contém ROM/BIOS/save state/captura por inclusão acidental.
- [ ] Em `/backups`, valide manifesto/hash e cancele a confirmacao; nada deve mudar. Depois restaure um backup descartavel, incluindo um schema antigo suportado; confirme migracao, dados e arquivo pre-restore, reinicie o app e valide recuperacao manual usando uma copia do rollback.

### E. Fonte de leitura TXT

- [ ] Importe um `.txt` japonês pequeno e confira análise de tokens/gramática.
- [ ] Cole texto equivalente e confirme hash estável após normalização de quebras de linha.
- [ ] Teste arquivo vazio, acima do limite e caracteres suplementares.
- [ ] Confirme que não há request externo e que a fonte some ao sair da página.



### F. Overlay de tradução

- [ ] Com uma ROM em execução, use OCR e tradução local; confirme que o modo desligado não cobre o jogo.
- [ ] Ative Tradução e Japonês + tradução; confira a posição acima/abaixo e a validade da legenda ao trocar texto/diálogo.
- [ ] Use Alt+T para ocultar e reexibir temporariamente; confira expiração pelo TTL.
- [ ] Teste opacidade, tamanho, largura e contraste alto; depois clique em Restaurar padrão e confirme o estado inicial.
- [ ] Repita após fechar e reabrir o jogo para confirmar preferências isoladas por ROM.
- [ ] Compare screenshot exportado com a legenda ativa; o arquivo deve continuar usando o canvas bruto, sem overlay.
- [ ] Repita em janela estreita, tela cheia e escala do Windows 125%/150%; verifique foco/teclado e que os controles do jogo continuam responsivos.


### G. Fonte de leitura por imagem

- [ ] Importe um PNG autorizado abaixo de 8 MiB/16 MP e execute OCR pelo worker local sem ROM ativa.
- [ ] Importe PDF autorizado até 64 MiB/50 páginas; confira renderização local, navegação, OCR, direção e zoom.
- [ ] Teste PDF inválido, vazio, protegido por senha, grande demais e página acima dos limites; confirme erro recuperável.
- [ ] Reabra o mesmo PDF com o mesmo perfil e confira a posição persistida; troque de perfil e confira isolamento.
- [ ] Confirme que o PDF original não é persistido nem enviado pela rede; salvar captura guarda somente texto reconhecido e metadados.
- [ ] Importe CBZ com páginas PNG/JPEG; confirme ordem natural, conversão local de JPEG, OCR e posição por perfil.
- [ ] Teste CBZ inválido, traversal (`../`), nome absoluto, entrada duplicada, mais de 500 entradas/50 páginas e página acima de 8 MiB/16 MP; confirme erro recuperável e sem extração para o disco.
- [ ] Cancele leitura de CBZ ao sair da rota; confirme que tarefas de descompactação param, a interface responde e recursos temporários são liberados.
- [ ] Importe um EPUB autorizado sem DRM; confira ordem do spine, parágrafos, ruby textual e exibição em texto simples, sem imagem/paginação EPUB.
- [ ] Teste EPUB com scripts/estilos/imagens e referências externas; confirme que não são executados, exibidos ou buscados. Confirme offline que nenhum conteúdo sai do app.
- [ ] Teste container/OPF/XHTML inválidos, DTD/ENTITY, caminho absoluto/escapado, URL externa, entrada duplicada e alvo de spine ausente; confirme erro recuperável.
- [ ] Teste EPUB nos limites: 64 MiB/2.000 entradas, controle 1 MiB, capítulo 2 MiB, 50 capítulos/32 MiB do spine e 200.000 caracteres; cada excesso deve ser recusado sem travar a tela.
- [ ] Cancele leitura de EPUB ao sair da rota; salve e reabra somente o snapshot textual para confirmar que o EPUB original não é retido.
- [ ] Corrija o texto reconhecido, analise-o e confirme tokens/gramática.
- [ ] Tente PNG inválido, acima do limite e dimensões excessivas; a UI deve reportar erro recuperável.
- [ ] Cancele OCR ou troque de fonte durante a inferência; resultado obsoleto não pode reaparecer.
- [ ] Marque pelo menos tres baloes fora de ordem, reordene-os manualmente, execute OCR em sequencia e confira a ordem do texto; remova um balao e confirme que a lista se atualiza.
- [ ] Teste uma regiao isolada por mouse/teclado, uma selecao muito pequena e a acao de limpar; confirme erro recuperavel e que o PNG original nunca e enviado ao comando OCR.
- [ ] Confirme que a imagem não é persistida e que não ocorre tráfego externo.
- [ ] Salve explicitamente o texto OCR em um perfil; confira nome, tipo, hash e texto no historico apos reabrir a pagina.
- [ ] Troque para outro perfil e confira isolamento; reabra um snapshot e confirme que nenhuma imagem original reaparece ou e recuperada.
- [ ] Apague um snapshot; confirme que a exclusao e restrita ao perfil selecionado e que o item nao retorna apos recarregar.
- [ ] Saia sem salvar uma nova captura; confirme que o texto novo nao aparece no historico.

### H. Regressão geral

- [ ] Biblioteca lista e remove apenas catálogo, sem apagar o arquivo da ROM.
- [ ] Saves/slots e histórico continuam associados à ROM/perfil corretos.
- [ ] Navegação por teclado alcança botões, selects e campos; foco é visível.
- [ ] Verifique layout em janela estreita e escala Windows 125%/150%.
- [ ] Se usar Narrator, confira rótulos de botões/estados e tabelas.
- [ ] Em `/study`, tente uma revisão antes de revelar; confirme que a tentativa não é salva. Revise cartão vencido e confira que a agenda se move apenas para o perfil selecionado.
- [ ] Exporte JSON, CSV e TSV; confira campos japoneses, vírgulas, aspas e quebras de linha. Importe JSON válido, duplicado, corrompido, acima do limite e com tipo/schema não suportado; arquivos inválidos não devem alterar os cartões.
- [ ] Exporte JSON v2 sem marcar inclusão de frases; confira manifesto, ausência de frases, perfil, ROM, agenda e histórico. Repita com opt-in e confirme que texto de origem dos cartões do perfil exportado é incluído; verifique que TSV Anki nunca contém frases de origem. Reimporte um pacote v1 legado e um v2 válido.
- [ ] Confirme que diálogo OCR não corrigido não aparece como fonte de exercício; depois salve correção no Histórico e confirme que passa a aparecer.
- [ ] Gere cloze de partícula e forma conjugada. Teste resposta vazia, correta, forma alternativa/partícula trocada, negação alterada e caracteres japoneses compostos; nenhuma normalização deve aceitar mudança de sentido.
- [ ] Gere exercício de leitura de kanji a partir de fonte confirmada; confira se a leitura vem do dicionário local e teste a leitura em katakana, sua equivalência em hiragana e uma leitura incorreta.
- [ ] Verifique cloze e leitura: confirme que resposta correta/incorreta gera histórico do perfil selecionado, que resposta vazia e revelação sem verificação não geram tentativa, e que um retry não duplica o evento.
- [ ] Troque de perfil e confirme isolamento do histórico. Edite o texto de origem depois de gerar a questão e confirme que uma tentativa nova com snapshot antigo é recusada.
- [ ] Prepare cartão do exercício; confira vínculo ao diálogo e jogo corretos e que não foi criada tentativa SRS sem ação explícita.
- [ ] Em `/reading-sources`, analise texto japonês e prepare um cartão por token; confirme que o verso deve ser preenchido manualmente e que a frase de origem fica fora do cartão até marcar a opção. Salve, abra `/study` no mesmo perfil e confira o cartão e seu texto-fonte (ou ausência dele) conforme a opção.
- [ ] Na análise do leitor, escolha uma voz japonesa local e reproduza um token; teste interrupção, navegação para fora da página e indisponibilidade sem voz instalada. Para comprovar audibilidade, desmute o PC e confirme a saída física.

## 4. Resultado da automação

Comandos executados pelo desenvolvimento:

```powershell
npm run check
npm run build
npm run package
cargo test -p kotobaboy-storage --locked
```

Validação local EPUB/PDF/CBZ em 2026-12-03: `npm run check` passou (arquitetura 147 arquivos/9 testes, Angular 111/111, workspace Rust 89 ativos/3 integrações live opcionais ignoradas, lint, formato, rustfmt e Clippy); `npm run build` passou em Angular production e Tauri Release locked; `powershell -NoProfile -File scripts/build-mgba.ps1 -Configuration Release` passou e CTest 1/1. `npm run package` passou; preview NSIS x64 29,43 MiB, SHA-256 `72B10F667480753682404F2F11001DBB83527AF6382E327697C37C425B2C5259`, Authenticode `NotSigned`, ainda não instalado. Nenhuma dessas validações comprova abertura de EPUB/CBZ/PDF real na WebView, worker/CSP, OCR visual, conversão JPEG ou acessibilidade; execute os itens da seção G antes de aprovar EXP-21A.

Validação EXP-12 atualizada em 2026-12-03: `cargo test -p kotobaboy-storage --locked` passou com 30 testes de storage. `npm run check` passou (134 arquivos TS de arquitetura, regras 9/9, Angular 74/74, rustfmt, Clippy e workspace Rust; três integrações live opcionais ignoradas). `npm run build` passou Angular production e Tauri Release locked. Aviso existente: `emulator.page.scss` 10,90 KiB contra budget de 8 KiB. O teste live de OCR e o soak de 30 minutos já registrados passaram, com 2,30% de underruns (limite <5%). O build e o soak não substituem as verificações manuais acima nem aprovação de release.


### Escrita manual de kanji: exportacao local (EXP-12A)

1. Em `/kanji-handwriting`, consulte um kanji disponivel e desenhe ao menos dois tracos. Teste com guia ligado e desligado.
2. Exporte SVG e PNG. Abra os dois arquivos e confirme que contem somente o desenho feito, sem a referencia KanjiVG. O PNG deve manter transparencia fora dos tracos.
3. Limpe o desenho e confirme que export/save ficam desativados. Desenhe novamente, salve no perfil e recarregue a pagina; a tentativa deve aparecer no historico local. Apague-a e confirme a remocao. Uma tentativa nao salva deve desaparecer ao sair.
4. Confirme que os arquivos sao baixados localmente, que nenhuma imagem de referencia e exportada e que nenhum upload/rede e iniciado. Tentativas ficam apenas no banco local do perfil escolhido.

## 5. Registro do QA

| Data / build | Windows / hardware | PC desmutado? | Item | Resultado | Observações |
| ------------ | ------------------ | ------------- | ---- | --------- | ----------- |
|              |                    |               |      |           |             |


### Exercicios de significado pelo glossario (EXP-12)

1. Confirme/corrija um dialogo e salve uma entrada de glossario para uma palavra que apareca nele; inclua traducao preferida e, se aplicavel, um alias.
2. Em `/study`, selecione o dialogo, escolha **Vocabulario do glossario** e gere o exercicio para o termo. Entradas especificas da ROM devem prevalecer sobre entradas globais; entradas excluidas da revisao nao devem aparecer.
3. Responda com a traducao preferida e repita com um alias: ambos devem ser aceitos. Uma resposta livre diferente deve ser marcada para revisao, pois nao ha avaliacao semantica automatica.
4. Confirme que a tentativa aparece no historico e alimenta `Meaning` no perfil EXP-08. Se editar/remover a entrada depois de gerar o exercicio e antes de salvar, a persistencia deve rejeitar o snapshot desatualizado.

### Desafio de escuta e cartoes de audio

1. Confirme e salve a correcao de um dialogo no Historico. Em `/study`, selecione a fonte confirmada, escolha **Desafio de escuta** e uma palavra com kanji que tenha leitura local.
2. Antes de revelar, confirme que a palavra e a frase de origem nao aparecem. Clique **Ouvir palavra**, tente escrever a leitura e confira a avaliacao exata; katakana e hiragana equivalente devem ser aceitos.
3. Teste repetir e cancelar durante a reproducao. Sem voz japonesa local, a interface deve informar indisponibilidade e os demais exercicios devem continuar funcionando.
4. Prepare e salve um cartao de audio. Na revisao, a frente nao deve mostrar a palavra; **Ouvir palavra** deve reproduzi-la e **Mostrar resposta** deve revelar o verso.
5. PC mutado e adequado para testes automatizados. Para QA auditivo, desmute Windows/saida e confirme som audivel. Marque voz ausente como indisponivel, sem bloquear o restante do estudo.


### Sentence builder

1. Selecione em `/study` um dialogo corrigido e confirmado com ao menos duas palavras/blocos e uma particula ou conjugacao.
2. Escolha **Montagem de frase**, gere o exercicio e confirme que a ordem inicial esta embaralhada e o texto-fonte nao aparece antes da verificacao/revelacao.
3. Use os botoes acessiveis **Mover para cima/baixo** para montar a frase original. A ordem exata deve ser aceita; outra ordem deve ser marcada para revisao.
4. Confirme que a tentativa salva a frase montada no historico e que a evidencias de conhecimento contam como uso de frase do token em foco. A frase deve continuar limitada a conteudo local confirmado.

Validacao do objetivo vocabulary-meaning (2026-12-03): integrado no roteiro acima. Teste completo incluiu persistencia e migracao; QA manual permanece pendente.


### Tradução local de fonte de leitura (EXP-21A)

1. Abra um texto TXT ou EPUB local em `/reading-sources`, selecione o perfil e analise o texto. Sem consentimento, confirme que a página não consulta a lista de modelos Ollama.
2. Marque **Permitir tradução da sentença selecionada pelo Ollama local neste computador**. Selecione um modelo detectado no Ollama local, selecione um token e escolha **Traduzir sentença**.
3. Confirme que a frase que contém o token e o resultado aparecem. A tradução não deve incluir diálogo/história/glossário de jogo e não deve aparecer no histórico após reabrir a fonte.
4. Cancele uma tradução em andamento; desmarque o consentimento; troque a fonte ou navegue para outro documento durante a inferência. O resultado antigo não deve substituir o estado atual. Teste também Ollama parado/indisponível e modelo ausente.
5. Confirme teclado/foco/leitor de tela para opt-in, seletor, traduzir/cancelar e mensagens de erro. O teste automatizado usa um serviço controlado; para validar o provider real, configure Ollama local e anote modelo/tempo sem incluir dados privados.

Validação automatizada de tradução local (2026-12-03): `npm run check`, `npm run build` e `npm run package` passaram. A prévia unsigned não foi instalada; fluxo real, WebView e acessibilidade aguardam QA manual.


### Companion PWA de revisão offline (EXP-20A)

1. Gere a build web com `npm run build`; sirva somente `apps/desktop/dist/desktop/browser` em uma origem HTTPS controlada, com fallback de navegação para `index.html` em `/companion-mobile`. Não exponha `ng serve`, um servidor Tauri ou serviço de estudo na LAN.
2. Em um Android e um iPhone/iPad identificados, abra `/companion-mobile` no navegador suportado e use a ação do próprio browser para adicionar à tela inicial/instalar. Confirme que nenhum menu desktop, emulador, biblioteca ou IPC aparece.
3. No desktop, exporte cartões JSON sem texto de origem e depois com o opt-in de texto. Importe ambos no mobile; confira cards, limite de arquivo (2 MiB), limite de 1.000 cartões e mensagem para arquivo inválido. Reimporte o mesmo pacote e outro pacote com conteúdo repetido; a contagem não deve duplicar.
4. No `/vocabulary` do desktop, filtre um conjunto pequeno e exporte para companion. Importe-o no mobile; confira japonês, leitura e lema. Verifique que SHA de ROM/IDs do jogo não aparecem e que frases ficam ausentes por padrão; repita com o opt-in explícito. Reimporte para conferir idempotência.
5. Em `/analysis`, marque um ou dois diálogos explicitamente e exporte a seleção. Importe no mobile; confirme que só o texto revisado (ou OCR quando ainda não há correção) aparece, sem jogo, sessão, IDs, recorte, OCR ou traduções. Confirme que texto selecionado não entra no backup causal.
6. Revise cartões nos dois dispositivos com **De novo**, **Difícil**, **Lembrei** e **Fácil**. Exporte **backup de revisão** no dispositivo A e importe no B; confirme cartões, vocabulário, IDs/eventos, agenda recalculada e repetição idempotente. Faça mais uma revisão no B, exporte e importe no A; confirme a continuação da mesma cadeia causal.
7. Crie duas cópias a partir do mesmo backup-base e revise o mesmo cartão separadamente em A e B. Importe um ramo no outro: deve rejeitar sem alterar localStorage. Guarde ambos os backups e confirme que a mensagem orienta a continuar em um dispositivo. Teste IDs duplicados com conteúdos diferentes e arquivo acima de 2 MiB.
8. No backup causal, confirme que frases de origem de cartões e vocabulário são omitidas por padrão e incluídas apenas após opt-in. Observe timestamps em segundos Unix UTC; nenhum histórico de jogo, ROM, save, perfil ou credencial entra no pacote. O backup de revisão é aceito apenas por outro companion mobile e ainda não atualiza a agenda SRS desktop.
9. Após carregar shell e chunk mobile uma vez, ative modo avião e abra a PWA; navegue entre vocabulário, textos escolhidos/cartões e revise. Teste atualização da aplicação, armazenamento cheio/corrompido, limpeza dos dados do site, foco/teclado, leitor de tela, orientação e áreas seguras do aparelho. Registrar modelo do aparelho, OS, browser, origem e resultado; não inserir dados privados.
10. Não configure pareamento nem exponha serviço na LAN. Transfira arquivos manualmente por mídia/canal que você considere privado e confirme que a transferência não ocorre sem a ação de exportar/importar.

Validação automatizada do companion em 2026-12-03: testes mobile 12/12, exportador desktop de vocabulário 3/3, guard 2/2; `npm run check` passou (166 TS, arquitetura 9/9, Angular 137/137 e workspace Rust), e `npm run package` passou. Preview NSIS unsigned 29,55 MiB, SHA-256 `97D76C78E81510FCBDCEBB36E4DCD71CFE18CD862D3945EA7561BE93B3588DFD`, não instalado/publicado. A saída static/PWA não foi hospedada; QA real de dispositivo, modo avião e acessibilidade continuam pendentes.

Validação automatizada do histórico seletivo (2026-12-03): companion, exportador de vocabulário e exportador de texto 19/19; `npm run check` passou (169 TypeScript, arquitetura 9/9, Angular 141/141 e workspace Rust; três integrações live locais ignoradas); `npm run package` passou. Prévia unsigned NSIS 29,47 MiB, SHA-256 `CC7C9A47E6FEF620096B70E599B78C76BF5F1FD7155FA0123A100DA27F72679E`, não instalada/publicada. O roteiro manual acima continua pendente em dispositivos reais.

### Renomeação local de save slots (EXP-01)

1. Com uma ROM homebrew autorizada carregada, crie um save state em um slot. Escolha **Renomear**, informe um nome de até 40 caracteres e salve; confirme que só o rótulo mudou e que a miniatura/data continuam iguais.
2. Feche e reabra o painel de slots e confirme que o nome persiste. Carregue o slot e confira que o estado restaurado não mudou.
3. Tente nome vazio, mais de 40 caracteres e caracteres de controle; a UI deve impedir salvar nome inválido sem alterar o slot existente.
4. Troque de ROM e confirme isolamento dos nomes. Volte à ROM original e confirme que o rótulo anterior continua ligado ao mesmo estado.

Validação automatizada da renomeação (2026-12-03): helper de nomes 2/2; testes Rust de slots/renomeação 6/6; `npm run check` passou (171 arquivos TypeScript, Angular 143/143, arquitetura 9/9 e workspace Rust); `npm run package` passou. Preview unsigned NSIS 29,47 MiB (30.897.684 bytes), SHA-256 `05757880C3C9C8DAA0FFE9530DDDF4DB7B25565114E416702238E6A4DDE0861A`, `NotSigned`, não instalado/publicado. Fluxo visual e de persistência instalada continua para QA manual.

### Calibração de eixos do gamepad (EXP-01)

1. Com uma ROM autorizada e o gamepad que deseja configurar conectado, abra **Controles** e escolha **Calibrar eixos**.
2. Deixe os analógicos em repouso durante o primeiro segundo. Nos seis segundos seguintes, percorra ambos os extremos de cada analógico que deseja calibrar. Não pressione botões durante a captura.
3. Confirme que o status informa os eixos aceitos e que o perfil local é específico para aquela ROM e dispositivo. Desconecte/reconecte o gamepad e reabra o painel para conferir persistência e resposta direcional.
4. Repita sem alcançar os dois extremos: nenhum novo eixo deve ser salvo. Teste **Cancelar calibração**, tirar o foco da janela, trocar a ROM e desconectar o controle; cada situação deve cancelar a captura sem deixar movimento preso no jogo.
5. Com dois gamepads e duas ROMs, confirme que a calibração não vaza para outro perfil. Teste controles com centros deslocados e verifique a zona morta.

Validação automatizada da calibração (2026-12-03): cálculo de mediana/limites, normalização assimétrica e persistência/validação do perfil incluídos; `npm run check` passou (172 arquivos TypeScript, arquitetura 9/9, Angular 146/146 e workspace Rust; 3 integrações live locais ignoradas). Isso não verifica controle físico, estabilidade do centro, alcance real dos eixos ou fluxo visual; esses itens continuam pendentes.

### CER e exportação do OCR Lab (EXP-03)

1. Em `/ocr-lab`, importe uma imagem autorizada, marque múltiplas regiões e execute o OCR local com a ordem atual.
2. Para cada região, preencha manualmente o texto de referência e confira CER original/corrigido. A comparação usa code points Unicode exatos, sem NFC/NFKC, trim ou remoção de espaços; dakuten, pontuação e variantes contam como diferenças. Referência vazia ou acima de 2.048 code points mostra CER indisponível.
3. Corrija o texto e exporte **métricas JSON**. Confira coordenadas da região, pré-processamento, latência, OCR original/corrigido, referência e CER. O arquivo não deve conter imagem ou nome do arquivo de origem e deve ser recusado acima de 2 MiB.
4. Feche a página e confirme que a imagem, referência e correções não foram persistidas. Use apenas material que você tem autorização para avaliar; o CER de um exemplo individual não comprova desempenho geral.

### Aplicação de perfil OCR da ROM (EXP-04)

1. Carregue uma ROM local e abra `/ocr-lab`. Confirme que a lista mostra apenas perfis OCR locais associados ao SHA-256 daquela ROM. Selecione um perfil; nenhuma região deve mudar antes de clicar em **Aplicar regiões**.
2. Importe uma captura/imagem autorizada com a proporção do quadro nativo (GB/GBC 160×144 ou GBA 240×160, inclusive em escala inteira). Aplique o perfil e confira nome, ordem, coordenadas e pré-processamento por região; alterne a região selecionada e confirme que o preview e a inferência usam seu modo próprio.
3. Importe uma imagem com proporção diferente. A ação deve ficar indisponível e explicar a incompatibilidade. Troque para outra ROM/plataforma e confirme que perfil de SHA/plataforma diferente não pode ser aplicado.
4. Edite regiões/preprocessamento manualmente e execute OCR; confira que a exportação registra coordenadas, nome e modo de cada região e não inclui imagem nem caminho local. Feche/reabra o OCR Lab para confirmar que imagem e regiões aplicadas não são persistidas automaticamente.
5. Esta integração cobre perfis OCR declarativos. Não valide nem anuncie leitura de memória, hooks ou tiles: o runtime atual não fornece esses domínios.

Validação automatizada da integração Game Profile → OCR Lab (2026-12-03): testes unitários cobrem coordenadas escaladas, metadados por região e recusa de hash, console ou proporção incompatível; `npm run check` e `npm run build` observados nesta retomada estão registrados em `KB-EXP-04-advanced-game-profiles.md`. QA de ROM/imagem real e interface instalada continua pendente.

### Importação e exportação do glossário CSV (EXP-05)

1. Escolha o escopo global ou uma ROM e exporte JSON e CSV. O CSV tem cabeçalho fixo; aliases são uma lista JSON dentro da célula `aliasesJson`. Confirme que não exporta IDs internos nem timestamps.
2. Edite uma cópia CSV com japonês, vírgulas, aspas e quebra de linha em células; importe e confira a prévia. Confirme que duplicatas do mesmo termo/escopo são deduplicadas e que conflitos só são atualizados após confirmação.
3. Reimporte o CSV exportado e confira que leitura, tradução, aliases, nota, escopo e opção de exclusão continuam iguais. Valores que começam com `=`, `+`, `-` ou `@` devem permanecer texto e não virar fórmula em planilha.
4. Tente cabeçalho ou aspas malformadas, aliases JSON inválidos, SHA malformado, mais de 1.000 entradas e arquivo acima de 1 MiB. A importação deve mostrar erro e não persistir parcialmente.

Validação automatizada CSV (2026-12-03): ver resultados em `KB-EXP-05-translation-memory.md`; QA visual de planilha e janela instalada continua pendente.

### Assistência progressiva e histórico de revelações (EXP-07)

1. Com diálogo analisado e leitura disponível, percorra os níveis 0–4. No nível 0, confirme que não há ruby, detalhes de token ou tradução no DOM; leituras ausentes devem continuar ausentes. No nível 1, selecione e desselecione tokens para revelar e ocultar furigana. Nos níveis 2–4, o botão de cada token deve ocultar e revelar sua leitura sem alterar o texto OCR.
2. Ative **Registrar revelações localmente neste dispositivo**. Revele a mesma leitura mais de uma vez na mesma captura e confira que o contador não duplica. Troque a captura e repita: o novo captureId pode gerar um evento separado. Desative a opção e confirme que ações seguintes não aumentam o contador.
3. Reabra o painel para confirmar a preferência local e o histórico consentido. Use **Apagar histórico** e confirme a ação; a contagem deve zerar. Recuse a confirmação uma vez e confira que o histórico permanece.
4. Em nível 4, ative o desafio de escuta e use **Ouvir sem revelar**. Enquanto oculto, confirme que resposta não está no DOM/acessibilidade. Use **Revelar texto** e confira que ela volta e que, com consentimento ativo, o evento fica registrado. Teste também resposta vazia e voz indisponível.
5. Ajuste o tamanho do japonês entre 85% e 140%, navegue para outra captura e recarregue o app; confira valor e legibilidade. Repita a tela em 1024×768 e 1920×1080, teclado e mouse.
6. Com nível 2, percorra **Manual**, **Assistido**, **Estudo**, **Imersão** e **JLPT**. Manual deve manter furigana seletiva; Estudo revela leituras conforme o nível; Imersão não deve deixar tradução no DOM e **Sair da imersão** deve restaurar o fluxo.
7. No modo Assistido, sem opt-in ou sem perfil ativo, confirme que as estimativas não revelam automaticamente leituras. Ative o opt-in e use um perfil com estimativas conhecidas: somente correspondências exatas de lema+leitura em `unknown`/`studying` podem receber revelação automática; `recognized`/`consolidated` e tokens sem correspondência ficam manuais. Nenhuma exposição deve ser registrada como aprendizagem automaticamente.
8. No modo JLPT, altere N5–N1 e confirme que somente chips com a classificação que veio dos dados locais aparecem na análise; o texto original continua integral. Com o catálogo atual sem níveis de token, espere a mensagem de lista vazia, sem classificação inferida.
9. Selecione escopo por perfil e depois por perfil+jogo. Mude perfil/ROM, ajuste modo, nível e target; volte ao contexto anterior e confira restauração independente. Sem perfil ou hash de ROM, controles de escopo indisponível devem ficar desabilitados e não salvar overrides incompletos.
10. Repita seleções e modos por teclado, percorra tokens com Alt+Seta esquerda/direita e confirme que campos de edição não interceptam as teclas e que os atalhos não acionam controles do emulador.

Validação automatizada EXP-07 (2026-12-12): `npm run check` passou (235 TypeScript, arquitetura 9/9, Angular 233/233, Clippy/rustfmt e 141 testes Rust ativos; 3 integrações live opcionais ignoradas); `npm run build` passou Angular production e Tauri Release locked. QA interativo permanece para a rodada final; ver `KB-EXP-07-progressive-assistance.md`.

### Contexto da aventura e revisões de evidência (EXP-06)

1. Em **Contexto da aventura**, escolha uma ROM e cadastre personagem/local/termo com aliases observados. Associe uma afirmação a um diálogo da sessão corrente e confira origem e evidência apresentada.
2. Monte contexto em um cursor anterior a outro fato. Confirme que fatos de depois do cursor, de outra sessão e de outra ROM não aparecem. Teste consulta vazia, filtro por nome/afirmação e truncamento; não interprete antisspoiler como controle de conhecimento prévio do Ollama.
3. Edite texto/origem de uma afirmação. Abra **Ver revisões** e confira a versão anterior; restaure-a e confirme que a correção nova também fica no histórico.
4. Arquive uma afirmação confirmando o aviso. Ela deve sair do contexto, manter a evidência e aparecer marcada como arquivada; abra revisões e restaure uma revisão anterior.
5. Use **Abrir diálogo de origem** para verificar que o histórico navega à captura correta. Repita por teclado, recuse uma confirmação de arquivamento e confirme que nada muda.

Validação automatizada de revisões EXP-06 (2026-12-03): storage 43/43; `npm run check` e `npm run build` passaram. Schema v21 exige migration/backup; o smoke efêmero de NSIS foi atualizado, mas não executado localmente.

### Perfil de fala e atribuição manual (EXP-06)

1. Em **Contexto da aventura**, crie um personagem para uma ROM. Registre somente traços observados nas capturas: pronomes, tratamento, formalidade, contrações, variedade e expressões recorrentes; deixe campos incertos vazios.
2. Atribua um diálogo da sessão ao personagem e confira o nome na lista. Altere para outro personagem ou **Falante não identificado** e confirme que a associação anterior deixa de valer.
3. Crie a mesma entidade em outra ROM; confirme que o seletor de uma não permite usar o perfil da outra. A atribuição não deve deduzir gênero ou identidade.
4. Reabra a página e confirme persistência do perfil e da atribuição. Os exemplos precisam ser conferidos nas capturas manualmente; o sistema não calcula um classificador de fala.

Validação automatizada EXP-06 (2026-12-03): storage 45/45, Clippy storage, `cargo check -p kotobaboy-desktop --locked`, `npm run check` e `npm run build` passaram; schema v23. QA visual da tela e fluxos com capturas reais permanece pendente.

### Revisão de evidências do mapa de conhecimento (EXP-08)

1. Crie dois perfis e registre respostas para o mesmo item em cada perfil. Confirme que estimativas e histórico ficam isolados por perfil.
2. No primeiro perfil, abra o histórico recente, desconsidere uma evidência e confira que ela permanece visível como excluída, mas deixa de influenciar a dimensão e os agregados diários; reinclua-a e confirme o recálculo.
3. Registre uma avaliação substituta antes de desconsiderar a evidência antiga. Confirme que a ação é reversível e não apaga o evento original.
4. Remova um perfil somente após ler a confirmação; a exclusão do perfil e seus dados é destrutiva. Para esta rodada, não faça QA visual/físico; execute estes passos na rodada final.

Validação automatizada EXP-08 (2026-12-03): storage 43/43, `npm run check` e `npm run build` passaram; schema v22. Export/import, timezone, integração automática de exposição/revelação e SRS, e QA visual/manual permanecem pendentes.

### Link Grammar Lab → perfil de fala (EXP-09/06)

1. Ative uma ROM e abra **Gramática**. Use **Abrir perfis de fala do jogo ativo**.
2. Confirme que **Contexto da aventura** abre com a mesma ROM selecionada. Consulte ou edite o perfil de personagem e retorne à Gramática.
3. Troque a ROM ativa e repita. Sem jogo ativo, o link deve abrir a tela e permitir escolher o jogo.
4. Confirme que nenhuma atribuição de falante é criada automaticamente a partir do texto do Grammar Lab; qualquer associação continua manual.

Validação automatizada do link (2026-12-03): `npm run check` e `npm run build` passaram. Verificação visual do percurso permanece pendente.

### Follow-up de QA manual — overlay bilíngue

- [ ] Em Japonês + tradução, habilite/desabilite furigana e confira que aparece apenas em tokens compatíveis com o texto OCR atual e com leitura disponível.
- [ ] Use mouse e Tab para consultar dica de leitura/lema/classe; confirme que a interação com a dica não inicia seleção de ROI.


### Follow-up manual — EXP-12A escrita integrada

- [ ] Salve uma tentativa no perfil, abra o mapa de conhecimento e confirme evidência `writing` do kanji, com tipo exposição e sem resultado correto/incorreto.
- [ ] Apague a tentativa e confirme que sua evidência deixa de aparecer; repita com outro perfil e confira o isolamento.
- [ ] Edite o verso sugerido e crie o cartão de kanji; abra `/study`, revise o cartão e confira frente, verso e perfil sem anexo automático do desenho.
- [ ] Teste entrada por mouse/caneta/toque, guia, desfazer, cancelar gesto, resize/DPI, demo com movimento reduzido e exports SVG/PNG.


### Follow-up manual — EXP-13 timeline

- [ ] Abra `/adventure-timeline` sem ROM ativa e confirme que o histórico salvo continua acessível; filtre jogo/perfil e pesquise texto em japonês e português.
- [ ] Crie eventos com timestamps iguais (ou use fixture de teste), carregue páginas seguidas e confirme ordenação estável sem repetir nem perder itens; repita após mudança de fuso horário.
- [ ] Crie, edite e remova nota e bookmark em um perfil; confirme que diálogos, vocabulário e evidências de conhecimento continuam intactos e que outro perfil não vê os itens privados.
- [ ] Exporte a janela carregada em JSON, CSV e Markdown e confira encoding japonês e que não há screenshots, ROM, saves ou mídia embutidos.
- [ ] Com uma ROM homebrew autorizada, salve vários estados no mesmo slot e em slots distintos; confirme que a timeline registra referências exatas e que, após mais de dez saves no mesmo slot, somente as dez referências mais novas ainda podem ser restauradas.
- [ ] Escolha uma referência retida na timeline, confirme o aviso de backup, restaure-a e verifique que a emulação retorna ao estado salvo e que a sessão visual atualiza corretamente. Confirme que a restauração registra um novo evento de save.
- [ ] Comprove que uma referência de outra ROM, arquivo removido/prunado ou estado inválido é recusado sem alterar o estado corrente; confira o backup rotativo após restauração válida.
- [ ] Confirme que a UI não oferece replay de momentos arbitrários nem restauração por timestamp sem snapshot compatível; timeline é histórico de eventos e snapshots nomeados, não reconstrução do jogo.

### Follow-up manual — EXP-14 recommendations

- [ ] Compare a game without dialogs, an empty study profile and a game with a sample; zero denominators must appear unavailable without invented percentages.
- [ ] Correct and delete a captured dialog, refresh the analysis, and verify provenance, period and preference for corrected text.
- [ ] Compare study profiles and objective/challenge ranges; inspect reasons and sample limits without interpreting coverage as comprehension.
- [ ] Export a recommendation snapshot with and without a profile. Confirm the warning, then inspect the JSON for schema/algorithm versions, bounded token corpus, matching evidence only, settings and metrics; verify there is no ROM, image, path or raw dialog text and that cancellation creates no download.
- [ ] Use keyboard/focus and confirm games without data can be hidden and recommendations remain optional.

### Follow-up manual — EXP-15 Companion

- [ ] Ask about a selected captured dialogue and verify citations open the matching history entries; switch game/session and verify stale context is cleared.
- [ ] Try empty context and long questions; verify the bounded local lookup explains its limits and does not invent a generative answer.
- [ ] Confirm local chat is disabled by default; explicitly load models and verify discovery stays on loopback. Select a model and inspect the full prompt/context preview before confirming send.
- [ ] With an authorized local Ollama model, verify the answer streams before completion, cancel stops generation, timeout/error states recover, and no answer causes vocabulary or study data to change automatically.
- [ ] Verify previous conversation is excluded by default; enable its separate checkbox and confirm only the bounded prior exchanges appear in the preview. Check a malicious instruction in quoted game/dialog text is treated as untrusted context.
- [ ] Confirm chat messages are not saved when local history is off; when enabled, verify profile/game isolation, export and deletion, and verify saved messages record the local provider/model metadata.
- [ ] Confirm history saving is off by default. Enable it, ask questions, switch profile/game, and verify each history remains isolated; turn saving off and confirm future messages stop persisting without deleting existing history.
- [ ] Export history as JSON, inspect that export is user-triggered, then use “Apagar histórico salvo” and verify deletion for the selected profile/game. Test malformed/oversized local data recovery if practical.
- [ ] Add a vocabulary suggestion only by explicit action; verify it remains a separate action from local chat.
- [ ] Keep emulation running while using the panel; inspect keyboard/focus and narrow-window layout.

### Follow-up manual — EXP-16 Developer Studio

- [ ] Confirm inspection starts disabled; enable it and verify the 1 Hz/60-sample bound, then disable/navigate away and confirm collection stops.
- [ ] Inspect real runtime/audio/OCR diagnostics and Memory Explorer (`wram`/`iwram`/`vram`/`oam`) with a permitted homebrew fixture; confirm unavailable capabilities (tiles, sprites, hooks, CPU/RSS, OCR benchmark) remain labeled unavailable.
- [ ] Export diagnostics and check the JSON omits ROM identity, path/device names, detailed errors, and personal text.
- [ ] Compare emulator responsiveness with inspection disabled/enabled and review keyboard/focus/layout.

### Follow-up manual — EXP-17 component manager

- [ ] Refresh inventory and confirm installed component status matches available local diagnostics; check scan bounds and partial totals.
- [ ] Confirm refresh does not modify files, follow symlinks, scan arbitrary paths or remove user data.
- [ ] If Ollama is available, verify model discovery only occurs after explicit click and only targets the configured loopback provider.
- [ ] On a clean Windows profile, verify optional component absence does not prevent emulator startup and record real disk usage.

### Follow-up manual — EXP-18 extensions

- [ ] Verify app startup makes no Ollama/model or voice probe until the relevant explicit action.
- [ ] Check internal/declarative provider versions, capabilities and health states against local reality.
- [ ] Confirm no UI action enables or executes third-party code, and imports remain data-only/validated.
- [ ] Confirm Ollama discovery stays on loopback and inspect errors for secrets or personal text.

### Follow-up manual — EXP-19 analytics

- [ ] Compare profile/game/date filters and daily aggregates against known local review events; empty periods should remain zero/empty without inferred comprehension.
- [ ] Verify the daily goal belongs to the selected profile and the count reflects the documented UTC day.
- [ ] Export CSV, JSON and Markdown, open each locally, and verify period, timezone, algorithm/version, denominator and privacy scope.
- [ ] Exercise keyboard/focus and switch date windows; verify graphs/totals remain responsive and clearly distinguish observations from estimates.

### Follow-up manual — EXP-20 backup and restore

- [ ] Create a `.kbbackup`, inspect manifest/schema/checksum and verify it contains only the SQLite database, with no ROM/BIOS/save-state/screenshot/cache/model files.
- [ ] Restore into a disposable test profile/database after reviewing preview; verify rollback snapshot path and restart/reopen behavior.
- [ ] Test corrupt/truncated and older supported backup files; ensure failed restore leaves active data intact.
- [ ] Record recovery from forced process termination only in an isolated test copy; never test interruption against the user's active database.
- [ ] Verify permission/path errors are recoverable and backups are not encrypted/authenticated unless the UI says otherwise.

### Follow-up manual — EXP-21 readers and console gates

- [ ] Import local TXT, PNG, PDF, CBZ and EPUB files and verify limits/errors, chapter/page order, RTL/LTR, cancel, position, OCR regions, Japanese/ruby text and responsive layout.
- [ ] In Tauri WebView, verify PDF/EPUB workers and local assets under CSP; test OCR, card persistence, TTS stop/voice and explicit translation consent.
- [ ] Inspect card source opt-in and confirm temporary files are not retained or sent remotely.
- [ ] Keep SNES/DS support labeled unavailable until legal review, reproducible adapters and authorized homebrew/device fixtures pass their gates.

### Follow-up manual — EXP-13 session lifecycle

- [ ] Load an authorized homebrew ROM and verify one `Início de sessão` event with a unique session ID; save a dialogue and verify it uses that ID.
- [ ] Switch ROM and verify the previous session gets `ROM trocada` and a new start event; close the main window and verify `app-closed` for the active session.
- [ ] Cancel ROM selection and verify it creates no session event. Force-exit only in a disposable test profile and confirm the interrupted session remains without a fabricated end.
- [ ] Remove a game from the library and confirm historical session events remain with no ROM hash.
- [ ] Verify tie ordering when start/end events share a second; confirm there is no screenshot/save-state/rewind or replay control falsely offered.

---

## Roteiro consolidado de QA manual final (2026-12-15)

Este bloco consolida os testes manuais e visuais pendentes no aplicativo desktop instalado (`kotobaboy-desktop`). Todos os itens abaixo permanecem **PARCIAIS** até a execução e confirmação pelo usuário.

### 1. Áudio, dispositivo, volume e mute (EXP-00)

- **Passos:**
  1. Abra uma ROM homebrew autorizada com áudio (ex.: `tools/fixtures/kotobaboy-homebrew-audio.gb`) e acesse **Configurações** para observar o diagnóstico CPAL.
  2. Altere o controle de **Volume** (0%–100%) e alterne **Mute** durante a reprodução.
  3. Desconecte ou troque o dispositivo de saída de áudio padrão do Windows enquanto o jogo roda.
- **Evidência a observar:**
  - Saída audível contínua sem estalos graves; o diagnóstico exibe dispositivo ativo, taxa/canais (48 kHz estéreo), callbacks crescentes e fila limitada.
  - Volume e mute alteram apenas a saída sem mutar o core mGBA; após desconexão do dispositivo, o emulador **não trava** e o diagnóstico exibe o erro real de dispositivo.

### 2. Pausa/retomada, reset, troca e fechamento de ROM (EXP-00 / EXP-01 / EXP-13)

- **Passos:**
  1. Durante a emulação com áudio ativo, execute **Pausa**, **Avanço de 1 quadro** e **Retomada**.
  2. Execute **Reset**, **Load State** (slot salvo) e **Troca de ROM** para outra ROM.
  3. Feche a janela principal com uma ROM ativa e reabra o aplicativo.
- **Evidência a observar:**
  - Ao pausar, resetar, carregar estado ou trocar ROM, o áudio obsoleto é descartado imediatamente (sem eco/cauda presa) e o vídeo/entrada respondem normalmente.
  - Em `/adventure-timeline`, a troca de ROM encerra a sessão anterior (`ROM trocada`) e abre nova sessão; o fechamento grava `app-closed`.

### 3. OCR responsivo e isolamento de sessão (EXP-00 / EXP-02 / EXP-10)

- **Passos:**
  1. Com o jogo em execução, solicite uma captura OCR manual (e, opcionalmente, ative a detecção automática de diálogo).
  2. Continue movimentando/enviando entradas no emulador enquanto a inferência OCR estiver em andamento.
  3. Dispare um OCR e, antes de concluir, execute **Reset** ou **Troca de ROM**.
- **Evidência a observar:**
  - A janela, o vídeo (60 FPS alvo), o áudio e os controles permanecem responsivos durante a inferência (sem congelar a UI).
  - Resultados de OCR iniciados antes do reset ou troca de ROM são descartados e **nunca** aparecem na nova sessão nem no overlay bilíngue.

### 4. Modos de estudo e assistência progressiva (EXP-07)

- **Passos:**
  1. Com um diálogo analisado no painel lateral, alterne os níveis **0 a 4** e os modos **Manual**, **Assistido**, **Imersão**, **Estudo** e **JLPT (N5–N1)**.
  2. No modo **Assistido**, teste sem e com opt-in de consulta às estimativas do perfil ativo.
  3. Altere o escopo de preferência (**Dispositivo**, **Perfil**, **Perfil + Jogo**), troque de perfil/ROM e retorne.
  4. Navegue entre tokens pelo teclado (`Alt + Seta esquerda/direita`) e acione **Pausar estudo** / retomar.
- **Evidência a observar:**
  - Nível 0 e modo **Imersão** não exibem tradução no DOM; **Manual** preserva furigana sob demanda; **JLPT** filtra apenas rótulos existentes no catálogo (sem inventar níveis).
  - Escopos restauram configurações independentes ao trocar perfil/ROM; **Pausar estudo** remove o conteúdo do DOM e interrompe TTS/tradução em curso.

### 5. Contexto da aventura (EXP-06) e Caderno de Gramática (EXP-09)

- **Passos:**
  1. Em **Contexto da aventura**, teste **Mesclar entidades**, **Dividir entidade**, **Marcar conflito** entre duas afirmações e resolver mantendo uma (arquivando a outra) ou mantendo ambas.
  2. Atribua/altere o falante de um diálogo e confira o **Histórico de atribuições**; alterne o checkbox **Incluir histórico de sessões anteriores até o cursor** na prévia de contexto.
  3. Em **Gramática**, exporte o caderno em JSON, remova uma nota e use **Importar JSON** para restaurá-la.
- **Evidência a observar:**
  - Merge transfere afirmações/aliases e remove a entidade de origem; conflito resolvido com arquivamento retira a perdedora do contexto preservando revisão; histórico de falantes lista as transições; importação JSON no caderno valida esquema, ignora duplicatas e restaura as notas sem erro.

### 6. Extensões (EXP-18), Retenção de Rollbacks (EXP-20) e Merge Móvel (EXP-20A)

- **Passos:**
  1. Em **Extensões**, altere o provider de tradução, recarregue o aplicativo e confirme que a seleção persiste.
  2. Em **Backups**, após executar um restore em perfil descartável, clique em **Limpar rollbacks antigos (manter 3)** e confirme.
  3. Em **Estudo** (`/study`), importe um arquivo JSON v1 exportado do Companion Mobile em **Mesclar progresso do Companion Mobile**; repita o mesmo arquivo e tente importar um arquivo com ramo conflitante.
- **Evidência a observar:**
  - A seleção em **Extensões** persiste sem habilitar plugins de terceiros.
  - A limpeza de rollbacks mantém os 3 snapshots `pre-restore` mais recentes no diretório de dados.
  - O merge móvel aplica novas revisões na primeira importação, ignora duplicatas na repetição (idempotente) e recusa ramos conflitantes sem alterar cartões existentes.
