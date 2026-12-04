use std::{
    collections::{HashMap, HashSet},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

use super::AppSession;

#[tauri::command]
pub(crate) async fn local_ollama_models() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        use kotobaboy_translation_runtime::{
            OllamaLocalProvider, TranslationProvider, TranslationStatus,
        };
        let provider = OllamaLocalProvider;
        match provider.status()? {
            TranslationStatus::Ready => provider.list_models(),
            TranslationStatus::Unavailable | TranslationStatus::Disabled => Ok(Vec::new()),
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

#[derive(Clone, Default)]
pub(crate) struct TranslationJobs(Arc<Mutex<TranslationJobRegistry>>);

#[derive(Default)]
struct TranslationJobRegistry {
    active: HashMap<String, Arc<AtomicBool>>,
    cancelled_before_start: HashSet<String>,
}

fn valid_translation_request_id(request_id: &str) -> bool {
    !request_id.is_empty()
        && request_id.len() <= 128
        && request_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '-')
}

fn request_translation_cancellation(
    registry: &mut TranslationJobRegistry,
    request_id: String,
) -> bool {
    if let Some(cancellation) = registry.active.get(&request_id) {
        cancellation.store(true, Ordering::Release);
        true
    } else if registry.cancelled_before_start.len() < 64 {
        registry.cancelled_before_start.insert(request_id);
        true
    } else {
        false
    }
}

#[tauri::command]
pub(crate) async fn translate_locally(
    text: String,
    model: String,
    request_id: String,
    include_context: bool,
    include_glossary: Option<bool>,
    include_story_context: Option<bool>,
    app: tauri::AppHandle,
) -> Result<kotobaboy_translation_runtime::Translation, String> {
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador de tradução inválido.".into());
    }
    let jobs = app.state::<TranslationJobs>().inner().clone();
    let runtime = app
        .state::<emulator_runtime::EmulatorRuntime>()
        .inner()
        .clone();
    let storage = app.state::<kotobaboy_storage::AppStorage>().inner().clone();
    let session = app.state::<AppSession>().current_session_id()?;
    let cancellation = Arc::new(AtomicBool::new(false));
    {
        let mut registry = jobs
            .0
            .lock()
            .map_err(|_| "Estado de tradução indisponível.".to_owned())?;
        if registry.active.contains_key(&request_id) {
            return Err("Já existe uma tradução com este identificador.".into());
        }
        if registry.cancelled_before_start.remove(&request_id) {
            cancellation.store(true, Ordering::Release);
        }
        registry
            .active
            .insert(request_id.clone(), Arc::clone(&cancellation));
    }
    let request_id_for_cleanup = request_id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        (|| {
            let mut context = if include_context {
                let game_sha256 = runtime
                    .status()
                    .rom
                    .ok_or_else(|| "Carregue um jogo para usar contexto da sessão.".to_owned())?
                    .sha256;
                storage
                    .recent_translation_context(&game_sha256, &session)
                    .map_err(|error| error.to_string())?
            } else {
                String::new()
            };
            if include_story_context.unwrap_or(false) {
                let game_sha256 = runtime
                    .status()
                    .rom
                    .ok_or_else(|| "Load a game to use its story context.".to_owned())?
                    .sha256;
                if let Some(cursor) = storage
                    .latest_session_dialog_id(&game_sha256, &session)
                    .map_err(|error| error.to_string())?
                {
                    let bundle = storage
                        .context_bundle(&game_sha256, &session, cursor, "", 500)
                        .map_err(|error| error.to_string())?;
                    if !bundle.text.is_empty() {
                        let separator = usize::from(!context.is_empty());
                        let recent_budget =
                            1_000usize.saturating_sub(bundle.text.chars().count() + separator);
                        let recent: String = context
                            .chars()
                            .rev()
                            .take(recent_budget)
                            .collect::<Vec<_>>()
                            .into_iter()
                            .rev()
                            .collect();
                        context = if recent.is_empty() {
                            bundle.text
                        } else {
                            format!("{recent}\n{}", bundle.text)
                        };
                    }
                }
            }
            let glossary_terms = if include_glossary.unwrap_or(false) {
                let game_sha256 = runtime
                    .status()
                    .rom
                    .ok_or_else(|| "Load a game to use its glossary.".to_owned())?
                    .sha256;
                storage
                    .matching_glossary(Some(&game_sha256), &text, 32)
                    .map_err(|error| error.to_string())?
                    .into_iter()
                    .map(|entry| kotobaboy_translation_runtime::GlossaryTerm {
                        source_term: entry.source_term,
                        preferred_translation: entry.preferred_translation,
                    })
                    .collect::<Vec<_>>()
            } else {
                Vec::new()
            };
            let cache_context =
                kotobaboy_translation_runtime::translation_context_key(&context, &glossary_terms)?;
            if cancellation.load(Ordering::Acquire) {
                return Err("Tradução cancelada.".into());
            }
            if let Some(game) = runtime.status().rom
                && let Some(reviewed) = storage
                    .reviewed_translation(&game.sha256, &text, &cache_context)
                    .map_err(|error| error.to_string())?
            {
                return Ok(kotobaboy_translation_runtime::Translation {
                    uncertain: false,
                    text: reviewed,
                    model: "revisão humana".into(),
                    provider: "Memória revisada local".into(),
                    provider_version: "human-review-v1".into(),
                    context: cache_context,
                });
            }
            let provider_name = "Ollama local (127.0.0.1)";
            let provider_version = kotobaboy_translation_runtime::OLLAMA_PROVIDER_VERSION;
            if let Some(cached_text) = storage
                .cached_translation(
                    &text,
                    &cache_context,
                    provider_name,
                    &model,
                    provider_version,
                )
                .map_err(|error| error.to_string())?
            {
                return Ok(kotobaboy_translation_runtime::Translation {
                    uncertain: cached_text.contains("[incerto]"),
                    text: cached_text,
                    model: model.clone(),
                    provider: provider_name.into(),
                    provider_version: provider_version.into(),
                    context: cache_context,
                });
            }
            kotobaboy_translation_runtime::translate_with_glossary(
                &text,
                &model,
                &context,
                &glossary_terms,
                &cancellation,
            )
        })()
    })
    .await;
    if let Ok(mut registry) = jobs.0.lock() {
        registry.active.remove(&request_id_for_cleanup);
        registry
            .cancelled_before_start
            .remove(&request_id_for_cleanup);
    }
    result.map_err(|error| error.to_string())?
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct CompanionChatChunkPayload {
    request_id: String,
    text: String,
}

