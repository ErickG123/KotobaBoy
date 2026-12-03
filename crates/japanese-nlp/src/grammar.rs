//! Conservative, token-aligned grammar hints. The catalogue is authored for KotobaBoy;
//! the linked references inform explanations but their example text is not copied.

use crate::{AnalysisError, TokenAnalysis, analyze};

pub const GRAMMAR_RULESET_VERSION: &str = "kotobaboy-grammar-0.2.0";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GrammarExample {
    pub japanese: &'static str,
    pub note_pt_br: &'static str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GrammarPattern {
    pub id: &'static str,
    pub title: &'static str,
    pub form: &'static str,
    pub explanation_pt_br: &'static str,
    pub conditions_pt_br: &'static str,
    pub register: &'static str,
    pub reference_url: &'static str,
    pub jlpt_estimate: Option<&'static str>,
    pub examples: &'static [GrammarExample],
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MorphologicalSpan {
    pub start_byte: usize,
    pub end_byte: usize,
    pub start_utf16: usize,
    pub end_utf16: usize,
    pub token_start: usize,
    pub token_end: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GrammarMatch {
    pub pattern_id: &'static str,
    pub span: MorphologicalSpan,
    pub original: String,
    pub expansion_proposal: Option<&'static str>,
    pub alternatives_pt_br: &'static [&'static str],
    /// Candidate means morphology supports the pattern, but sentence context can change meaning.
    pub certainty: &'static str,
    pub ruleset_version: &'static str,
}

const TE_OKU_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "明日までに準備しておく。",
    note_pt_br: "A ação é feita com antecedência para uso posterior.",
}];
const TE_SHIMAU_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "大事な手紙をなくしてしまった。",
    note_pt_br: "Pode sugerir conclusão ou resultado indesejado; o contexto decide.",
}];
const OBLIGATION_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "もう行かなきゃ。",
    note_pt_br: "Forma coloquial abreviada de uma construção de obrigação.",
}];
const TAI_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "今日は早く帰りたい。",
    note_pt_br: "Expressa desejo do sujeito; pessoa e contexto afetam a leitura.",
}];
const SHOULD_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "先に確認したほうがいい。",
    note_pt_br: "Sugestão; a força pode variar com contexto e entonação.",
}];
const PASSIVE_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "友だちに写真を見られた。",
    note_pt_br: "Forma compatível com passiva; pode haver leituras potenciais ou honoríficas.",
}];

