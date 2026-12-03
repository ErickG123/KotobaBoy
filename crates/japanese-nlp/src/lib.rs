use std::borrow::Cow;

pub mod grammar;

use lindera::{dictionary::load_dictionary, mode::Mode, segmenter::Segmenter};

const IPADIC_VERSION: &str = "embedded-ipadic (Lindera 7.0.0)";
const GRAMMAR_RULESET_VERSION: &str = grammar::GRAMMAR_RULESET_VERSION;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GrammarHint {
    pub rule_id: String,
    pub description_pt_br: String,
    pub ruleset_version: &'static str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TokenAnalysis {
    pub surface: String,
    pub dictionary_version: &'static str,
    /// Half-open UTF-8 byte range into the exact input string.
    pub start_byte: usize,
    pub end_byte: usize,
    /// Half-open UTF-16 code-unit range for JavaScript string consumers.
    pub start_utf16: usize,
    pub end_utf16: usize,
    pub lemma: Option<String>,
    pub reading: Option<String>,
    pub part_of_speech: Option<String>,
    pub conjugation_type: Option<String>,
    pub conjugation_form: Option<String>,
    pub grammar_hints: Vec<GrammarHint>,
    /// No JLPT level is inferred from IPADIC because the dictionary does not provide a reliable one.
    pub estimated_jlpt: Option<String>,
}

#[derive(Debug)]
pub enum AnalysisError {
    Dictionary(String),
    Tokenization(String),
    Alignment,
    InputTooLong,
}

impl std::fmt::Display for AnalysisError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Dictionary(message) | Self::Tokenization(message) => f.write_str(message),
            Self::Alignment => {
                f.write_str("tokenizacao nao preservou a superficie do texto original")
            }
            Self::InputTooLong => f.write_str("texto excede 20 mil caracteres"),
        }
    }
}
impl std::error::Error for AnalysisError {}

pub fn dictionary_version() -> &'static str {
    IPADIC_VERSION
}

pub fn grammar_ruleset_version() -> &'static str {
    GRAMMAR_RULESET_VERSION
}

fn token_range(
    text: &str,
    from_byte: usize,
    surface: &str,
) -> Option<(usize, usize, usize, usize)> {
    let relative = text.get(from_byte..)?.find(surface)?;
    let start_byte = from_byte + relative;
    let end_byte = start_byte + surface.len();
    let start_utf16 = text.get(..start_byte)?.encode_utf16().count();
    let end_utf16 = text.get(..end_byte)?.encode_utf16().count();
    Some((start_byte, end_byte, start_utf16, end_utf16))
}

fn grammar_hint(lemma: Option<&str>, surface: &str, pos: Option<&str>) -> Vec<GrammarHint> {
    if !pos.is_some_and(|value| value.starts_with("助詞")) {
        return Vec::new();
    }
    let particle = lemma.unwrap_or(surface);
    let (rule_id, description_pt_br) = match particle {
        "は" => (
            "particle-wa-topic",
            "Particula は: marcador de topico (estimativa contextual).",
        ),
        "が" => (
            "particle-ga-subject",
            "Particula が: possivel marcador de sujeito (estimativa contextual).",
        ),
        "を" => (
            "particle-wo-object",
            "Particula を: possivel marcador de objeto direto (estimativa contextual).",
        ),
        "へ" => (
            "particle-e-direction",
            "Particula へ: possivel marcador de direcao (estimativa contextual).",
        ),
        _ => return Vec::new(),
    };
    vec![GrammarHint {
        rule_id: rule_id.to_owned(),
        description_pt_br: description_pt_br.to_owned(),
        ruleset_version: GRAMMAR_RULESET_VERSION,
    }]
}