#[tauri::command]
pub(crate) async fn companion_chat_locally(
    window: WebviewWindow,
    app: AppHandle,
    request_id: String,
    model: String,
    turns: Vec<kotobaboy_translation_runtime::ConversationTurn>,
) -> Result<kotobaboy_translation_runtime::LocalChatResult, String> {
    if window.label() != "main" {
        return Err("A conversa local só pode ser iniciada pela janela principal.".into());
    }
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador da conversa local inválido.".into());
    }
    let jobs = app.state::<TranslationJobs>().inner().clone();
    let cancellation = Arc::new(AtomicBool::new(false));
    {
        let mut registry = jobs
            .0
            .lock()
            .map_err(|_| "Estado de conversa local indisponível.".to_owned())?;
        if registry.active.contains_key(&request_id) {
            return Err("Já existe uma tarefa com este identificador.".into());
        }
        if registry.cancelled_before_start.remove(&request_id) {
            cancellation.store(true, Ordering::Release);
        }
        registry
            .active
            .insert(request_id.clone(), Arc::clone(&cancellation));
    }
    let request_id_for_cleanup = request_id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        kotobaboy_translation_runtime::chat_with_ollama(
            &model,
            &turns,
            &cancellation,
            &mut |text| {
                app.emit_to(
                    "main",
                    "companion-chat-chunk",
                    CompanionChatChunkPayload {
                        request_id: request_id.clone(),
                        text: text.to_owned(),
                    },
                )
                .map_err(|_| "Não foi possível atualizar o fluxo da conversa local.".to_owned())
            },
        )
    })
    .await
    .map_err(|error| error.to_string());
    if let Ok(mut registry) = jobs.0.lock() {
        registry.active.remove(&request_id_for_cleanup);
        registry
            .cancelled_before_start
            .remove(&request_id_for_cleanup);
    }
    result?
}

#[tauri::command]
pub(crate) fn cancel_companion_chat(
    request_id: String,
    jobs: State<'_, TranslationJobs>,
) -> Result<bool, String> {
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador da conversa local inválido.".into());
    }
    let mut registry = jobs
        .0
        .lock()
        .map_err(|_| "Estado de conversa local indisponível.".to_owned())?;
    Ok(request_translation_cancellation(&mut registry, request_id))
}

#[tauri::command]
pub(crate) fn cancel_translation(
    request_id: String,
    jobs: State<'_, TranslationJobs>,
) -> Result<bool, String> {
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador de tradução inválido.".into());
    }
    let mut registry = jobs
        .0
        .lock()
        .map_err(|_| "Estado de tradução indisponível.".to_owned())?;
    Ok(request_translation_cancellation(&mut registry, request_id))
}

#[cfg(test)]
mod translation_job_tests {
    use super::{TranslationJobs, request_translation_cancellation, valid_translation_request_id};
    use std::sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    };

    #[test]
    fn translation_job_clones_share_cancellation_state() {
        let jobs = TranslationJobs::default();
        let worker_jobs = jobs.clone();
        let cancellation = Arc::new(AtomicBool::new(false));
        let mut registry = jobs.0.lock().expect("translation registry lock");
        registry
            .active
            .insert("request-1".to_owned(), Arc::clone(&cancellation));
        drop(registry);

        let worker_registry = worker_jobs.0.lock().expect("translation registry lock");
        let active_cancellation = worker_registry.active.get("request-1");
        assert!(active_cancellation.is_some());
        if let Some(active_cancellation) = active_cancellation {
            active_cancellation.store(true, Ordering::Release);
        }
        assert!(cancellation.load(Ordering::Acquire));
    }

    #[test]
    fn translation_request_ids_are_bounded_and_transport_safe() {
        assert!(valid_translation_request_id("request-123-abc"));
        assert!(!valid_translation_request_id(""));
        assert!(!valid_translation_request_id("request/one"));
        assert!(!valid_translation_request_id(&"x".repeat(129)));
    }

    #[test]
    fn cancellation_queue_remains_bounded() {
        let jobs = TranslationJobs::default();
        let mut registry = jobs.0.lock().expect("translation registry lock");
        for index in 0..64 {
            assert!(request_translation_cancellation(
                &mut registry,
                format!("request-{index}")
            ));
        }
        assert_eq!(registry.cancelled_before_start.len(), 64);
        assert!(!request_translation_cancellation(
            &mut registry,
            "request-over-limit".to_owned()
        ));
    }
}
