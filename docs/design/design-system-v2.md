# Design System V2 — KotobaBoy

## 1. Direção visual

- **Identidade**: Modern Retro Gaming + Japanese Study Workspace.
- **Paleta V2 (`apps/desktop/src/styles/tokens/_colors.scss`)**:
  - Background principal: `#0c1014` (`--kb-bg-primary`)
  - Superfície Shell: `#131920` (`--kb-bg-secondary`)
  - Superfície elevada / Cards: `#1a222b` (`--kb-bg-elevated`)
  - Interação / Hover: `#222c36` (`--kb-bg-hover`)
  - Bordas sutis / fortes: `#26313c` (`--kb-border-subtle`) / `#3a4754` (`--kb-border-strong`)
  - Destaque primário: `#a8d878` (`--kb-primary`) / `#bce894` (`--kb-primary-hover`)
  - Texto primário / secundário / atenuado: `#f0f3f6` / `#aab5c2` / `#8c98a6` (preservando contraste WCAG 2.2 AA).
- **Movimento (`_motion.scss`)**: transições discretas (`120ms`, `180ms`, `220ms`) com `@media (prefers-reduced-motion: reduce)`.
- **Botões (`_controls.scss`)**: variantes `primary`, `secondary`, `outline`, `ghost`, `danger` e `icon-btn`, reservando o verde primário para ações principais.

## 2. Application Shell V2

- **Sidebar V2 (`app.component.*` + `app.model.ts`)**: 5 grupos semânticos recolhíveis (`Jogar`, `Aprender`, `Laboratórios`, `Explorar`, `Sistema`) com estado persistido em `localStorage` (`kotobaboy.ui.sidebar-groups.v2`), ícones semânticos distintos em `KbIconComponent` e `aria-label` condicional no modo compacto.
- **Header V2**: breadcrumbs contextuais (`KotobaBoy / <Grupo> / <Página>`), indicador de ROM ativa e estado de conexão do backend.

## 3. Biblioteca V2 (`features/library/`)

- **Estado vazio**: plataformas suportadas (`GB · 160×144`, `GBC · 160×144`, `GBA · 240×160`) e CTA primário único.
- **Toolbar unificada**: busca, filtro de plataforma, contagem de jogos, ordenação e alternância Grade/Lista.
- **Game Cards V2**: cartuchos vetoriais SVG distintos por plataforma (`gb`, `gbc`, `gba`), elevação no hover e metadados técnicos (`SHA-256`, tamanho) recolhidos sob o botão `Detalhes`.