pub fn analyze(text: &str) -> Result<Vec<TokenAnalysis>, AnalysisError> {
    if text.chars().count() > 20_000 {
        return Err(AnalysisError::InputTooLong);
    }
    let dictionary = load_dictionary("embedded://ipadic")
        .map_err(|error| AnalysisError::Dictionary(error.to_string()))?;
    let segmenter = Segmenter::new(Mode::Normal, dictionary, None);
    let mut tokens = segmenter
        .segment(Cow::Borrowed(text))
        .map_err(|error| AnalysisError::Tokenization(error.to_string()))?;
    let mut cursor = 0;
    tokens
        .iter_mut()
        .map(|token| {
            let surface = token.surface.as_ref().to_string();
            let (start_byte, end_byte, start_utf16, end_utf16) =
                token_range(text, cursor, &surface).ok_or(AnalysisError::Alignment)?;
            cursor = end_byte;
            let details = token.details();
            let read = |index: usize| {
                details
                    .get(index)
                    .filter(|field| !field.is_empty() && **field != "*")
                    .map(|field| field.to_string())
            };
            let part_of_speech = read(0);
            let lemma = read(6);
            let grammar_hints = grammar_hint(lemma.as_deref(), &surface, part_of_speech.as_deref());
            Ok(TokenAnalysis {
                surface,
                dictionary_version: IPADIC_VERSION,
                start_byte,
                end_byte,
                start_utf16,
                end_utf16,
                grammar_hints,
                conjugation_type: read(4),
                conjugation_form: read(5),
                part_of_speech,
                lemma,
                reading: read(7),
                estimated_jlpt: None,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn segments_japanese_with_surface_lemma_reading_and_pos() {
        let tokens = analyze("猫が走る").unwrap();
        assert!(
            tokens
                .iter()
                .any(|token| token.surface == "猫"
                    && token.part_of_speech.as_deref() == Some("名詞"))
        );
        assert!(
            tokens
                .iter()
                .any(|token| token.surface == "が"
                    && token.part_of_speech.as_deref() == Some("助詞"))
        );
        assert!(tokens.iter().any(|token| token.surface == "走る"));
        assert!(tokens.iter().all(|token| token.estimated_jlpt.is_none()));
        let verb = tokens.iter().find(|token| token.surface == "走る").unwrap();
        assert!(verb.conjugation_type.is_some());
        assert!(verb.conjugation_form.is_some());
        assert_eq!(verb.dictionary_version, IPADIC_VERSION);
        assert!(tokens.iter().all(|token| {
            token.end_byte - token.start_byte == token.surface.len()
                && token.end_utf16 - token.start_utf16 == token.surface.encode_utf16().count()
        }));
        assert!(
            tokens
                .iter()
                .any(|token| token.grammar_hints.iter().any(|hint| {
                    hint.rule_id == "particle-ga-subject"
                        && hint.ruleset_version == GRAMMAR_RULESET_VERSION
                }))
        );
    }

    #[test]
    fn rejects_unbounded_input() {
        assert!(matches!(
            analyze(&"日".repeat(20_001)),
            Err(AnalysisError::InputTooLong)
        ));
    }

    #[test]
    fn offsets_report_utf8_bytes_and_utf16_units_for_japanese_text() {
        let sample = "猫😀猫";
        assert_eq!(token_range(sample, 0, "猫"), Some((0, 3, 0, 1)));
        assert_eq!(token_range(sample, 3, "猫"), Some((7, 10, 3, 4)));
        assert_eq!(token_range(sample, 3, "犬"), None);
    }

    #[test]
    fn particle_hints_are_versioned_and_conservatively_labeled() {
        let hints = grammar_hint(Some("は"), "は", Some("助詞,係助詞"));
        assert_eq!(hints.len(), 1);
        assert_eq!(hints[0].rule_id, "particle-wa-topic");
        assert_eq!(hints[0].ruleset_version, GRAMMAR_RULESET_VERSION);
        assert!(hints[0].description_pt_br.contains("estimativa"));
        assert!(grammar_hint(Some("に"), "に", Some("助詞,格助詞")).is_empty());
    }
}
