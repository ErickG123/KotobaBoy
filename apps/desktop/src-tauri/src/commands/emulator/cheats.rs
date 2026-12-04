use emulator_contracts::Platform;
use std::fs;
use tauri::State;
use tauri_plugin_dialog::DialogExt;

use super::save_state::{export_atomically, flush_sram_to_disk};

#[tauri::command]
pub(crate) fn set_emulator_cheats(
    app: tauri::AppHandle,
    cheats: Vec<emulator_contracts::EmulatorCheat>,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    let platform = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?
        .platform;
    validate_cheat_package_entries(&cheats, platform)?;
    if cheats.iter().any(|cheat| cheat.enabled) && !runtime.modified_session() {
        flush_sram_to_disk(&app, &runtime)?;
    }
    runtime
        .set_cheats(cheats)
        .map_err(|error| format!("mGBA rejeitou a lista de cheats: {error:?}"))
}

#[tauri::command]
pub(crate) fn export_cheat_package(
    app: tauri::AppHandle,
    cheats: Vec<emulator_contracts::EmulatorCheat>,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<bool, String> {
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?;
    validate_cheat_package_entries(&cheats, identity.platform)?;
    let package = emulator_contracts::EmulatorCheatPackage {
        schema_version: 1,
        platform: identity.platform,
        cheats,
    };
    let payload = serde_json::to_vec_pretty(&package).map_err(|error| error.to_string())?;
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Pacote local de códigos KotobaBoy", &["kbc"])
        .set_file_name("kotobaboy-codigos.kbc")
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let target = file
        .into_path()
        .map_err(|error| format!("Destino do pacote inválido: {error}"))?;
    if !is_kbc_path(&target) {
        return Err("O pacote de códigos precisa usar a extensão .kbc.".into());
    }
    export_atomically(&target, &payload)?;
    Ok(true)
}

#[tauri::command]
pub(crate) fn import_cheat_package(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<Option<emulator_contracts::EmulatorCheatPackage>, String> {
    let platform = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?
        .platform;
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Pacote local de códigos KotobaBoy", &["kbc"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let source = file
        .into_path()
        .map_err(|error| format!("Arquivo de códigos inválido: {error}"))?;
    if !is_kbc_path(&source) {
        return Err("Selecione um pacote .kbc do KotobaBoy.".into());
    }
    let metadata = fs::metadata(&source).map_err(|error| error.to_string())?;
    if !metadata.is_file() || metadata.len() > 64 * 1024 {
        return Err("O pacote de códigos excede o limite de 64 KiB.".into());
    }
    let payload = fs::read(source).map_err(|error| error.to_string())?;
    let package: emulator_contracts::EmulatorCheatPackage = serde_json::from_slice(&payload)
        .map_err(|error| format!("Pacote .kbc inválido: {error}"))?;
    if package.schema_version != 1 || package.platform != platform {
        return Err("Versão ou plataforma do pacote incompatível com o jogo atual.".into());
    }
    validate_cheat_package_entries(&package.cheats, platform)?;
    Ok(Some(package))
}

fn is_kbc_path(path: &std::path::Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("kbc"))
}

fn validate_cheat_package_entries(
    cheats: &[emulator_contracts::EmulatorCheat],
    platform: Platform,
) -> Result<(), String> {
    if cheats.len() > 128 {
        return Err("O pacote excede 128 códigos.".into());
    }
    let mut ids = std::collections::HashSet::with_capacity(cheats.len());
    for cheat in cheats {
        if cheat.id.is_empty()
            || cheat.id.len() > 64
            || cheat.name.trim().is_empty()
            || cheat.name.len() > 64
            || cheat.code.trim().is_empty()
            || cheat.code.len() > 128
            || !ids.insert(cheat.id.as_str())
        {
            return Err("Pacote contém códigos inválidos ou IDs duplicados.".into());
        }
        let format_matches = match platform {
            Platform::Gb | Platform::Gbc => matches!(
                cheat.format,
                emulator_contracts::EmulatorCheatFormat::GameBoyAuto
                    | emulator_contracts::EmulatorCheatFormat::GameBoyGameShark
                    | emulator_contracts::EmulatorCheatFormat::GameBoyGameGenie
                    | emulator_contracts::EmulatorCheatFormat::GameBoyVba
            ),
            Platform::Gba => matches!(
                cheat.format,
                emulator_contracts::EmulatorCheatFormat::GameAdvanceAuto
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceCodeBreaker
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceGameShark
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceActionReplay
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceVba
            ),
        };
        if !format_matches {
            return Err("Pacote contém formato incompatível com o console.".into());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cheat_packages_validate_schema_platform_ids_and_extension() {
        let gb_cheat = emulator_contracts::EmulatorCheat {
            id: "health".into(),
            name: "Health".into(),
            code: "C000:42".into(),
            format: emulator_contracts::EmulatorCheatFormat::GameBoyVba,
            origin: emulator_contracts::EmulatorCheatOrigin::Manual,
            enabled: false,
        };
        assert!(
            validate_cheat_package_entries(std::slice::from_ref(&gb_cheat), Platform::Gb).is_ok()
        );
        assert!(
            validate_cheat_package_entries(std::slice::from_ref(&gb_cheat), Platform::Gba).is_err()
        );
        assert!(is_kbc_path(std::path::Path::new("profile.KBC")));
        assert!(!is_kbc_path(std::path::Path::new("profile.json")));

        let package = emulator_contracts::EmulatorCheatPackage {
            schema_version: 1,
            platform: Platform::Gb,
            cheats: vec![gb_cheat],
        };
        let encoded = serde_json::to_vec(&package).expect("serialize local cheat package");
        let decoded: emulator_contracts::EmulatorCheatPackage =
            serde_json::from_slice(&encoded).expect("parse local cheat package");
        assert_eq!(decoded.schema_version, 1);
        assert_eq!(decoded.platform, Platform::Gb);
    }
}
