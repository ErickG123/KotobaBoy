# Regras Angular, TypeScript e SCSS

## Arquitetura feature-based

- `apps/desktop/src/app/` separa `core/` (infraestrutura transversal), `shared/` (recursos genéricos com consumidores em domínios distintos) e `features/` (UI, modelos e regras do domínio).
- `features` podem depender de `core` e `shared`; `core` pode usar contratos genéricos de `shared`; `shared` não depende de `core` nem de `features`. Evite importações privadas entre features e dependências circulares.
- Use standalone components, Angular Signals (`signal`, `computed`, `effect`) e arquitetura zoneless.

## Separação obrigatória e modelos

- Componentes e páginas usam arquivos externos (`.component.html`/`.component.scss` ou `.page.html`/`.page.scss`). Omita `.scss` quando não houver estilos próprios.
- Proibido: `template` inline, `styles` inline, `style="..."` estático em HTML, `innerHTML` ou strings TS construindo UI. Bindings dinâmicos de estilo são permitidos apenas para geometria/proporções/progresso.
- Toda `interface` de produção fica em `.model.ts` próximo ao domínio (exceções: `.d.ts`, código gerado e fixtures/specs de teste). Não use `type` para contornar esta regra.

## Nomenclatura e helpers (KB-REF-01)

- Arquivos em kebab-case com sufixo semântico: `.page.ts`, `.component.ts`, `.service.ts`, `.model.ts`, `.types.ts`, `.enum.ts`, `.constant.ts`, `.util.ts`, `.mapper.ts`, `.validator.ts`, `.factory.ts`, `.adapter.ts`, `.guard.ts`, `.routes.ts`, `.spec.ts`.
- Proibido criar `utils.ts`, `helpers.ts`, `common.ts` ou `misc.ts` genéricos.
- Mantenha helpers triviais e de uso único privados no arquivo; não extraia funções apenas por contagem de linhas nem transforme helpers puros em serviços Angular.

## TypeScript strict e Design System

- Proibido `any` sem justificativa, `@ts-ignore` e assertions inseguras; prefira `unknown` com narrowing e `import type`.
- UI em `pt-BR`, japonês preservado, ícones em vez de emojis, tokens do Design System preservados e funcionamento offline garantido.
