// Storage-related Tauri commands
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::storage::{
    CustomCommand, CustomCommandInput, ExclusionRule, ExclusionRuleInput, Phrase, PhraseInput,
    StorageState, WebSearchTemplate, WebSearchTemplateInput,
};
use crate::{
    read_password_options, read_search_source_settings, read_search_weight_settings,
    sanitize_password_options, write_bool_setting, write_weight_setting, PasswordOptions,
    SearchSourceSettings, SearchWeightSettings,
};
use tauri::State;

// ============================================================================
// Search Source Settings
// ============================================================================

#[tauri::command]
pub fn get_search_source_settings(
    storage: State<'_, StorageState>,
) -> Result<SearchSourceSettings, String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法读取搜索源设置".to_string())?;

    read_search_source_settings(&storage)
}

#[tauri::command]
pub fn set_search_source_settings(
    settings: SearchSourceSettings,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法写入搜索源设置".to_string())?;

    write_bool_setting(&storage, "search.source.apps", settings.apps)?;
    write_bool_setting(&storage, "search.source.files", settings.files)?;
    write_bool_setting(&storage, "search.source.calculator", settings.calculator)?;
    write_bool_setting(&storage, "search.source.system", settings.system)?;
    write_bool_setting(&storage, "search.source.ai", settings.ai)?;
    write_bool_setting(&storage, "search.source.phrase", settings.phrase)?;
    write_bool_setting(&storage, "search.source.web_search", settings.web_search)?;
    write_bool_setting(&storage, "search.source.tools", settings.tools)?;

    Ok(())
}

// ============================================================================
// Search Weight Settings
// ============================================================================

#[tauri::command]
pub fn get_search_weight_settings(
    storage: State<'_, StorageState>,
) -> Result<SearchWeightSettings, String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法读取搜索权重设置".to_string())?;

    read_search_weight_settings(&storage)
}

#[tauri::command]
pub fn set_search_weight_settings(
    settings: SearchWeightSettings,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法写入搜索权重设置".to_string())?;

    write_weight_setting(&storage, "search.weight.apps", settings.apps)?;
    write_weight_setting(&storage, "search.weight.files", settings.files)?;
    write_weight_setting(&storage, "search.weight.calculator", settings.calculator)?;
    write_weight_setting(&storage, "search.weight.system", settings.system)?;
    write_weight_setting(&storage, "search.weight.ai", settings.ai)?;
    write_weight_setting(&storage, "search.weight.phrase", settings.phrase)?;
    write_weight_setting(&storage, "search.weight.web_search", settings.web_search)?;
    write_weight_setting(&storage, "search.weight.tools", settings.tools)?;

    Ok(())
}

// ============================================================================
// Password Generator Options
// ============================================================================

#[tauri::command]
pub fn get_password_options(storage: State<'_, StorageState>) -> Result<PasswordOptions, String> {
    let storage = storage.lock().map_err(|_| "无法读取密码设置".to_string())?;

    read_password_options(&storage)
}

#[tauri::command]
pub fn set_password_options(
    options: PasswordOptions,
    storage: State<'_, StorageState>,
) -> Result<PasswordOptions, String> {
    let options = sanitize_password_options(options);
    let storage = storage.lock().map_err(|_| "无法写入密码设置".to_string())?;

    storage
        .set_setting("tools.password.length", &options.length.to_string())
        .map_err(|error| error.to_string())?;
    write_bool_setting(&storage, "tools.password.uppercase", options.uppercase)?;
    write_bool_setting(&storage, "tools.password.lowercase", options.lowercase)?;
    write_bool_setting(&storage, "tools.password.digits", options.digits)?;
    write_bool_setting(&storage, "tools.password.hyphen", options.hyphen)?;
    write_bool_setting(&storage, "tools.password.underscore", options.underscore)?;
    write_bool_setting(&storage, "tools.password.special", options.special)?;
    write_bool_setting(&storage, "tools.password.brackets", options.brackets)?;

    Ok(options)
}

// ============================================================================
// Custom Commands CRUD
// ============================================================================

#[tauri::command]
pub fn list_custom_commands(
    storage: State<'_, StorageState>,
) -> Result<Vec<CustomCommand>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取自定义命令".to_string())?
        .list_custom_commands()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_custom_command(
    input: CustomCommandInput,
    storage: State<'_, StorageState>,
) -> Result<CustomCommand, String> {
    storage
        .lock()
        .map_err(|_| "无法保存自定义命令".to_string())?
        .upsert_custom_command(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_custom_command(id: String, storage: State<'_, StorageState>) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除自定义命令".to_string())?
        .delete_custom_command(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Phrases CRUD
// ============================================================================

#[tauri::command]
pub fn list_phrases(storage: State<'_, StorageState>) -> Result<Vec<Phrase>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取快捷短语".to_string())?
        .list_phrases()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_phrase(input: PhraseInput, storage: State<'_, StorageState>) -> Result<Phrase, String> {
    storage
        .lock()
        .map_err(|_| "无法保存快捷短语".to_string())?
        .upsert_phrase(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_phrase(id: String, storage: State<'_, StorageState>) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除快捷短语".to_string())?
        .delete_phrase(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Web Search Templates CRUD
// ============================================================================

#[tauri::command]
pub fn list_web_search_templates(
    storage: State<'_, StorageState>,
) -> Result<Vec<WebSearchTemplate>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取网页搜索模板".to_string())?
        .list_web_search_templates()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_web_search_template(
    input: WebSearchTemplateInput,
    storage: State<'_, StorageState>,
) -> Result<WebSearchTemplate, String> {
    storage
        .lock()
        .map_err(|_| "无法保存网页搜索模板".to_string())?
        .upsert_web_search_template(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_web_search_template(
    id: String,
    storage: State<'_, StorageState>,
) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除网页搜索模板".to_string())?
        .delete_web_search_template(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Exclusion Rules CRUD
// ============================================================================

#[tauri::command]
pub fn list_exclusion_rules(
    storage: State<'_, StorageState>,
) -> Result<Vec<ExclusionRule>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取隐藏规则".to_string())?
        .list_exclusion_rules()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_exclusion_rule(
    input: ExclusionRuleInput,
    storage: State<'_, StorageState>,
) -> Result<ExclusionRule, String> {
    storage
        .lock()
        .map_err(|_| "无法保存隐藏规则".to_string())?
        .upsert_exclusion_rule(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_exclusion_rule(id: String, storage: State<'_, StorageState>) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除隐藏规则".to_string())?
        .delete_exclusion_rule(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Config Export / Import
// Note: These remain in lib.rs due to complex dependencies on helper functions
// - export_config: depends on EXPORTABLE_SETTING_KEYS, current_timestamp, storage_export_dir
// - import_config: depends on apply_launcher_shortcut, validate_import_setting, startup::apply_startup_enabled
// ============================================================================
