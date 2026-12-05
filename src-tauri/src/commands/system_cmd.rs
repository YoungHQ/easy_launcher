// System and application management commands
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::{
    apply_launcher_shortcut, current_timestamp, detect_everything_status, icons,
    normalize_setting_value, read_everything_search_options, storage_export_dir,
    validate_import_setting, write_bool_setting, ConfigExport, ConfigExportResult,
    ConfigImportPreviewResult, ConfigImportResult, EverythingSearchOptions, EverythingStatus,
    IconCacheClearResult, SearchResultCacheStore, ShortcutStatusStore, StorageState, StorageStatus,
    UpdateCheckResult, EXPORTABLE_SETTING_KEYS,
};
use std::fs;
use tauri::{AppHandle, State};

// ============================================================================
// App Version & Updates
// ============================================================================

#[tauri::command]
pub fn get_app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub async fn check_for_updates(app: AppHandle, include_prerelease: bool) -> UpdateCheckResult {
    crate::updates::check_for_updates(&app.package_info().version.to_string(), include_prerelease)
        .await
}

#[tauri::command]
pub fn open_update_release_page(url: String) -> Result<(), String> {
    if !crate::updates::is_allowed_release_url(&url) {
        return Err("Release 链接无效".into());
    }

    crate::open_url(&url)
}

// ============================================================================
// Icon Cache Management
// ============================================================================

#[tauri::command]
pub fn icon_cache_status() -> Result<icons::IconCacheStatus, String> {
    icons::icon_cache_status()
}

#[tauri::command]
pub fn clear_icon_cache(
    search_cache: State<'_, SearchResultCacheStore>,
) -> Result<IconCacheClearResult, String> {
    let cleared_count = icons::clear_icon_cache()?;
    if let Ok(mut cache) = search_cache.lock() {
        cache.clear_icon_paths();
    }
    let status = icons::icon_cache_status()?;
    Ok(IconCacheClearResult {
        cleared_count,
        status,
    })
}

// ============================================================================
// Storage & Settings
// ============================================================================

#[tauri::command]
pub fn storage_status(storage: State<'_, StorageState>) -> Result<StorageStatus, String> {
    storage
        .lock()
        .map_err(|_| "无法读取存储状态".to_string())
        .map(|storage| storage.status())
}

