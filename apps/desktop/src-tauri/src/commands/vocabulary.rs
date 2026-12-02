use serde::Serialize;
use tauri::State;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VocabularySummary {
    id: i64,
    game_sha256: Option<String>,
    surface: String,
    lemma: Option<String>,
    reading: Option<String>,
    source_phrase: Option<String>,
    created_at: i64,
}

#[tauri::command]
pub(crate) fn save_vocabulary(
    game_sha256: String,
    surface: String,
    lemma: Option<String>,
    reading: Option<String>,
    source_phrase: String,
    source_dialog_id: Option<i64>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_vocabulary(
            &game_sha256,
            &surface,
            lemma.as_deref(),
            reading.as_deref(),
            &source_phrase,
            source_dialog_id,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_vocabulary(
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<VocabularySummary>, String> {
    storage
        .list_vocabulary()
        .map(|records| {
            records
                .into_iter()
                .map(|record| VocabularySummary {
                    id: record.id,
                    game_sha256: record.game_sha256,
                    surface: record.surface,
                    lemma: record.lemma,
                    reading: record.reading,
                    source_phrase: record.source_phrase,
                    created_at: record.created_at,
                })
                .collect()
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn remove_vocabulary(
    id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .remove_vocabulary(id)
        .map_err(|error| error.to_string())
}
