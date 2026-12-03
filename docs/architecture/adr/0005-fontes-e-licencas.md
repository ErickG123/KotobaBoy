# ADR-0005: Fontes de dados e licencas

- Estado: politica aceita; inventario criado; redistribuicao ainda nao liberada.
- Data: 2026-12-02

## Decisao

Fixar versao/revisao/hash das fontes. Avaliar codigo, modelo, dicionario e datasets separadamente. Nao distribuir ROMs comerciais ou BIOS proprietaria. Usar fixtures proprias. Manter atribuicoes e avisos; a licenca de um wrapper nao determina a licenca do dado incorporado.

## Artefatos fixados

- mGBA 0.10.5, commit `26b7884bc25a5933960f3cdcd98bac1ae14d42e2`, MPL-2.0; consulte `native/dependencies.lock.json` e upstream `LICENSE`/`res/licenses`.
- JMdict/KANJIDIC2 release `3.6.2+20261201004531`, EDRDG CC BY-SA 4.0. URLs, tamanhos e hashes estao em `scripts/fetch-language-data.ps1` e `data/language/manifest.json`.
- KanjiVG release `r20260714` (main archive), CC BY-SA 3.0, copyright Ulrich Apel e contribuidores. O arquivo e o hash da arvore extraida ficam em `data/language/manifest.json`; atribuir e identificar transformacoes. A base e baixada/importada separadamente, fora do Git/instalador. Consulte `docs/development/THIRD_PARTY_NOTICES.md`.
- Manga OCR model `kha-white/manga-ocr-base` revision `aa6573bd10b0d446cbf622e29c3e084914df9741`, Apache-2.0, weight SHA-256 registrado em `services/ocr-worker/fetch_model.py`.
- Manga OCR worker upstream package Apache-2.0; Python dependency lock em `services/ocr-worker/requirements.lock`.
- Lindera crates declaram MIT. Preservar avisos do IPADIC/dictionary incorporado conforme o crate especifico; nao assumir que todo corpus usa a licenca do wrapper.

## Entrega e pendencias

O inventario derivado dos lockfiles esta em `docs/development/dependency-inventory.csv`; notices e obrigacoes conhecidas estao em `docs/development/THIRD_PARTY_NOTICES.md`. O workflow `npm run package` gera `target/third-party-resources/` e inclui no NSIS inventario, textos SPDX aplicaveis, licencas/copyright/notices de pacotes e o arquivo da fonte mGBA fixada, junto do shim e script de build. Os hashes da fonte estao registrados em `SOURCE-AVAILABILITY.md`. O smoke de instalacao confirmou 1.452 arquivos `third-party/`.

O NSIS continua dev preview e unsigned. O worker/ambiente Python OCR, pesos do modelo e dados de idioma ficam fora do pacote e precisam de provisionamento local separado. Para Manga OCR, a ficha fixada declara Apache-2.0; o upstream reconhece Manga109-s e CC-100, cujos termos/escopo estao anotados em `docs/development/THIRD_PARTY_NOTICES.md` e KB-06. Isso nao e parecer juridico nem libera redistribuicao/uso comercial; revisar direitos dos dados e saidas antes de release. A presenca dos avisos/fonte no pacote nao substitui revisao juridica de redistribuicao ou aprovacao de release.
