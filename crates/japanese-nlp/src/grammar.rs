//! Conservative, token-aligned grammar hints. The catalogue is authored for KotobaBoy;
//! the linked references inform explanations but their example text is not copied.

use crate::{AnalysisError, TokenAnalysis, analyze};

pub const GRAMMAR_RULESET_VERSION: &str = "kotobaboy-grammar-0.4.0";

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
pub struct PatternComparison {
    pub id: &'static str,
    pub title: &'static str,
    pub pattern_ids: &'static [&'static str],
    pub summary_pt_br: &'static str,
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

const CONDITIONAL_BA_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "時間があれば、少し休みます。",
    note_pt_br: "A forma com ば apresenta uma condição; a relação com o resultado depende do contexto.",
}];
const CONDITIONAL_TARA_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "駅に着いたら、連絡してください。",
    note_pt_br: "A forma com たら pode indicar condição ou o momento em que algo acontece.",
}];
const CONDITIONAL_CONTEXT_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "時間があるなら、散歩しよう。",
    note_pt_br: "なら toma um contexto como condição; と pode descrever um resultado esperado ou automático.",
}];
const VOLITIONAL_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "今日は早く帰ろう。",
    note_pt_br: "A forma volitiva pode expressar intenção ou convite, conforme o contexto.",
}];
const CAUSATIVE_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "先生は学生に本を読ませた。",
    note_pt_br: "A forma causativa pode expressar permissão ou fazer alguém agir; o contexto decide.",
}];
const TEIRU_CASUAL_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "今、何をしてるの？",
    note_pt_br: "Forma coloquial associada a ている; てんの pode aparecer em fala informal ou dialetal.",
}];
const INTENTION_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "来年、日本へ行くつもりです。",
    note_pt_br: "つもり expressa uma intenção atribuída ao sujeito; não é apenas uma previsão neutra.",
}];
const BEKI_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "約束は守るべきだ。",
    note_pt_br: "べき pode apresentar dever ou expectativa; o peso depende do contexto.",
}];
const TE_MIRU_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "新しい料理を作ってみる。",
    note_pt_br: "〜てみる sugere experimentar ou tentar realizar uma ação.",
}];
const TE_ARU_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "机の上に本が置いてある。",
    note_pt_br: "〜てある costuma indicar estado resultante de uma ação intencional anterior.",
}];
const HONORIFIC_GOZAIMASU_EXAMPLES: &[GrammarExample] = &[GrammarExample {
    japanese: "いつもありがとうございます。",
    note_pt_br: "でございます / ございます marca registro polido ou formal.",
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
    GrammarPattern {
        id: "conditional-ba",
        title: "Condição com ば",
        form: "verbo/adjetivo na forma condicional + ば",
        explanation_pt_br: "Apresenta uma condição. A construção pode soar mais geral ou lógica, mas a relação exata depende da frase.",
        conditions_pt_br: "Exige uma base identificada morfologicamente como forma condicional; uma ocorrência isolada de ば não basta.",
        register: "neutro",
        reference_url: "https://guidetojapanese.org/conditional.html",
        jlpt_estimate: None,
        examples: CONDITIONAL_BA_EXAMPLES,
    },
    GrammarPattern {
        id: "conditional-tara",
        title: "Condição ou sequência com たら",
        form: "forma passada + ら",
        explanation_pt_br: "Pode indicar uma condição, uma sequência temporal ou uma situação descoberta depois; não equivale sempre a 'se'.",
        conditions_pt_br: "O candidato é emitido quando a análise reconhece a base verbal/adjetival e o auxiliar condicional たら.",
        register: "neutro; comum na fala",
        reference_url: "https://guidetojapanese.org/conditional.html",
        jlpt_estimate: None,
        examples: CONDITIONAL_TARA_EXAMPLES,
    },
    GrammarPattern {
        id: "conditional-nara",
        title: "Condição contextual com なら",
        form: "contexto assumido + なら",
        explanation_pt_br: "Apresenta o resultado sob um contexto assumido; não é intercambiável com todas as outras formas condicionais.",
        conditions_pt_br: "O candidato exige conteúdo nominal ou verbal antes de なら e permanece sujeito à leitura da frase inteira.",
        register: "neutro",
        reference_url: "https://guidetojapanese.org/conditional.html",
        jlpt_estimate: None,
        examples: CONDITIONAL_CONTEXT_EXAMPLES,
    },
    GrammarPattern {
        id: "conditional-to",
        title: "Condição/resultado com と",
        form: "forma simples + と",
        explanation_pt_br: "Pode ligar uma condição a um resultado esperado, habitual ou automático; a partícula também tem outros usos frequentes.",
        conditions_pt_br: "A regra só considera uma forma verbal/adjetival simples imediatamente antes de と; citação e outros usos continuam possíveis.",
        register: "neutro",
        reference_url: "https://guidetojapanese.org/conditional.html",
        jlpt_estimate: None,
        examples: CONDITIONAL_CONTEXT_EXAMPLES,
    },
    GrammarPattern {
        id: "volitional",
        title: "Intenção ou convite",
        form: "forma volitiva informal/polida",
        explanation_pt_br: "A forma volitiva pode expressar uma decisão do falante ou um convite; a pessoa e o contexto mudam a leitura.",
        conditions_pt_br: "O candidato depende da forma verbal volitiva registrada pelo analisador; não classifica automaticamente intenção versus convite.",
        register: "informal ou polido",
        reference_url: "https://guidetojapanese.org/grammar_guide.pdf#page=122",
        jlpt_estimate: None,
        examples: VOLITIONAL_EXAMPLES,
    },
    GrammarPattern {
        id: "causative",
        title: "Forma causativa",
        form: "base verbal + せる / させる",
        explanation_pt_br: "Pode indicar que alguém faz outra pessoa agir ou permite que ela aja; a nuance não é determinada pela forma isolada.",
        conditions_pt_br: "Exige uma sequência de tokens compatível com uma base verbal e o auxiliar causativo.",
        register: "neutro; pares polidos possíveis",
        reference_url: "https://guidetojapanese.org/causepass.html",
        jlpt_estimate: None,
        examples: CAUSATIVE_EXAMPLES,
    },
    GrammarPattern {
        id: "te-iru-colloquial",
        title: "Contração coloquial de ている",
        form: "てる / でる / てんの",
        explanation_pt_br: "Pode corresponder a uma forma reduzida de ている. てんの é informal e pode refletir uso dialetal; a expansão é apenas uma proposta.",
        conditions_pt_br: "Requer uma base verbal anterior e uma das terminações reconhecidas; não corrige nem altera o texto original.",
        register: "coloquial; algumas formas podem ser dialetais",
        reference_url: "https://guidetojapanese.org/enduring.html",
        jlpt_estimate: None,
        examples: TEIRU_CASUAL_EXAMPLES,
    },
    GrammarPattern {
        id: "intention-tsumori",
        title: "Intenção com つもり",
        form: "forma verbal simples + つもり",
        explanation_pt_br: "Apresenta uma intenção atribuída ao sujeito; não confirma que a ação ocorrerá.",
        conditions_pt_br: "O candidato requer um verbo imediatamente antes de つもり; formas negativas também podem ocorrer.",
        register: "neutro; polidez marcada pela frase ao redor",
        reference_url: "https://www.mangolanguages.com/resources/learn/grammar/japanese/the-volitional-form-how-to-state-intentions-or-suggest-actions-in-japanese/",
        jlpt_estimate: None,
        examples: INTENTION_EXAMPLES,
    },
    GrammarPattern {
        id: "obligation-beki",
        title: "Dever ou expectativa com べき",
        form: "verbo simples + べき",
        explanation_pt_br: "Apresenta uma obrigação, recomendação forte ou expectativa; a força pragmática depende da relação entre falantes.",
        conditions_pt_br: "É uma dica morfológica e pode conflitar com usos lexicais; confirme a função no contexto.",
        register: "neutro; pode soar assertivo",
        reference_url: "https://guidetojapanese.org/grammar_guide.pdf#page=117",
        jlpt_estimate: None,
        examples: BEKI_EXAMPLES,
    },
    GrammarPattern {
        id: "te-miru",
        title: "Experimentar ou tentar com 〜てみる",
        form: "〜てみる / 〜でみる",
        explanation_pt_br: "Apresenta uma ação realizada para experimentar ou verificar o resultado.",
        conditions_pt_br: "Combina forma て com o auxiliar みる; em contextos literais pode manter o sentido de olhar.",
        register: "neutro; polidez conforme conjugação de みる",
        reference_url: "https://guidetojapanese.org/grammar_guide.pdf#page=121",
        jlpt_estimate: None,
        examples: TE_MIRU_EXAMPLES,
    },
    GrammarPattern {
        id: "te-aru",
        title: "Estado resultante com 〜てある",
        form: "〜てある / 〜である",
        explanation_pt_br: "Indica que algo permanece em certo estado como resultado de uma ação intencional.",
        conditions_pt_br: "O candidato requer forma て seguida de ある; diferencie de である copulativo pelo contexto.",
        register: "neutro",
        reference_url: "https://guidetojapanese.org/grammar_guide.pdf#page=119",
        jlpt_estimate: None,
        examples: TE_ARU_EXAMPLES,
    },
    GrammarPattern {
        id: "honorific-gozaimasu",
        title: "Registro polido/formal com ございます",
        form: "〜ございます / 〜ております",
        explanation_pt_br: "Marca registro cortês ou formal, comum em atendimentos, falas cerimoniais e diálogos respeitosos.",
        conditions_pt_br: "Identificação morfológica de sufixo cortês; não atribui identidade ou classe social ao falante.",
        register: "formal / cortês (keigo)",
        reference_url: "https://guidetojapanese.org/honorifics.html",
        jlpt_estimate: None,
        examples: HONORIFIC_GOZAIMASU_EXAMPLES,
    },
];

const PATTERN_COMPARISONS: &[PatternComparison] = &[
    PatternComparison {
        id: "te-aspects",
        title: "Auxiliares com forma て (おく / しまう / みる / ある)",
        pattern_ids: &["te-oku", "te-shimau", "te-miru", "te-aru"],
        summary_pt_br: "ておく prepara algo para depois; てしまう indica conclusão ou algo inesperado; てみる expressa tentar/experimentar; てある descreve estado resultante de ação prévia.",
    },
    PatternComparison {
        id: "desire-intention",
        title: "Desejo e intenção",
        pattern_ids: &["desiderative-tai", "volitional", "intention-tsumori"],
        summary_pt_br: "たい apresenta desejo; a forma volitiva pode marcar decisão ou convite; つもり atribui uma intenção ao sujeito.",
    },
    PatternComparison {
        id: "advice-obligation",
        title: "Conselho e dever",
        pattern_ids: &["advice-hou-ga-ii", "obligation-beki"],
        summary_pt_br: "ほうがいい costuma formular conselho; べき tende a apresentar dever ou expectativa mais forte, conforme o contexto.",
    },
    PatternComparison {
        id: "conditional-ba-tara",
        title: "Comparação de condicionais",
        pattern_ids: &[
            "conditional-ba",
            "conditional-tara",
            "conditional-nara",
            "conditional-to",
        ],
        summary_pt_br: "ば, たら, なら e と apresentam relações condicionais diferentes: なら toma um contexto assumido, と pode indicar resultados esperados e たら também marca sequência temporal.",
    },
];

pub fn grammar_patterns() -> &'static [GrammarPattern] {
    PATTERNS
}

