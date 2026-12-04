use serde::Serialize;
use tauri::State;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TokenSummary {
    surface: String,
    dictionary_version: String,
    start_byte: usize,
    end_byte: usize,
    start_utf16: usize,
    end_utf16: usize,
    lemma: Option<String>,
    reading: Option<String>,
    part_of_speech: Option<String>,
    conjugation_type: Option<String>,
    conjugation_form: Option<String>,
    grammar_hints: Vec<GrammarHintSummary>,
    estimated_jlpt: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GameCorpusAnalysis {
    game_sha256: String,
    total_dialog_count: u64,
    sampled_dialog_count: usize,
    corrected_dialog_count: usize,
    raw_dialog_count: usize,
    text_character_count: usize,
    period_start: Option<i64>,
    period_end: Option<i64>,
    sample_limit: usize,
    text_limit: usize,
    sample_truncated: bool,
    dictionary_version: String,
    grammar_ruleset_version: String,
    tokens: Vec<TokenSummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GrammarHintSummary {
    rule_id: String,
    description_pt_br: String,
    ruleset_version: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GrammarAnalysisSummary {
    ruleset_version: &'static str,
    tokens: Vec<TokenSummary>,
    matches: Vec<GrammarMatchSummary>,
    patterns: Vec<GrammarPatternSummary>,
    comparisons: Vec<PatternComparisonSummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct PatternComparisonSummary {
    id: &'static str,
    title: &'static str,
    pattern_ids: &'static [&'static str],
    summary_pt_br: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarMatchSummary {
    pattern_id: &'static str,
    span: GrammarSpanSummary,
    original: String,
    expansion_proposal: Option<&'static str>,
    alternatives_pt_br: &'static [&'static str],
    certainty: &'static str,
    ruleset_version: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarSpanSummary {
    start_byte: usize,
    end_byte: usize,
    start_utf16: usize,
    end_utf16: usize,
    token_start: usize,
    token_end: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarPatternSummary {
    id: &'static str,
    title: &'static str,
    form: &'static str,
    explanation_pt_br: &'static str,
    conditions_pt_br: &'static str,
    register: &'static str,
    reference_url: &'static str,
    jlpt_estimate: Option<&'static str>,
    examples: Vec<GrammarExampleSummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarExampleSummary {
    japanese: &'static str,
    note_pt_br: &'static str,
}

#[tauri::command]
pub(crate) fn analyze_japanese(text: String) -> Result<Vec<TokenSummary>, String> {
    kotobaboy_japanese_nlp::analyze(&text)
        .map(|tokens| {
            tokens
                .into_iter()
                .map(|token| TokenSummary {
                    surface: token.surface,
                    dictionary_version: token.dictionary_version.to_owned(),
                    start_byte: token.start_byte,
                    end_byte: token.end_byte,
                    start_utf16: token.start_utf16,
                    end_utf16: token.end_utf16,
                    lemma: token.lemma,
                    reading: token.reading,
                    part_of_speech: token.part_of_speech,
                    conjugation_type: token.conjugation_type,
                    conjugation_form: token.conjugation_form,
                    grammar_hints: token
                        .grammar_hints
                        .into_iter()
                        .map(|hint| GrammarHintSummary {
                            rule_id: hint.rule_id,
                            description_pt_br: hint.description_pt_br,
                            ruleset_version: hint.ruleset_version.to_owned(),
                        })
                        .collect(),
                    estimated_jlpt: token.estimated_jlpt,
                })
                .collect()
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) async fn analyze_game_corpus(
    game_sha256: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<GameCorpusAnalysis, String> {
    if game_sha256.len() != 64 || !game_sha256.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Hash do jogo inválido.".into());
    }
    let source = storage
        .game_corpus_sample(&game_sha256, 100)
        .map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        const TEXT_LIMIT: usize = 20_000;
        let mut corpus = String::new();
        let mut sampled_dialog_count = 0;
        let mut corrected_dialog_count = 0;
        let mut raw_dialog_count = 0;
        let mut text_character_count: usize = 0;
        let mut period_start: Option<i64> = None;
        let mut period_end: Option<i64> = None;
        let mut sample_truncated = source.total_dialog_count > source.dialogs.len() as u64;
        for dialog in source.dialogs {
            let has_correction = dialog
                .corrected_text
                .as_deref()
                .is_some_and(|corrected| corrected != dialog.raw_text);
            let text = dialog
                .corrected_text
                .as_deref()
                .unwrap_or(&dialog.raw_text)
                .trim();
            if text.is_empty() {
                continue;
            }
            let separator_size = usize::from(!corpus.is_empty());
            let available =
                TEXT_LIMIT.saturating_sub(text_character_count.saturating_add(separator_size));
            if available == 0 {
                sample_truncated = true;
                break;
            }
            let limited_text = text.chars().take(available).collect::<String>();
            let included_characters = limited_text.chars().count();
            if included_characters < text.chars().count() || dialog.text_truncated {
                sample_truncated = true;
            }
            if !corpus.is_empty() {
                corpus.push('\n');
                text_character_count += 1;
            }
            corpus.push_str(&limited_text);
            text_character_count += included_characters;
            sampled_dialog_count += 1;
            if has_correction {
                corrected_dialog_count += 1;
            } else {
                raw_dialog_count += 1;
            }
            period_start = Some(
                period_start.map_or(dialog.captured_at, |value| value.min(dialog.captured_at)),
            );
            period_end =
                Some(period_end.map_or(dialog.captured_at, |value| value.max(dialog.captured_at)));
        }
        let tokens = kotobaboy_japanese_nlp::analyze(&corpus)
            .map_err(|error| error.to_string())?
            .into_iter()
            .map(|token| TokenSummary {
                surface: token.surface,
                dictionary_version: token.dictionary_version.to_owned(),
                start_byte: token.start_byte,
                end_byte: token.end_byte,
                start_utf16: token.start_utf16,
                end_utf16: token.end_utf16,
                lemma: token.lemma,
                reading: token.reading,
                part_of_speech: token.part_of_speech,
                conjugation_type: token.conjugation_type,
                conjugation_form: token.conjugation_form,
                grammar_hints: token
                    .grammar_hints
                    .into_iter()
                    .map(|hint| GrammarHintSummary {
                        rule_id: hint.rule_id,
                        description_pt_br: hint.description_pt_br,
                        ruleset_version: hint.ruleset_version.to_owned(),
                    })
                    .collect(),
                estimated_jlpt: token.estimated_jlpt,
            })
            .collect();
        Ok(GameCorpusAnalysis {
            game_sha256,
            total_dialog_count: source.total_dialog_count,
            sampled_dialog_count,
            corrected_dialog_count,
            raw_dialog_count,
            text_character_count: corpus.chars().count(),
            period_start,
            period_end,
            sample_limit: 100,
            text_limit: TEXT_LIMIT,
            sample_truncated,
            dictionary_version: kotobaboy_japanese_nlp::dictionary_version().to_owned(),
            grammar_ruleset_version: kotobaboy_japanese_nlp::grammar_ruleset_version().to_owned(),
            tokens,
        })
    })
    .await
    .map_err(|error| format!("Análise do corpus não concluiu: {error}"))?
}

#[tauri::command]
pub(crate) fn analyze_japanese_grammar(text: String) -> Result<GrammarAnalysisSummary, String> {
    let (tokens, matches) = kotobaboy_japanese_nlp::grammar::analyze_grammar(&text)
        .map_err(|error| error.to_string())?;
    let patterns = kotobaboy_japanese_nlp::grammar::grammar_patterns()
        .iter()
        .map(|pattern| GrammarPatternSummary {
            id: pattern.id,
            title: pattern.title,
            form: pattern.form,
            explanation_pt_br: pattern.explanation_pt_br,
            conditions_pt_br: pattern.conditions_pt_br,
            register: pattern.register,
            reference_url: pattern.reference_url,
            jlpt_estimate: pattern.jlpt_estimate,
            examples: pattern
                .examples
                .iter()
                .map(|example| GrammarExampleSummary {
                    japanese: example.japanese,
                    note_pt_br: example.note_pt_br,
                })
                .collect(),
        })
        .collect();
    let comparisons = kotobaboy_japanese_nlp::grammar::pattern_comparisons()
        .iter()
        .map(|comparison| PatternComparisonSummary {
            id: comparison.id,
            title: comparison.title,
            pattern_ids: comparison.pattern_ids,
            summary_pt_br: comparison.summary_pt_br,
        })
        .collect();
    Ok(GrammarAnalysisSummary {
        ruleset_version: kotobaboy_japanese_nlp::grammar::GRAMMAR_RULESET_VERSION,
        tokens: tokens
            .into_iter()
            .map(|token| TokenSummary {
                surface: token.surface,
                dictionary_version: token.dictionary_version.to_owned(),
                start_byte: token.start_byte,
                end_byte: token.end_byte,
                start_utf16: token.start_utf16,
                end_utf16: token.end_utf16,
                lemma: token.lemma,
                reading: token.reading,
                part_of_speech: token.part_of_speech,
                conjugation_type: token.conjugation_type,
                conjugation_form: token.conjugation_form,
                grammar_hints: token
                    .grammar_hints
                    .into_iter()
                    .map(|hint| GrammarHintSummary {
                        rule_id: hint.rule_id,
                        description_pt_br: hint.description_pt_br,
                        ruleset_version: hint.ruleset_version.to_owned(),
                    })
                    .collect(),
                estimated_jlpt: token.estimated_jlpt,
            })
            .collect(),
        matches: matches
            .into_iter()
            .map(|found| GrammarMatchSummary {
                pattern_id: found.pattern_id,
                span: GrammarSpanSummary {
                    start_byte: found.span.start_byte,
                    end_byte: found.span.end_byte,
                    start_utf16: found.span.start_utf16,
                    end_utf16: found.span.end_utf16,
                    token_start: found.span.token_start,
                    token_end: found.span.token_end,
                },
                original: found.original,
                expansion_proposal: found.expansion_proposal,
                alternatives_pt_br: found.alternatives_pt_br,
                certainty: found.certainty,
                ruleset_version: found.ruleset_version,
            })
            .collect(),
        patterns,
        comparisons,
    })
}

#[tauri::command]
pub(crate) fn language_data_release(
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<String>, String> {
    language.release().map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn grammar_ruleset_version() -> String {
    kotobaboy_japanese_nlp::grammar_ruleset_version().to_owned()
}

#[tauri::command]
pub(crate) fn lookup_japanese_word(
    term: String,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Vec<DictionaryWord>, String> {
    language
        .lookup_words(&term, 10)
        .map(|words| {
            words
                .into_iter()
                .map(|word| {
                    let forms = word["kanji"]
                        .as_array()
                        .into_iter()
                        .flatten()
                        .filter_map(|item| item["text"].as_str().map(str::to_owned))
                        .chain(
                            word["kana"]
                                .as_array()
                                .into_iter()
                                .flatten()
                                .filter_map(|item| item["text"].as_str().map(str::to_owned)),
                        )
                        .collect();
                    let mut glosses = Vec::new();
                    for sense in word["sense"].as_array().into_iter().flatten() {
                        let mut grouped = std::collections::BTreeMap::<String, Vec<String>>::new();
                        for gloss in sense["gloss"].as_array().into_iter().flatten() {
                            if let (Some(language), Some(text)) =
                                (gloss["lang"].as_str(), gloss["text"].as_str())
                            {
                                grouped
                                    .entry(language.to_owned())
                                    .or_default()
                                    .push(text.to_owned());
                            }
                        }
                        for (language, definitions) in grouped {
                            glosses.push(DictionaryGloss {
                                language,
                                definitions,
                            });
                        }
                    }
                    DictionaryWord { forms, glosses }
                })
                .collect()
        })
        .map_err(|error| error.to_string())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DictionaryWord {
    forms: Vec<String>,
    glosses: Vec<DictionaryGloss>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DictionaryGloss {
    language: String,
    definitions: Vec<String>,
}

#[tauri::command]
pub(crate) fn lookup_kanji(
    literal: String,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<serde_json::Value>, String> {
    language
        .lookup_kanji(&literal)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn lookup_kanji_strokes(
    literal: String,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<kotobaboy_storage::KanjiStrokeData>, String> {
    language
        .lookup_kanji_strokes(&literal)
        .map_err(|error| error.to_string())
}
