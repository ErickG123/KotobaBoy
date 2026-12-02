# KB-02 — Fundação do monorepo Angular + Tauri 2 + Rust

Leia AGENTS.md, status e doctor. Execute scaffolding somente após verificar a raiz e preservar código existente.

1. Inicialize Angular standalone com routing, SCSS e strict em apps/desktop; npm local com lockfile (ou gerenciador existente). Escolha Angular/TS/RxJS/Node pela matriz oficial. Configure aliases somente úteis, ESLint/Prettier, testes unitários Vitest conforme suporte real da versão escolhida e Playwright para fluxo web. Não force migração de ferramentas incompatíveis.
2. Inicialize Tauri 2 com CLI local dentro de apps/desktop, app ID estável (provisório com.kotobaboy.desktop), título KotobaBoy. Configure devUrl, beforeDevCommand, beforeBuildCommand, frontendDist apontando para a pasta real de saída Angular (incluindo browser se aplicável). Valide build de produção sem SSR obrigatório. Configure janela responsiva, CSP e capabilities mínimas; sem permissões genéricas de shell/filesystem.
3. Crie Cargo workspace raiz incluindo apps/desktop/src-tauri e crates implementados, resolver compatível com edição escolhida, Cargo.lock versionado, rustfmt/clippy. Dependência Rust com versões fixadas; não crie dezenas de crates vazios. Separe domínio de comandos IPC; comece com health check tipado que retorna versão do app, plataforma e estado dos serviços, sem alegar mGBA disponível.
4. Angular feature-based: core/, shared/, layout/, features/{library,emulator,dialogue-analysis,vocabulary,settings}/. Implemente shell com menu lateral, header, estados vazios e páginas mínimas; sem dados falsos apresentados como reais. Tema claro/escuro, contraste, foco, responsividade, textos pt-BR e fontes do sistema com fallback japonês.
5. Scripts raiz para doctor, dev, build, lint, test, format e checks Rust; configure .gitignore, .editorconfig, gitattributes e README. Use caminhos relativos portáveis, sem hardcode de usuário. Tauri IPC por adaptador TypeScript, erro tipado; fallback browser apenas explícito em testes, nunca fingindo backend.
6. Execute instalação lockada, build Angular, lint/test, cargo fmt --check, cargo clippy, cargo test e abertura real de tauri dev (quando GUI disponível). Teste invoke health e feche processo corretamente; se ambiente headless, registre que não verificou janela.

Aceite: monorepo compilável, shell abre e health real via Tauri, logs e comandos reproduzíveis, relatório KB-02.