pub fn pattern_comparisons() -> &'static [PatternComparison] {
    PATTERN_COMPARISONS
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
            (
                "te-miru",
                &[
                    "てみる",
                    "でみる",
                    "てみた",
                    "でみた",
                    "てみます",
                    "でみます",
                ][..],
                Some("〜てみる / 〜でみる"),
                &["tentar fazer", "experimentar para ver o resultado"][..],
            ),
            (
                "te-aru",
                &["てある", "てあります"][..],
                Some("〜てある"),
                &["estado resultante de ação intencional"][..],
            ),
            (
                "honorific-gozaimasu",
                &["ございます", "ております", "でおります"][..],
                None,
                &["registro cortês", "keigo humilde/polido"][..],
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
    append_advanced_candidates(text, tokens, &mut matches);
    matches.sort_by_key(|found| (found.span.start_byte, found.span.end_byte, found.pattern_id));
    matches
}

fn append_advanced_candidates(
    text: &str,
    tokens: &[TokenAnalysis],
    matches: &mut Vec<GrammarMatch>,
) {
    for end in 0..tokens.len() {
        if tokens[end].surface == "ば" && end > 0 {
            let base = &tokens[end - 1];
            let conditional_base = base.conjugation_form.as_deref() == Some("仮定形")
                && base
                    .part_of_speech
                    .as_deref()
                    .is_some_and(|pos| pos.starts_with("動詞") || pos.starts_with("形容詞"));
            if conditional_base {
                push_candidate(
                    text,
                    tokens,
                    matches,
                    CandidateSpec {
                        pattern_id: "conditional-ba",
                        token_start: end - 1,
                        token_end: end,
                        expansion_proposal: None,
                        alternatives_pt_br: &["condição", "relação lógica/contextual"],
                    },
                );
            }
        }

        if let Some(start) = token_aligned_suffix_start(tokens, end, "たら")
            && start > 0
            && has_verb_or_adjective_pos(&tokens[start - 1])
        {
            push_candidate(
                text,
                tokens,
                matches,
                CandidateSpec {
                    pattern_id: "conditional-tara",
                    token_start: start - 1,
                    token_end: end,
                    expansion_proposal: None,
                    alternatives_pt_br: &["condição", "sequência temporal"],
                },
            );
        }

        if tokens[end].surface == "なら" && end > 0 && has_content_pos(&tokens[end - 1]) {
            push_candidate(
                text,
                tokens,
                matches,
                CandidateSpec {
                    pattern_id: "conditional-nara",
                    token_start: end - 1,
                    token_end: end,
                    expansion_proposal: None,
                    alternatives_pt_br: &["contexto assumido", "condição contextual"],
                },
            );
        }

        if tokens[end].surface == "と" && end > 0 {
            let base = &tokens[end - 1];
            let simple_base = matches!(
                base.conjugation_form.as_deref(),
                Some("基本形") | Some("終止形")
            ) && base
                .part_of_speech
                .as_deref()
                .is_some_and(|pos| pos.starts_with("動詞") || pos.starts_with("形容詞"));
            if simple_base {
                push_candidate(
                    text,
                    tokens,
                    matches,
                    CandidateSpec {
                        pattern_id: "conditional-to",
                        token_start: end - 1,
                        token_end: end,
                        expansion_proposal: None,
                        alternatives_pt_br: &["resultado esperado", "condição habitual"],
                    },
                );
            }
        }

        if tokens[end].surface == "う" && end > 0 {
            let base = &tokens[end - 1];
            if base.conjugation_form.as_deref() == Some("未然ウ接続") && has_verb_pos(base) {
                push_candidate(
                    text,
                    tokens,
                    matches,
                    CandidateSpec {
                        pattern_id: "volitional",
                        token_start: end - 1,
                        token_end: end,
                        expansion_proposal: None,
                        alternatives_pt_br: &["intenção", "convite/sugestão"],
                    },
                );
            }
        }

        let causative_auxiliary = tokens[end]
            .lemma
            .as_deref()
            .is_some_and(|lemma| lemma == "せる" || lemma == "させる");
        if causative_auxiliary && end > 0 && has_verb_pos(&tokens[end - 1]) {
            push_candidate(
                text,
                tokens,
                matches,
                CandidateSpec {
                    pattern_id: "causative",
                    token_start: end - 1,
                    token_end: end,
                    expansion_proposal: Some("forma causativa (expansão contextual)"),
                    alternatives_pt_br: &["fazer alguém agir", "permitir que alguém aja"],
                },
            );
        }

        for (pattern_id, suffix, alternatives) in [
            (
                "intention-tsumori",
                "つもり",
                &["intenção", "plano atribuído ao sujeito"][..],
            ),
            (
                "obligation-beki",
                "べき",
                &["dever", "expectativa/recomendação forte"][..],
            ),
        ] {
            if let Some(start) = token_aligned_suffix_start(tokens, end, suffix)
                && start > 0
                && has_verb_pos(&tokens[start - 1])
            {
                push_candidate(
                    text,
                    tokens,
                    matches,
                    CandidateSpec {
                        pattern_id,
                        token_start: start - 1,
                        token_end: end,
                        expansion_proposal: None,
                        alternatives_pt_br: alternatives,
                    },
                );
            }
        }

        let contracted_teiru = matches!(tokens[end].surface.as_str(), "てる" | "でる");
        if contracted_teiru && end > 0 && has_verb_pos(&tokens[end - 1]) {
            push_candidate(
                text,
                tokens,
                matches,
                CandidateSpec {
                    pattern_id: "te-iru-colloquial",
                    token_start: end - 1,
                    token_end: end,
                    expansion_proposal: Some("ている (proposta contextual)"),
                    alternatives_pt_br: &["ação em curso", "estado resultante"],
                },
            );
        }

        if tokens[end].surface == "の"
            && end > 1
            && tokens[end - 1].surface == "てん"
            && has_verb_pos(&tokens[end - 2])
        {
            push_candidate(
                text,
                tokens,
                matches,
                CandidateSpec {
                    pattern_id: "te-iru-colloquial",
                    token_start: end - 2,
                    token_end: end,
                    expansion_proposal: Some("ているの (proposta contextual)"),
                    alternatives_pt_br: &["pergunta informal", "estado/ação contextual"],
                },
            );
        }
    }
}

