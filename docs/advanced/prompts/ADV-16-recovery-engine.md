# ADV-16 — Recovery Engine, Session Recovery e Storage

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Recuperar sessões e dados de forma segura após falhas, concluir portabilidade e manutenção de arquivos externos.

Origem e escopo relacionado: EXP-01/13/20; CON-02/10/13.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-05 — Game Scenario Runner V2 e Session Replay](ADV-05-game-scenario-runner-v2.md); [ADV-15 — Background Task Center e Notification Center](ADV-15-background-task-center.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-16-R01

Audite SRAM, saves, states, SQLite, mídia, caches e diretórios; mapeie ownership e lifecycle, inclusive originais de leitura. Defina checkpoints automáticos configuráveis, escrita atômica, retenção e verificação de compatibilidade/CRC/hash.

### ADV-16-R02

Implemente session recovery com journal/manifest e detecção de encerramento não limpo, escolha restaurar/descartar, comparação com save mais recente e proteção de dados; não sobrescreva save válido automaticamente.

### ADV-16-R03

Conclua Portable Mode: raiz explícita, caminhos relativos validados, trava multi-instância, migração transacional entre modo instalado/portátil, permissões e armazenamento removível; não use caminhos atuais como autorização irrestrita.

### ADV-16-R04

Conclua backup/restore opt-in de saves, states, capturas, mídia, perfis, configurações e ROMs autorizadas (ROM excluída por padrão); manifest, hash, staging, limites de expansão, prevenção de traversal/symlink/reparse point e rollback pre-restore.

### ADV-16-R05

Storage Manager: uso por categoria, arquivos órfãos/derivados, caches/modelos, preview e limpeza confirmada, referências e retenção. Nunca delete original importado por limpar cache; manutenção SQLite integrity_check, backup consistente e vacuum apenas quando seguro.

### ADV-16-R06

Crie fault injection em ambientes temporários para falhas de processo/energia simuladas, disco cheio, arquivo truncado, bloqueio, migration e recovery. Preserve estado anterior até confirmar commit; documente impossibilidade de garantir recuperação de falhas físicas.

### ADV-16-R07

Implemente Screenshot Editor local se ausente: recorte em coordenadas do framebuffer, anotações vetoriais, desfazer/refazer, preview, export PNG e associação ao frame original; original imutável, overlay composto somente opt-in, sem upload. Teste recorte fora de limites, transformação de escala, export e preservação de imagem original.

## 4. Arquitetura, contratos e dados

RecoveryManifest { sessionId, romHash, coreVersion, checkpointRef, generation, cleanShutdown }, BackupManifest versionado, PathPolicy, StorageEntry { kind, ownership, refs, reclaimable }. Protocolo staging→validate→commit→cleanup com journal e idempotência; considere garantias reais de rename/fsync no Windows. Não copie DB ativo de forma inconsistente; use mecanismo SQLite adequado. Locks por instância/raiz; backup externo consentido. Recovery opera fora da thread de emulação.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-16-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-16-T01:** Interrupção em cada etapa, rollback, backup corrompido, zip bomb/traversal, arquivo bloqueado, disco cheio, duas instâncias e raiz removida.
- **ADV-16-T02:** Restauração de save state com ROM incompatível, checkpoint antigo, restauração recusada e preservação do SRAM original.
- **ADV-16-T03:** Upgrade de schema real e restauração de arquivos externos em diretórios isolados; verify hashes e integridade.
- **ADV-16-T04:** Playwright recovery prompt, preview de limpeza, backup/restore e portable settings; QA Windows instalado separado.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Recuperação comprovada por fault injection; nenhum dado original apagado sem autorização.
- [ ] Portable mode e backup externos funcionais ou lacunas explícitas; compatibilidade com instalação anterior preservada.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-16.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-16.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-16, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