const PATTERNS: &[GrammarPattern] = &[
    GrammarPattern {
        id: "te-oku",
        title: "Preparar uma ação para depois",
        form: "〜ておく / 〜とく",
        explanation_pt_br: "A forma com おく costuma apresentar uma ação feita em preparação para um momento posterior.",
        conditions_pt_br: "Depois da forma て; とく/どく são contrações coloquiais de ておく/でおく.",
        register: "neutro; contração coloquial",
        reference_url: "https://guidetojapanese.org/grammar_guide.pdf#page=120",
        jlpt_estimate: None,
        examples: TE_OKU_EXAMPLES,
    },
    GrammarPattern {
        id: "te-shimau",
        title: "Concluir ou lamentar um resultado",
        form: "〜てしまう / 〜ちゃう",
        explanation_pt_br: "しまう pode indicar conclusão ou um resultado não planejado/indesejado; não escolha uma nuance sem contexto.",
        conditions_pt_br: "Depois da forma て/で; ちゃう/じゃう são contrações coloquiais. As formas flexionadas podem aparecer em outros tempos.",
        register: "neutro; contração coloquial",
        reference_url: "https://guidetojapanese.org/learn/category/complete-guide/potential-and-uncertainty/",
        jlpt_estimate: None,
        examples: TE_SHIMAU_EXAMPLES,
    },
    GrammarPattern {
        id: "obligation-casual",
        title: "Obrigação coloquial",
        form: "〜なきゃ / 〜なくちゃ",
        explanation_pt_br: "Abreviações coloquiais de expressões de obrigação; a formulação expandida depende do contexto.",
        conditions_pt_br: "Pode derivar de 〜なければならない ou 〜なくてはならない; a forma curta, sozinha, não determina o complemento omitido.",
        register: "coloquial",
        reference_url: "https://guidetojapanese.org/learn/grammar/must",
        jlpt_estimate: None,
        examples: OBLIGATION_EXAMPLES,
    },
    GrammarPattern {
        id: "desiderative-tai",
        title: "Desejo",
        form: "radical verbal + たい",
        explanation_pt_br: "たい expressa desejo do sujeito. Em terceira pessoa, discurso citado e perguntas, a interpretação muda com o contexto.",
        conditions_pt_br: "A análise depende da flexão verbal anterior; たい também pode participar de outras construções.",
        register: "neutro; pares polidos e informais possíveis",
        reference_url: "https://guidetojapanese.org/learn/grammar/desire",
        jlpt_estimate: None,
        examples: TAI_EXAMPLES,
    },
    GrammarPattern {
        id: "advice-hou-ga-ii",
        title: "Sugestão com ほうがいい",
        form: "〜たほうがいい / 〜ないほうがいい",
        explanation_pt_br: "Apresenta uma recomendação; pode soar mais ou menos direta conforme a relação entre falantes.",
        conditions_pt_br: "A forma anterior costuma distinguir recomendação afirmativa e negativa; confirme o escopo no contexto.",
        register: "neutro",
        reference_url: "https://guidetojapanese.org/grammar_guide.pdf",
        jlpt_estimate: None,
        examples: SHOULD_EXAMPLES,
    },
    GrammarPattern {
        id: "potential-passive-ambiguous",
        title: "Forma verbal em 〜れる/〜られる",
        form: "〜れる / 〜られる",
        explanation_pt_br: "A sequência pode corresponder a potencial, passiva ou honorífico. Esta dica não escolhe uma leitura.",
        conditions_pt_br: "Exige sujeito, partículas e contexto discursivo para distinguir funções; trate como candidata.",
        register: "neutro; função honorífica depende da relação social",
        reference_url: "https://guidetojapanese.org/causepass.html",
        jlpt_estimate: None,
        examples: PASSIVE_EXAMPLES,
    },
];

pub fn grammar_patterns() -> &'static [GrammarPattern] {
    PATTERNS
}

pub fn analyze_grammar(
    text: &str,
) -> Result<(Vec<TokenAnalysis>, Vec<GrammarMatch>), AnalysisError> {
    let tokens = analyze(text)?;
    let matches = find_matches(text, &tokens);
    Ok((tokens, matches))
}

fn has_verb_pos(token: &TokenAnalysis) -> bool {
    token
        .part_of_speech
        .as_deref()
        .is_some_and(|pos| pos.starts_with("動詞") || pos.starts_with("助動詞"))
}