fn has_content_pos(token: &TokenAnalysis) -> bool {
    token.part_of_speech.as_deref().is_some_and(|pos| {
        pos.starts_with("名詞") || pos.starts_with("動詞") || pos.starts_with("形容詞")
    })
}

fn has_verb_or_adjective_pos(token: &TokenAnalysis) -> bool {
    token.part_of_speech.as_deref().is_some_and(|pos| {
        pos.starts_with("動詞") || pos.starts_with("助動詞") || pos.starts_with("形容詞")
    })
}

struct CandidateSpec {
    pattern_id: &'static str,
    token_start: usize,
    token_end: usize,
    expansion_proposal: Option<&'static str>,
    alternatives_pt_br: &'static [&'static str],
}

fn push_candidate(
    text: &str,
    tokens: &[TokenAnalysis],
    matches: &mut Vec<GrammarMatch>,
    candidate: CandidateSpec,
) {
    let CandidateSpec {
        pattern_id,
        token_start,
        token_end,
        expansion_proposal,
        alternatives_pt_br,
    } = candidate;
    let last = &tokens[token_end];
    if matches
        .iter()
        .any(|found| found.pattern_id == pattern_id && found.span.end_byte == last.end_byte)
    {
        return;
    }
    let first = &tokens[token_start];
    let Some(original) = text.get(first.start_byte..last.end_byte) else {
        return;
    };
    matches.push(GrammarMatch {
        pattern_id,
        span: MorphologicalSpan {
            start_byte: first.start_byte,
            end_byte: last.end_byte,
            start_utf16: first.start_utf16,
            end_utf16: last.end_utf16,
            token_start,
            token_end: token_end + 1,
        },
        original: original.to_owned(),
        expansion_proposal,
        alternatives_pt_br,
        certainty: "candidate-context-required",
        ruleset_version: GRAMMAR_RULESET_VERSION,
    });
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
        assert!(pattern_comparisons().iter().all(|comparison| {
            comparison.pattern_ids.len() >= 2
                && comparison.pattern_ids.iter().all(|pattern_id| {
                    grammar_patterns()
                        .iter()
                        .any(|pattern| pattern.id == *pattern_id)
                })
        }));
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

    #[test]
    fn recognizes_conditionals_and_volitional_from_inflection() {
        let (_, matches) = analyze_grammar("食べれば早く帰ろう。").unwrap();
        assert!(matches.iter().any(|found| {
            found.pattern_id == "conditional-ba" && found.original == "食べれば"
        }));
        assert!(
            matches
                .iter()
                .any(|found| { found.pattern_id == "volitional" && found.original == "帰ろう" })
        );

        let (_, matches) = analyze_grammar("駅に着いたら連絡する。").unwrap();
        assert!(matches.iter().any(|found| {
            found.pattern_id == "conditional-tara" && found.original == "着いたら"
        }));
        let (_, matches) = analyze_grammar("寒かったら暖房をつける。").unwrap();
        assert!(matches.iter().any(|found| {
            found.pattern_id == "conditional-tara" && found.original == "寒かったら"
        }));

        let (_, matches) = analyze_grammar("時間があるなら散歩する。春になると花が咲く。").unwrap();
        assert!(matches.iter().any(|found| {
            found.pattern_id == "conditional-nara" && found.original == "あるなら"
        }));
        assert!(matches.iter().any(|found| {
            found.pattern_id == "conditional-to" && found.original == "なると"
        }));
    }

    #[test]
    fn recognizes_causative_and_contracted_teiru_candidates() {
        let (_, causative_matches) = analyze_grammar("学生に本を読ませた。").unwrap();
        assert!(
            causative_matches
                .iter()
                .any(|found| found.pattern_id == "causative")
        );

        let (_, contracted_matches) = analyze_grammar("今、何をしてんの？").unwrap();
        assert!(contracted_matches.iter().any(|found| {
            found.pattern_id == "te-iru-colloquial" && found.original == "してんの"
        }));
    }

    #[test]
    fn recognizes_intention_and_obligation_comparison_candidates() {
        let (_, matches) = analyze_grammar("来年は日本へ行くつもりだ。約束は守るべきだ。").unwrap();
        assert!(
            matches
                .iter()
                .any(|found| found.pattern_id == "intention-tsumori")
        );
        assert!(
            matches
                .iter()
                .any(|found| found.pattern_id == "obligation-beki")
        );
    }

    #[test]
    fn conditional_and_volitional_candidates_require_morphological_context() {
        let (_, matches) = analyze_grammar("ば、う。").unwrap();
        assert!(
            !matches
                .iter()
                .any(|found| { matches!(found.pattern_id, "conditional-ba" | "volitional") })
        );
    }

    #[test]
    fn recognizes_te_miru_te_aru_and_honorific_gozaimasu() {
        let (_, matches) =
            analyze_grammar("新しい料理を作ってみる。本が置いてある。ありがとうございます。")
                .unwrap();
        assert!(matches.iter().any(|found| found.pattern_id == "te-miru"));
        assert!(matches.iter().any(|found| found.pattern_id == "te-aru"));
        assert!(
            matches
                .iter()
                .any(|found| found.pattern_id == "honorific-gozaimasu")
        );
    }
}
