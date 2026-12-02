# KotobaBoy Design System

## 1. Direção visual

O KotobaBoy adota uma estética **dark-first** voltada para sessões prolongadas de jogo e leitura em japonês, combinando sobriedade de ferramentas desktop modernas, minimalismo japonês e referências sutis aos consoles Game Boy, Game Boy Color e Game Boy Advance.

Princípios aplicados:
- **Hierarquia por superfície e borda**: separação clara entre fundo base (`#0d1014`), superfícies secundárias (`#15191f`) e superfícies elevadas (`#1e252d`), apoiadas por bordas sutis (`#252d36` / `#303a45`).
- **Acento contido**: verde-oliva luminoso (`#a8d878`) para ações primárias e seleção, azul técnico (`#7cb7e8`) para metadados e apoio, sem saturação excessiva ou neon generalizado.
- **Área de jogo protegida**: o viewport de emulação utiliza fundo neutro escuro (`#080a0d`), proporção nativa travada (`160×144` para GB/GBC e `240×160` para GBA) e renderização `pixelated` / `crisp-edges` configurável.

## 2. Tokens e organização SCSS

Os tokens estão organizados em `apps/desktop/src/styles/`:

- `tokens/_colors.scss`: superfícies, bordas, textos, estados semânticos (`success`, `warning`, `danger`, `info`), plataformas (`gb`, `gbc`, `gba`), categorias morfológicas (`noun`, `verb`, `adj`, `particle`, `adverb`, `other`) e níveis estimados de JLPT (`N5`..`N1`). Inclui overrides para `data-theme="light"`.
- `tokens/_typography.scss`: pilhas locais offline `--kb-font-sans`, `--kb-font-jp` e `--kb-font-mono`, além da escala `--kb-jp-scale` configurável pelo usuário.
- `tokens/_spacing.scss`: escala de `4px` a `64px` e dimensões estruturais (`--kb-sidebar-width`, `--kb-header-height`, `--kb-statusbar-height`, `--kb-toolbar-height`), com suporte a `data-density="compact"`.
- `tokens/_radius.scss`, `tokens/_shadows.scss`, `tokens/_motion.scss`, `tokens/_z-index.scss`.
- `foundations/_reset.scss`, `foundations/_base.scss`, `foundations/_controls.scss`: estilização global de `ruby`/`rt` para furigana, scrollbars discretos, `prefers-reduced-motion` e classes utilitárias `.kb-btn`, `.kb-icon-btn`, `.kb-input`, `.kb-select`, `.kb-card`.

## 3. Tipografia e suporte japonês

- **Interface**: `'Inter', 'Segoe UI Variable Text', 'Segoe UI', 'Yu Gothic UI', 'Meiryo', sans-serif`.
- **Japonês**: `'Noto Sans JP', 'Yu Gothic UI', 'BIZ UDPGothic', 'Meiryo', sans-serif`, com `line-height: 1.85` para acomodar kanji e furigana sem colisão vertical.
- **Monospace**: `'JetBrains Mono', 'Cascadia Code', 'Cascadia Mono', 'Consolas', monospace` para hashes SHA-256, coordenadas de ROI e versões de motor/dicionário.
- **Offline**: nenhuma fonte é carregada por rede durante a execução (compatível com a CSP `font-src 'self' data:;` do Tauri).

## 4. Componentes compartilhados (`apps/desktop/src/app/shared/ui/`)

- `kb-icon` (`KbIconComponent`): conjunto único de ícones vetoriais SVG com traço consistente de `1.75px`, sem emojis na interface.
- `kb-badge` (`KbBadgeComponent`): selos semânticos para plataformas (`gb`, `gbc`, `gba`), status e níveis estimados de JLPT (`n5`..`n1`).
- `kb-empty-state` (`KbEmptyStateComponent`): estados vazios objetivos com ícone, título, descrição e ação opcional.
- `kb-status-indicator` (`KbStatusIndicatorComponent`): indicador de conexão e saúde dos serviços locais.
- `kb-section-header` (`KbSectionHeaderComponent`): cabeçalho padronizado de páginas com kicker, título, subtítulo e ações.

## 5. Application Shell e Navegação

- **Sidebar recolhível** (`240px` expandida / `68px` compacta, recolhida automaticamente abaixo de `960px` e oculta no Modo Foco do emulador), organizada nos grupos **JOGAR** (`Início`, `Biblioteca`, `Emulador`) e **ESTUDAR** (`Histórico de diálogos`, `Vocabulário`), além de `Configurações`.
- **Header compacto** (`52px`) com contexto da rota atual, chip de sessão ativa quando há ROM carregada, status do backend e atalho para configurações.
- **Status bar inferior** (`28px`) exibindo exclusivamente estado real do core mGBA, worker OCR e release do dicionário local.

## 6. Layout do Emulador e Painel Linguístico

- **Modos de visualização**: `Equilibrado` (split redimensionável persistido entre `38%` e `76%`), `Imersão` (painel compacto com traduções ocultas), `Estudo` (painel linguístico ampliado) e `Foco` (sidebar e painel ocultos para maximizar a área de jogo).
- **Redimensionamento acessível**: divisor com suporte a arraste por ponteiro e teclas `ArrowLeft`, `ArrowRight` e `Home`.
- **Painel de estudo de japonês** (`kb-japanese-learning-panel`): renderização de furigana via `<ruby><rt>`, edição manual com isolamento de atalhos do emulador em elementos editáveis, tokens interativos classificados por cor + rótulo textual, detalhe do token selecionado (lema, leitura, classe, conjugação, dicas gramaticais, estimativa JLPT) e tradução local opcional via Ollama com consentimento explícito.

## 7. Preferências persistidas

Gerenciadas por `PreferencesService` em `localStorage`:
- Tema (`dark`/`light`), densidade (`comfortable`/`compact`), redução de animações, estado da sidebar.
- Escala de fonte japonesa, exibição de furigana, modo imersão.
- Renderização pixel-perfect, modo de visualização do emulador, proporção do split, pausar ao capturar OCR, pré-processamento OCR, volume e mudo.