fn find_matches(text: &str, tokens: &[TokenAnalysis]) -> Vec<GrammarMatch> {
    let mut matches = Vec::new();
    for end in 0..tokens.len() {
        for (pattern_id, suffixes, expansion, alternatives) in [
            (
                "te-oku",
                &["ておく", "でおく", "とく", "どく"][..],
                Some("〜ておく"),
                &["preparação antecipada", "deixar algo em determinado estado"][..],
            ),
            (
                "te-shimau",
                &[
                    "てしまう",
                    "でしまう",
                    "ちゃう",
                    "じゃう",
                    "てしまった",
                    "でしまった",
                    "ちゃった",
                    "じゃった",
                ][..],
                Some("〜てしまう / 〜でしまう"),
                &["conclusão", "resultado não intencional"][..],
            ),
            (
                "obligation-casual",
                &["なきゃ", "なくちゃ", "なければならない", "なくてはならない"][..],
                Some("〜なければならない / 〜なくてはならない"),
                &["obrigação", "necessidade contextual"][..],
            ),
            (
                "desiderative-tai",
                &["たい", "たかった", "たくない", "たくなかった"][..],
                None,
                &["desejo do sujeito", "discurso citado/pergunta"][..],
            ),
            (
                "advice-hou-ga-ii",
                &["たほうがいい", "ないほうがいい"][..],
                None,
                &["sugestão", "avaliação contextual"][..],
            ),
            (
                "potential-passive-ambiguous",
                &["られる", "れる"][..],
                None,
                &["potencial", "passiva", "honorífico"][..],
            ),
        ] {
            if matches.iter().any(|found: &GrammarMatch| {
                found.pattern_id == pattern_id && found.span.end_byte == tokens[end].end_byte
            }) {
                continue;
            }
            for suffix in suffixes {
                let Some(start) = token_aligned_suffix_start(tokens, end, suffix) else {
                    continue;
                };
                let has_prior_verb = start > 0 && has_verb_pos(&tokens[start - 1]);
                let suffix_starts_with_verb_form =
                    pattern_id == "potential-passive-ambiguous" || pattern_id == "desiderative-tai";
                if suffix_starts_with_verb_form && !has_prior_verb {
                    continue;
                }
                let token_start = if has_prior_verb { start - 1 } else { start };
                let first = &tokens[token_start];
                let last = &tokens[end];
                let Some(original) = text.get(first.start_byte..last.end_byte) else {
                    continue;
                };
                matches.push(GrammarMatch {
                    pattern_id,
                    span: MorphologicalSpan {
                        start_byte: first.start_byte,
                        end_byte: last.end_byte,
                        start_utf16: first.start_utf16,
                        end_utf16: last.end_utf16,
                        token_start,
                        token_end: end + 1,
                    },
                    original: original.to_owned(),
                    expansion_proposal: expansion,
                    alternatives_pt_br: alternatives,
                    certainty: "candidate-context-required",
                    ruleset_version: GRAMMAR_RULESET_VERSION,
                });
                break;
            }
        }
    }
    matches.sort_by_key(|found| (found.span.start_byte, found.span.end_byte, found.pattern_id));
    matches
}

/// Matches a complete suffix only when it begins at a token boundary. This avoids
/// finding grammar labels inside unrelated lexical substrings.
fn token_aligned_suffix_start(tokens: &[TokenAnalysis], end: usize, suffix: &str) -> Option<usize> {
    let mut combined = String::new();
    for start in (0..=end).rev() {
        combined.insert_str(0, &tokens[start].surface);
        if combined == suffix {
            return Some(start);
        }
        if !suffix.ends_with(&combined) {
            return None;
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalogue_is_versioned_and_does_not_claim_jlpt_levels() {
        assert!(!grammar_patterns().is_empty());
        assert!(
            grammar_patterns()
                .iter()
                .all(|pattern| pattern.jlpt_estimate.is_none())
        );
        assert!(
            grammar_patterns()
                .iter()
                .all(|pattern| !pattern.reference_url.is_empty())
        );
    }

    #[test]
    fn matches_contracted_grammar_on_morphological_token_boundaries() {
        let (tokens, matches) = analyze_grammar("明日までに準備しとく。").unwrap();
        assert!(tokens.iter().any(|token| token.start_utf16 > 0));
        assert!(matches.iter().any(|found| found.pattern_id == "te-oku"));
        assert!(
            matches
                .iter()
                .all(|found| found.certainty == "candidate-context-required")
        );
    }

    #[test]
    fn offsets_remain_interoperable_after_supplementary_unicode() {
        let (tokens, matches) = analyze_grammar("😀明日までに準備しとく。").unwrap();
        let found = matches
            .iter()
            .find(|found| found.pattern_id == "te-oku")
            .unwrap();
        let text = "😀明日までに準備しとく。";
        assert_eq!(
            found.span.start_utf16,
            text[..found.span.start_byte].encode_utf16().count()
        );
        assert_eq!(
            found.span.end_utf16,
            text[..found.span.end_byte].encode_utf16().count()
        );
        assert!(tokens.iter().all(|token| token.end_byte <= text.len()));
    }

    #[test]
    fn unknown_text_has_no_invented_match() {
        let (_, matches) = analyze_grammar("かなだけの文章。").unwrap();
        assert!(matches.is_empty());
    }
}