#[tauri::command]
pub fn get_setting(
    key: String,
    storage: State<'_, StorageState>,
) -> Result<Option<String>, String> {
    if key == "startup.enabled" {
        return crate::startup::is_startup_enabled().map(|enabled| Some(enabled.to_string()));
    }
    storage
        .lock()
        .map_err(|_| "无法读取设置".to_string())?
        .get_setting(&key)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_setting(
    key: String,
    value: String,
    app: AppHandle,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    let normalized_value = normalize_setting_value(&key, &value)?;
    if key == "startup.enabled" {
        let storage = storage.lock().map_err(|_| "无法写入设置".to_string())?;
        return crate::startup::apply_startup_enabled(&app, &storage, normalized_value == "true");
    }
    storage
        .lock()
        .map_err(|_| "无法写入设置".to_string())?
        .set_setting(&key, &normalized_value)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Startup Management
// ============================================================================

#[tauri::command]
pub fn set_startup_enabled(
    enabled: bool,
    app: AppHandle,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法写入开机自启动设置".to_string())?;

    crate::startup::apply_startup_enabled(&app, &storage, enabled)
}

// ============================================================================
// Config Import/Export
// ============================================================================

#[tauri::command]
pub fn export_config(storage: State<'_, StorageState>) -> Result<ConfigExportResult, String> {
    let storage = storage.lock().map_err(|_| "无法导出配置".to_string())?;
    let settings = storage
        .export_settings(EXPORTABLE_SETTING_KEYS)
        .map_err(|error| error.to_string())?;
    let custom_commands = storage
        .list_custom_commands()
        .map_err(|error| error.to_string())?;
    let phrases = storage.list_phrases().map_err(|error| error.to_string())?;
    let web_search_templates = storage
        .list_web_search_templates()
        .map_err(|error| error.to_string())?;
    let exclusion_rules = storage
        .list_exclusion_rules()
        .map_err(|error| error.to_string())?;
    let export = ConfigExport {
        version: 1,
        product: "Easy Launcher".into(),
        exported_at: current_timestamp(),
        settings,
        custom_commands,
        phrases,
        web_search_templates,
        exclusion_rules,
    };
    let export_dir = storage_export_dir(&storage)?;
    fs::create_dir_all(&export_dir).map_err(|error| format!("创建导出目录失败：{error}"))?;
    let path = export_dir.join(format!(
        "easy-launcher-config-{}.json",
        export.exported_at.replace([':', '.'], "-")
    ));
    let content = serde_json::to_string_pretty(&export)
        .map_err(|error| format!("序列化配置失败：{error}"))?;
    fs::write(&path, content).map_err(|error| format!("写入配置失败：{error}"))?;

    Ok(ConfigExportResult {
        path: path.display().to_string(),
        setting_count: export.settings.len(),
    })
}

#[tauri::command]
pub fn import_config(
    path: String,
    script_import_mode: Option<String>,
    app: AppHandle,
    storage: State<'_, StorageState>,
    shortcut_status: State<'_, ShortcutStatusStore>,
) -> Result<ConfigImportResult, String> {
    let content =
        fs::read_to_string(path.trim()).map_err(|error| format!("读取配置文件失败：{error}"))?;
    let export: ConfigExport =
        serde_json::from_str(&content).map_err(|error| format!("配置 JSON 无效：{error}"))?;

    if export.version != 1 {
        return Err(format!("不支持的配置版本：{}", export.version));
    }
    let script_count = export
        .custom_commands
        .iter()
        .filter(|command| command.command_type == "script")
        .count();
    let script_import_mode = script_import_mode.as_deref();
    if script_count > 0 && !matches!(script_import_mode, Some("include" | "skip")) {
        return Err("导入配置包含脚本命令，请先确认脚本风险并选择导入方式".into());
    }

    let allowed_keys = EXPORTABLE_SETTING_KEYS
        .iter()
        .copied()
        .collect::<std::collections::HashSet<_>>();
    let imported_shortcut = export.settings.get("launcher.shortcut").cloned();
    let storage = storage.lock().map_err(|_| "无法导入配置".to_string())?;
    let mut imported_count = 0;
    let mut ignored_count = 0;

    if let Some(shortcut) = imported_shortcut.as_deref() {
        apply_launcher_shortcut(&app, &storage, shortcut_status.inner(), shortcut)?;
        imported_count += 1;
    }

    for (key, value) in export.settings {
        if allowed_keys.contains(key.as_str()) {
            if key == "launcher.shortcut" {
                continue;
            }
            let normalized_value = validate_import_setting(&key, &value)?;
            if key == "startup.enabled" {
                // A development import must not overwrite the installed app's
                // registration or fail halfway through the rest of the import.
                if tauri::is_dev() {
                    ignored_count += 1;
                    continue;
                }
                crate::startup::apply_startup_enabled(
                    &app,
                    &storage,
                    normalized_value.trim() == "true",
                )?;
                imported_count += 1;
                continue;
            }
            storage
                .set_setting(&key, &normalized_value)
                .map_err(|error| error.to_string())?;
            imported_count += 1;
        } else {
            ignored_count += 1;
        }
    }

    for command in export.custom_commands {
        if command.command_type == "script" && script_import_mode == Some("skip") {
            ignored_count += 1;
            continue;
        }
        storage
            .upsert_custom_command(crate::CustomCommandInput {
                id: Some(command.id),
                name: command.name,
                command_type: command.command_type,
                target: command.target,
                shell: command.shell,
                keep_window: command.keep_window,
                execution_policy: command.execution_policy,
            })
            .map_err(|error| error.to_string())?;
        imported_count += 1;
    }

    for phrase in export.phrases {
        storage
            .upsert_phrase(crate::PhraseInput {
                id: Some(phrase.id),
                title: phrase.title,
                text: phrase.text,
            })
            .map_err(|error| error.to_string())?;
        imported_count += 1;
    }

    for template in export.web_search_templates {
        storage
            .upsert_web_search_template(crate::WebSearchTemplateInput {
                id: Some(template.id),
                keyword: template.keyword,
                name: template.name,
                url_template: template.url_template,
            })
            .map_err(|error| error.to_string())?;
        imported_count += 1;
    }

    for rule in export.exclusion_rules {
        storage
            .upsert_exclusion_rule(crate::ExclusionRuleInput {
                id: Some(rule.id),
                match_type: rule.match_type,
                pattern: rule.pattern,
            })
            .map_err(|error| error.to_string())?;
        imported_count += 1;
    }

    Ok(ConfigImportResult {
        imported_count,
        ignored_count,
    })
}

#[tauri::command]
pub fn preview_config_import(path: String) -> Result<ConfigImportPreviewResult, String> {
    let content =
        fs::read_to_string(path.trim()).map_err(|error| format!("读取配置文件失败：{error}"))?;
    let export: ConfigExport =
        serde_json::from_str(&content).map_err(|error| format!("配置 JSON 无效：{error}"))?;

    if export.version != 1 {
        return Err(format!("不支持的配置版本：{}", export.version));
    }

    Ok(ConfigImportPreviewResult {
        script_count: export
            .custom_commands
            .iter()
            .filter(|command| command.command_type == "script")
            .count(),
        scripts: export
            .custom_commands
            .into_iter()
            .filter(|command| command.command_type == "script")
            .map(crate::ConfigImportScriptPreview::from)
            .collect(),
    })
}

// ============================================================================
// Everything Integration
// ============================================================================

#[tauri::command]
pub fn everything_status(storage: State<'_, StorageState>) -> Result<EverythingStatus, String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法读取 Everything 设置".to_string())?;
    Ok(detect_everything_status(
        storage
            .get_setting("everything.exe.path")
            .map_err(|error| error.to_string())?
            .as_deref(),
    ))
}

#[tauri::command]
pub fn set_everything_exe_path(
    path: String,
    storage: State<'_, StorageState>,
) -> Result<EverythingStatus, String> {
    let path = path.trim().to_string();
    crate::validate_everything_exe_path(&path)?;
    let storage = storage
        .lock()
        .map_err(|_| "无法保存 Everything 路径".to_string())?;
    storage
        .set_setting("everything.exe.path", &path)
        .map_err(|error| error.to_string())?;
    Ok(detect_everything_status(Some(&path)))
}

#[tauri::command]
pub fn get_everything_search_options(
    storage: State<'_, StorageState>,
) -> Result<EverythingSearchOptions, String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法读取 Everything 设置".to_string())?;
    read_everything_search_options(&storage)
}

#[tauri::command]
pub fn set_everything_search_options(
    options: EverythingSearchOptions,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法保存 Everything 设置".to_string())?;
    write_bool_setting(&storage, "everything.search.full_path", options.full_path)?;
    write_bool_setting(
        &storage,
        "everything.search.content",
        options.search_content,
    )?;
    Ok(())
}

#[tauri::command]
pub fn open_everything_download() -> Result<(), String> {
    crate::launch::open_path_or_url("https://www.voidtools.com/downloads/")
        .map_err(|error| format!("打开 Everything 下载页失败：{error}"))
}
