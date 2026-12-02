# ADR-0002: shell desktop Tauri 2 e Angular

- Estado: Aceito como direção; projeto ainda não criado.
- Data: 2026-12-01

## Contexto

O produto requer UI desktop, integração nativa e componentes web com tipos claros.

## Decisão

Usar Angular standalone com TypeScript strict e SCSS na UI, dentro de Tauri 2. Manter contratos tipados entre UI e comandos/eventos Tauri. A UI será pt-BR, preservando textos japoneses. Capabilities mínimas e CSP explícita.

## Validação e riscos

Fixar versões compatíveis consultando matrizes oficiais na fase de implementação; validar build Windows x64, IPC, CSP e permissões. Não conceder acesso genérico a shell ou filesystem.
