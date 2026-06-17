mod ai;
mod apps;
mod commands;
mod everything;
mod file_metadata;
mod icons;
mod launch;
mod pinyin_search;
mod process;
mod search;
mod selection;
mod selection_trigger;
mod shortcut;
mod slash_board;
mod startup;
mod storage;
mod tools;
mod updates;

use ai::{
    build_ai_request_messages, list_openai_compatible_models, merge_ai_params,
    run_ai_action as run_ai_action_inner, run_ai_action_stream as run_ai_action_stream_inner,
    send_openai_compatible_chat, test_openai_compatible_profile, AiChatCancelledEvent,
    AiChatDeltaEvent, AiChatDoneEvent, AiChatErrorEvent, AiChatSendRequest, AiChatStarted,
    AiConfig, AiRequest,
};
use apps::{launch_app, warm_app_scan_cache};
use chrono::{DateTime, Duration as ChronoDuration, Utc};
use clipboard_win::set_clipboard_string;
use commands::action_cmd::{
    capture_selection, copy_path, execute_result, get_pending_selection_capture, set_quick_access,
};
use commands::ai_cmd::{
    create_ai_conversation, delete_ai_assistant, delete_ai_conversation, delete_ai_message,
    delete_ai_model_profile, delete_ai_provider, delete_ai_provider_model, get_ai_config,
    list_ai_assistants, list_ai_conversations, list_ai_messages, list_ai_model_profiles,
    list_ai_models, list_ai_provider_models, list_ai_providers, list_ai_selection_actions,
    list_enabled_ai_provider_models, list_visible_ai_selection_actions, mark_ai_assistant_used,
    rename_ai_conversation, save_ai_assistant, save_ai_model_profile, save_ai_provider,
    save_ai_provider_model, save_ai_selection_action, set_ai_assistant_model, set_ai_config,
    set_ai_provider_model_enabled, set_ai_selection_action_model, test_ai_model_profile,
};
use commands::data_cmd::{
    clear_completed_todos, clear_query_selection_stats, clear_ranking_learning, clear_recent_items,
    clear_selection_marks, complete_todo, delete_pinned_result, delete_result_alias,
    delete_selection_mark, delete_todo, get_pending_todo_reminder, list_pinned_results,
    list_result_aliases, list_selection_marks, list_todos, save_result_alias, save_selection_mark,
    save_todo, set_result_pinned, set_selection_mark_limit, snooze_todo, update_selection_mark,
    update_todo,
};
use commands::shell_cmd::{
    copy_file_to_clipboard, delete_path, open_configured_editor, open_parent_dir,
    open_shortcut_target_parent, open_terminal_at_path, open_with_dialog, reveal_path,
    run_app_as_admin, run_app_as_different_user, validate_path_input, PathValidationStatus,
};
use commands::shortcut_cmd::{
    ai_shortcut_status, begin_shortcut_recording, finish_shortcut_recording,
    launcher_shortcut_status, set_ai_shortcut, set_launcher_shortcut,
};
use commands::storage_cmd::{
    delete_custom_command, delete_exclusion_rule, delete_phrase, delete_web_search_template,
    get_password_options, get_search_source_settings, get_search_weight_settings,
    list_custom_commands, list_exclusion_rules, list_phrases, list_web_search_templates,
    save_custom_command, save_exclusion_rule, save_phrase, save_web_search_template,
    set_password_options, set_search_source_settings, set_search_weight_settings,
};
use commands::system_cmd::{
    check_for_updates, clear_icon_cache, everything_status, export_config, get_app_version,
    get_everything_search_options, get_setting, icon_cache_status, import_config,
    open_everything_download, open_update_release_page, preview_config_import,
    set_everything_exe_path, set_everything_search_options, set_setting, set_startup_enabled,
    storage_status,
};
use commands::window_cmd::{
    hide_main_window, hide_selection_window, show_ai_settings_window, show_ai_window,
    show_search_window, show_selection_assistant, show_settings_window,
};
use everything::{detect_everything_status, EverythingStatus};
use process::{hidden_command, new_console_command};
use search::{
    apply_action_keyword_route, cached_search_diagnostics, default_search_core,
    log_search_diagnostics, merge_ranked_results, parse_action_keyword_query,
    parse_quick_entry_query, quick_entry_results, quick_entry_results_with_recents, ActionKind,
    CachedSearchResults, EverythingSearchOptions, ProviderTier, QuickEntryCategory,
    QuickEntryRoute, SearchContext, SearchDiagnostics, SearchResult, SearchResultCache,
    SearchSource,
};
use selection::{capture_selected_text, SelectionCaptureResult};
use selection_trigger::{SelectionTriggerHandle, SELECTION_TRIGGER_MODE_CTRL_MOUSE};
use serde::{Deserialize, Serialize};
use shortcut::{
    normalize_shortcut_label, parse_shortcut_label, shortcut_display, shortcut_matches_label,
};
use slash_board::normalize_slash_board_scope_settings;
#[cfg(test)]
use slash_board::DEFAULT_SLASH_BOARD_SCOPE_SETTINGS;
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};
use storage::{
    selection_conversation_title, AiModelProfile, AiProvider, AiProviderModel,
    AiProviderModelInput, CustomCommand, CustomCommandInput, ExclusionRule, ExclusionRuleInput,
    Phrase, PhraseInput, PinnedResult, PinnedResultInput, ResultAlias, ResultAliasInput,
    SelectionMark, SelectionMarkInput, SelectionMarkUpdateInput, Todo, TodoInput, TodoUpdateInput,
    WebSearchTemplate, WebSearchTemplateInput, SELECTION_MARK_LIMIT_SETTING_KEY,
    TRANSLATION_AI_ASSISTANT_ID,
};
use storage::{validate_selection_mark_limit, Storage, StorageState, StorageStatus};
use tauri::menu::MenuBuilder;
use tauri::tray::{TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri::{LogicalSize, PhysicalPosition, PhysicalSize};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tools::{sanitize_password_options, PasswordOptions};
use updates::UpdateCheckResult;

const LAUNCHER_SHORTCUT_LABEL: &str = "Alt+1";
const AI_SHORTCUT_LABEL: &str = "Alt+3";
const SELECTION_CAPTURE_EVENT: &str = "selection-captured";
const LAUNCHER_OPENED_EVENT: &str = "launcher-opened";
const AI_OPENED_EVENT: &str = "ai-opened";
const AI_STREAM_EVENT: &str = "ai-stream";
const AI_CHAT_DELTA_EVENT: &str = "ai-chat-delta";
const AI_CHAT_DONE_EVENT: &str = "ai-chat-done";
const AI_CHAT_ERROR_EVENT: &str = "ai-chat-error";

#[cfg(windows)]
static MAIN_SYSTEM_MENU_GUARD_HWND: std::sync::atomic::AtomicIsize =
    std::sync::atomic::AtomicIsize::new(0);
#[cfg(windows)]
static MAIN_SYSTEM_MENU_ORIGINAL_WNDPROC: std::sync::atomic::AtomicIsize =
    std::sync::atomic::AtomicIsize::new(0);
#[cfg(windows)]
static SHORTCUT_RECORDING_APP_HANDLE: std::sync::Mutex<Option<AppHandle>> =
    std::sync::Mutex::new(None);
const AI_CHAT_CANCELLED_EVENT: &str = "ai-chat-cancelled";
const SETTINGS_OPENED_EVENT: &str = "settings-opened";
const SEARCH_PROGRESS_EVENT: &str = "search-progress";
const SEARCH_ICONS_UPDATED_EVENT: &str = "search-icons-updated";
const TODO_REMINDER_EVENT: &str = "todo-reminder";
const TRAY_OPEN_SETTINGS_EVENT: &str = "tray-open-settings";
const TRAY_EVERYTHING_STATUS_EVENT: &str = "tray-everything-status";
const TRAY_MENU_OPEN: &str = "tray-open-main";
const TRAY_MENU_SETTINGS: &str = "tray-open-settings";
const TRAY_MENU_EVERYTHING: &str = "tray-check-everything";
const TRAY_MENU_EXIT: &str = "tray-exit";
// Persisted "x,y" of the launcher window so it reopens where the user last left
// it across restarts. Machine-specific, so deliberately NOT in
// EXPORTABLE_SETTING_KEYS.
const LAUNCHER_POSITION_SETTING_KEY: &str = "launcher.window.position";
const SEARCH_RESULT_LIMIT: usize = 20;
const QUICK_ENTRY_RECENT_STORAGE_LIMIT: usize = 50;
const SEARCH_CACHE_MAX_ENTRIES: usize = 64;
const SEARCH_CACHE_TTL: Duration = Duration::from_secs(45);
const SEARCH_WINDOW_WIDTH: u32 = 728;
const SEARCH_WINDOW_HEIGHT: u32 = 286;
const SETTINGS_WINDOW_WIDTH: u32 = 960;
const SETTINGS_WINDOW_HEIGHT: u32 = 700;
const AI_WINDOW_WIDTH: u32 = 1040;
const AI_WINDOW_HEIGHT: u32 = 680;
const SELECTION_PICKER_WINDOW_WIDTH: u32 = 520;
const SELECTION_PICKER_WINDOW_HEIGHT: u32 = 52;
const SELECTION_RESULT_WINDOW_WIDTH: u32 = 520;
const SELECTION_RESULT_WINDOW_HEIGHT: u32 = 420;
const REMINDER_WINDOW_WIDTH: u32 = 380;
const REMINDER_WINDOW_HEIGHT: u32 = 190;
const TODO_REMINDER_POLL_SECONDS: u64 = 25;
const TODO_REMINDER_SNOOZE_MINUTES: i64 = 10;
const DEFAULT_TOOL_MENU_ALIAS: &str = "/";
const CUSTOM_AI_PROMPT_TEMPLATE_LIMIT: usize = 12;
const AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS: usize = 24;
const AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS: usize = 20_000;
const EXPORTABLE_SETTING_KEYS: &[&str] = &[
    "launcher.shortcut",
    "launcher.double_alt.enabled",
    "ai.shortcut",
    "ai.prompt.custom_templates",
    "selection.enabled",
    "selection.trigger.mode",
    "selection.mark.limit",
    "file.editor.path",
    "folder.editor.path",
    "ui.language",
    "startup.enabled",
    "search.source.apps",
    "search.source.files",
    "search.source.calculator",
    "search.source.system",
    "search.source.ai",
    "search.source.phrase",
    "search.source.web_search",
    "search.source.tools",
    "search.weight.apps",
    "search.weight.files",
    "search.weight.calculator",
    "search.weight.system",
    "search.weight.ai",
    "search.weight.phrase",
    "search.weight.web_search",
    "search.weight.tools",
    "search.smart_ranking.enabled",
    "everything.search.full_path",
    "everything.search.content",
    "tools.menu.alias",
    "slash.board.scopes",
    "tools.password.length",
    "tools.password.uppercase",
    "tools.password.lowercase",
    "tools.password.digits",
    "tools.password.hyphen",
    "tools.password.underscore",
    "tools.password.special",
    "tools.password.brackets",
    "updates.check.enabled",
    "updates.check.interval_hours",
    "updates.check.include_prerelease",
];

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShortcutStatus {
    shortcut: String,
    registered: bool,
    message: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectionCaptureEvent {
    result: SelectionCaptureResult,
    x: Option<i32>,
    y: Option<i32>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TodoReminderPayload {
    todo: Todo,
    overdue: bool,
}

type ShortcutStatusStore = Mutex<ShortcutStatus>;

struct AiShortcutStatusStore(Mutex<ShortcutStatus>);

type AiCancelMap = Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>;
type SearchRequestTracker = Arc<AtomicU64>;
type SearchResultCacheStore = Arc<Mutex<SearchResultCache>>;
type LauncherWindowPositionStore = Mutex<Option<PhysicalPosition<i32>>>;
type SettingsPanelOpenStore = Arc<AtomicBool>;
type SelectionCaptureStore = Arc<Mutex<Option<SelectionCaptureEvent>>>;
type TodoReminderStore = Arc<Mutex<TodoReminderRuntimeState>>;

#[derive(Default)]
struct TodoReminderRuntimeState {
    queue: VecDeque<TodoReminderPayload>,
    current: Option<TodoReminderPayload>,
    active_ids: HashSet<String>,
}

impl TodoReminderRuntimeState {
    fn enqueue_due(&mut self, todos: Vec<Todo>, now: DateTime<Utc>) -> usize {
        let mut added = 0;
        for todo in todos {
            if !self.active_ids.insert(todo.id.clone()) {
                continue;
            }
            let overdue = parse_utc_time(&todo.remind_at)
                .map(|remind_at| remind_at < now - ChronoDuration::minutes(1))
                .unwrap_or(false);
            self.queue.push_back(TodoReminderPayload { todo, overdue });
            added += 1;
        }
        added
    }

    fn promote_next(&mut self) -> Option<TodoReminderPayload> {
        if self.current.is_none() {
            self.current = self.queue.pop_front();
        }
        self.current.clone()
    }

    fn finish(&mut self, id: &str) -> bool {
        let mut changed = false;
        if self
            .current
            .as_ref()
            .is_some_and(|payload| payload.todo.id == id)
        {
            self.current = None;
            changed = true;
        }
        let before_len = self.queue.len();
        self.queue.retain(|payload| payload.todo.id != id);
        changed |= before_len != self.queue.len();
        changed |= self.active_ids.remove(id);
        changed
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchSourceSettings {
    apps: bool,
    files: bool,
    calculator: bool,
    system: bool,
    ai: bool,
    phrase: bool,
    web_search: bool,
    tools: bool,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchWeightSettings {
    apps: f32,
    files: f32,
    calculator: f32,
    system: f32,
    ai: f32,
    phrase: f32,
    web_search: f32,
    tools: f32,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigExport {
    version: u32,
    product: String,
    exported_at: String,
    settings: HashMap<String, String>,
    #[serde(default)]
    custom_commands: Vec<CustomCommand>,
    #[serde(default)]
    phrases: Vec<Phrase>,
    #[serde(default)]
    web_search_templates: Vec<WebSearchTemplate>,
    #[serde(default)]
    exclusion_rules: Vec<ExclusionRule>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigExportResult {
    path: String,
    setting_count: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigImportResult {
    imported_count: usize,
    ignored_count: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigImportPreviewResult {
    script_count: usize,
    scripts: Vec<ConfigImportScriptPreview>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigImportScriptPreview {
    name: String,
    shell: Option<String>,
    keep_window: Option<bool>,
    execution_policy: Option<String>,
    target: String,
}

impl From<CustomCommand> for ConfigImportScriptPreview {
    fn from(command: CustomCommand) -> Self {
        Self {
            name: command.name,
            shell: command.shell,
            keep_window: command.keep_window,
            execution_policy: command.execution_policy,
            target: command.target,
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SettingsOpenedEvent {
    section: String,
    ai_tab: Option<String>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AiSelectionChatRequest {
    request_id: String,
    assistant_id: String,
    provider_id: String,
    model_name: String,
    selection_text: String,
    conversation_id: Option<String>,
    message: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchProgressEvent {
    request_id: u64,
    results: Vec<SearchResult>,
    diagnostics: SearchDiagnostics,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchIconUpdate {
    result_id: String,
    icon_path: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchIconsUpdatedEvent {
    request_id: u64,
    icons: Vec<SearchIconUpdate>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct IconCacheClearResult {
    cleared_count: usize,
    status: icons::IconCacheStatus,
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {name}. Tauri backend is connected.")
}

#[tauri::command]
async fn fetch_ai_provider_models(
    provider_id: String,
    storage: tauri::State<'_, StorageState>,
) -> Result<Vec<AiProviderModel>, String> {
    let provider = {
        let storage = storage
            .lock()
            .map_err(|_| "无法读取 AI 供应商".to_string())?;
        storage
            .get_ai_provider(&provider_id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "供应商不存在".to_string())?
    };
    let fetched = list_openai_compatible_models(&provider.base_url, &provider.api_key).await?;
    let storage = storage
        .lock()
        .map_err(|_| "无法写入 AI 模型列表".to_string())?;
    let existing = storage
        .list_ai_provider_models(Some(&provider.id))
        .map_err(|error| error.to_string())?;
    for (index, model_name) in fetched.iter().enumerate() {
        let existing_model = existing
            .iter()
            .find(|model| model.model_name == *model_name);
        storage
            .upsert_ai_provider_model(AiProviderModelInput {
                id: existing_model.map(|model| model.id.clone()),
                provider_id: provider.id.clone(),
                model_name: model_name.clone(),
                enabled: existing_model.map(|model| model.enabled).unwrap_or(false),
                sort_order: existing_model
                    .map(|model| model.sort_order)
                    .unwrap_or(index as i64),
            })
            .map_err(|error| error.to_string())?;
    }
    storage
        .list_ai_provider_models(Some(&provider.id))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn send_ai_chat_message(
    request: AiChatSendRequest,
    app: AppHandle,
    storage: tauri::State<'_, StorageState>,
    ai_cancels: tauri::State<'_, AiCancelMap>,
) -> Result<AiChatStarted, String> {
    let text = request.message.trim();
    if text.is_empty() {
        return Err("消息不能为空".into());
    }

    let (assistant, profile, conversation, previous_messages, user_message, assistant_message) = {
        let storage = storage.lock().map_err(|_| "无法准备 AI 聊天".to_string())?;
        let assistant = storage
            .get_ai_assistant(&request.assistant_id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "助手不存在".to_string())?;
        if !assistant.enabled {
            return Err("助手已禁用".into());
        }
        let profile = storage
            .get_ai_model_profile(&assistant.model_profile_id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "助手绑定的模型配置不存在".to_string())?;
        let conversation = if let Some(conversation_id) = request.conversation_id.as_deref() {
            storage
                .get_ai_conversation(conversation_id)
                .map_err(|error| error.to_string())?
                .ok_or_else(|| "会话不存在".to_string())?
        } else {
            storage
                .create_ai_conversation(&assistant.id, "")
                .map_err(|error| error.to_string())?
        };
        let previous_messages = storage
            .list_ai_messages(&conversation.id)
            .map_err(|error| error.to_string())?;
        let user_message = storage
            .insert_ai_message(&conversation.id, "user", text, "complete", None)
            .map_err(|error| error.to_string())?;
        let assistant_message = storage
            .insert_ai_message(&conversation.id, "assistant", "", "streaming", None)
            .map_err(|error| error.to_string())?;
        storage
            .mark_ai_assistant_used(&assistant.id)
            .map_err(|error| error.to_string())?;
        (
            assistant,
            profile,
            conversation,
            previous_messages,
            user_message,
            assistant_message,
        )
    };

    let params = merge_ai_params(&assistant, &profile);
    let messages = build_ai_request_messages(&assistant, &previous_messages, text);
    let cancelled = Arc::new(AtomicBool::new(false));
    ai_cancels
        .lock()
        .map_err(|_| "无法记录 AI 请求状态".to_string())?
        .insert(request.request_id.clone(), cancelled.clone());

    let storage = storage.inner().clone();
    let ai_cancels = ai_cancels.inner().clone();
    let request_id = request.request_id.clone();
    let conversation_id = conversation.id.clone();
    let message_id = assistant_message.id.clone();
    tauri::async_runtime::spawn(async move {
        let delta_app = app.clone();
        let delta_request_id = request_id.clone();
        let delta_conversation_id = conversation_id.clone();
        let delta_message_id = message_id.clone();
        let result = send_openai_compatible_chat(
            &profile,
            &params,
            &messages,
            cancelled.clone(),
            move |delta| {
                let _ = delta_app.emit(
                    AI_CHAT_DELTA_EVENT,
                    AiChatDeltaEvent {
                        request_id: delta_request_id.clone(),
                        conversation_id: delta_conversation_id.clone(),
                        message_id: delta_message_id.clone(),
                        delta,
                    },
                );
            },
        )
        .await;

        if let Ok(mut cancels) = ai_cancels.lock() {
            cancels.remove(&request_id);
        }

        match result {
            Ok(result) if result.cancelled => {
                if let Ok(storage) = storage.lock() {
                    let _ = storage.update_ai_message_status(
                        &message_id,
                        &result.content,
                        "error",
                        Some("AI 请求已取消"),
                    );
                }
                let _ = app.emit(
                    AI_CHAT_CANCELLED_EVENT,
                    AiChatCancelledEvent {
                        request_id,
                        conversation_id,
                        message_id,
                    },
                );
            }
            Ok(result) => {
                if let Ok(storage) = storage.lock() {
                    let _ = storage.update_ai_message_status(
                        &message_id,
                        &result.content,
                        "complete",
                        None,
                    );
                }
                let _ = app.emit(
                    AI_CHAT_DONE_EVENT,
                    AiChatDoneEvent {
                        request_id,
                        conversation_id,
                        message_id,
                        content: result.content,
                    },
                );
            }
            Err(error) => {
                if let Ok(storage) = storage.lock() {
                    let _ =
                        storage.update_ai_message_status(&message_id, "", "error", Some(&error));
                }
                let _ = app.emit(
                    AI_CHAT_ERROR_EVENT,
                    AiChatErrorEvent {
                        request_id,
                        conversation_id,
                        message_id,
                        error,
                    },
                );
            }
        }
    });

    Ok(AiChatStarted {
        request_id: request.request_id,
        conversation_id: conversation.id,
        user_message,
        assistant_message,
    })
}

#[tauri::command]
fn send_ai_selection_message(
    request: AiSelectionChatRequest,
    app: AppHandle,
    storage: tauri::State<'_, StorageState>,
    ai_cancels: tauri::State<'_, AiCancelMap>,
) -> Result<AiChatStarted, String> {
    let is_initial = request.conversation_id.is_none();
    let text = if is_initial {
        request.selection_text.trim()
    } else {
        request.message.as_deref().unwrap_or_default().trim()
    };
    if text.is_empty() {
        return Err("消息不能为空".into());
    }

    let (assistant, profile, conversation, previous_messages, user_message, assistant_message) = {
        let storage = storage
            .lock()
            .map_err(|_| "无法准备划词 AI 请求".to_string())?;
        let assistant = storage
            .get_ai_assistant(&request.assistant_id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "划词助手不存在".to_string())?;
        if !assistant.enabled {
            return Err("划词助手已禁用".into());
        }
        let action = storage
            .get_ai_selection_action(&assistant.id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "划词助手设置不存在".to_string())?;
        let provider = storage
            .get_ai_provider(&request.provider_id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "供应商不存在".to_string())?;
        let model = storage
            .get_ai_provider_model(&provider.id, &request.model_name)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "模型不存在".to_string())?;
        if !provider.enabled || !model.enabled {
            return Err("请先在 AI / 供应商模型 中启用至少一个模型".into());
        }

        let conversation = if let Some(conversation_id) = request.conversation_id.as_deref() {
            let conversation = storage
                .get_ai_conversation(conversation_id)
                .map_err(|error| error.to_string())?
                .ok_or_else(|| "会话不存在".to_string())?;
            if conversation.assistant_id != assistant.id {
                return Err("会话不属于当前划词助手".into());
            }
            conversation
        } else {
            let title =
                selection_conversation_title(&action.selection_label, &request.selection_text);
            storage
                .create_ai_conversation(&assistant.id, &title)
                .map_err(|error| error.to_string())?
        };
        let previous_messages = storage
            .list_ai_messages(&conversation.id)
            .map_err(|error| error.to_string())?;
        let user_message = storage
            .insert_ai_message(&conversation.id, "user", text, "complete", None)
            .map_err(|error| error.to_string())?;
        let assistant_message = storage
            .insert_ai_message(&conversation.id, "assistant", "", "streaming", None)
            .map_err(|error| error.to_string())?;
        storage
            .mark_ai_provider_model_used(&provider.id, &model.model_name)
            .map_err(|error| error.to_string())?;
        storage
            .mark_ai_assistant_used(&assistant.id)
            .map_err(|error| error.to_string())?;

        (
            assistant,
            provider_model_profile(&provider, &model),
            conversation,
            previous_messages,
            user_message,
            assistant_message,
        )
    };

    let params = merge_ai_params(&assistant, &profile);
    let messages = build_ai_request_messages(&assistant, &previous_messages, text);
    let cancelled = Arc::new(AtomicBool::new(false));
    ai_cancels
        .lock()
        .map_err(|_| "无法记录 AI 请求状态".to_string())?
        .insert(request.request_id.clone(), cancelled.clone());

    let storage = storage.inner().clone();
    let ai_cancels = ai_cancels.inner().clone();
    let request_id = request.request_id.clone();
    let conversation_id = conversation.id.clone();
    let message_id = assistant_message.id.clone();
    tauri::async_runtime::spawn(async move {
        let delta_app = app.clone();
        let delta_request_id = request_id.clone();
        let delta_conversation_id = conversation_id.clone();
        let delta_message_id = message_id.clone();
        let result = send_openai_compatible_chat(
            &profile,
            &params,
            &messages,
            cancelled.clone(),
            move |delta| {
                let _ = delta_app.emit(
                    AI_CHAT_DELTA_EVENT,
                    AiChatDeltaEvent {
                        request_id: delta_request_id.clone(),
                        conversation_id: delta_conversation_id.clone(),
                        message_id: delta_message_id.clone(),
                        delta,
                    },
                );
            },
        )
        .await;

        if let Ok(mut cancels) = ai_cancels.lock() {
            cancels.remove(&request_id);
        }

        match result {
            Ok(result) if result.cancelled => {
                if let Ok(storage) = storage.lock() {
                    let _ = storage.update_ai_message_status(
                        &message_id,
                        &result.content,
                        "error",
                        Some("AI 请求已取消"),
                    );
                }
                let _ = app.emit(
                    AI_CHAT_CANCELLED_EVENT,
                    AiChatCancelledEvent {
                        request_id,
                        conversation_id,
                        message_id,
                    },
                );
            }
            Ok(result) => {
                if let Ok(storage) = storage.lock() {
                    let _ = storage.update_ai_message_status(
                        &message_id,
                        &result.content,
                        "complete",
                        None,
                    );
                }
                let _ = app.emit(
                    AI_CHAT_DONE_EVENT,
                    AiChatDoneEvent {
                        request_id,
                        conversation_id,
                        message_id,
                        content: result.content,
                    },
                );
            }
            Err(error) => {
                if let Ok(storage) = storage.lock() {
                    let _ =
                        storage.update_ai_message_status(&message_id, "", "error", Some(&error));
                }
                let _ = app.emit(
                    AI_CHAT_ERROR_EVENT,
                    AiChatErrorEvent {
                        request_id,
                        conversation_id,
                        message_id,
                        error,
                    },
                );
            }
        }
    });

    Ok(AiChatStarted {
        request_id: request.request_id,
        conversation_id: conversation.id,
        user_message,
        assistant_message,
    })
}

#[tauri::command]
fn cancel_ai_chat_message(
    request_id: String,
    ai_cancels: tauri::State<'_, AiCancelMap>,
) -> Result<(), String> {
    cancel_ai_request(request_id, ai_cancels)
}

#[tauri::command]
async fn run_ai_action(
    request: AiRequest,
    storage: tauri::State<'_, StorageState>,
) -> Result<String, String> {
    let config = get_ai_config(storage)?;
    run_ai_action_inner(config, request).await
}

#[tauri::command]
fn run_ai_action_stream(
    request_id: String,
    request: AiRequest,
    app: AppHandle,
    storage: tauri::State<'_, StorageState>,
    ai_cancels: tauri::State<'_, AiCancelMap>,
) -> Result<(), String> {
    let config = get_ai_config(storage)?;
    let cancelled = Arc::new(AtomicBool::new(false));

    ai_cancels
        .lock()
        .map_err(|_| "无法记录 AI 请求状态".to_string())?
        .insert(request_id.clone(), cancelled.clone());

    let ai_cancels = ai_cancels.inner().clone();
    tauri::async_runtime::spawn(async move {
        let request_id_for_cleanup = request_id.clone();
        run_ai_action_stream_inner(request_id, config, request, cancelled, move |event| {
            let _ = app.emit(AI_STREAM_EVENT, event);
        })
        .await;

        if let Ok(mut cancels) = ai_cancels.lock() {
            cancels.remove(&request_id_for_cleanup);
        }
    });

    Ok(())
}

#[tauri::command]
fn cancel_ai_action(
    request_id: String,
    ai_cancels: tauri::State<'_, AiCancelMap>,
) -> Result<(), String> {
    cancel_ai_request(request_id, ai_cancels)
}

fn cancel_ai_request(
    request_id: String,
    ai_cancels: tauri::State<'_, AiCancelMap>,
) -> Result<(), String> {
    let cancels = ai_cancels
        .lock()
        .map_err(|_| "无法读取 AI 请求状态".to_string())?;

    if let Some(cancelled) = cancels.get(&request_id) {
        cancelled.store(true, Ordering::Relaxed);
        Ok(())
    } else {
        Err("没有正在运行的 AI 请求".into())
    }
}

fn provider_model_profile(provider: &AiProvider, model: &AiProviderModel) -> AiModelProfile {
    AiModelProfile {
        id: format!("{}:{}", provider.id, model.model_name),
        provider_type: provider.provider_type.clone(),
        name: provider.name.clone(),
        base_url: provider.base_url.clone(),
        api_key: provider.api_key.clone(),
        model_name: model.model_name.clone(),
        temperature: None,
        top_p: None,
        max_tokens: None,
        presence_penalty: None,
        frequency_penalty: None,
        stream: true,
        enabled: provider.enabled && model.enabled,
        sort_order: model.sort_order,
        last_used_at: model.last_used_at.clone(),
        created_at: model.created_at.clone(),
        updated_at: model.updated_at.clone(),
    }
}

fn ai_config_from_translation_assistant(storage: &Storage) -> Result<AiConfig, String> {
    let assistant = storage
        .get_ai_assistant(TRANSLATION_AI_ASSISTANT_ID)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "翻译助手不存在".to_string())?;
    let profile = storage
        .get_ai_model_profile(&assistant.model_profile_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "翻译助手绑定的模型配置不存在".to_string())?;

    Ok(AiConfig {
        base_url: profile.base_url,
        api_key: profile.api_key,
        model: profile.model_name,
        system_prompt: assistant.system_prompt,
    })
}

#[tauri::command]
fn search(query: String) -> Vec<SearchResult> {
    if query.trim().is_empty() {
        return Vec::new();
    }

    let enabled_sources = default_enabled_sources();
    let route = parse_action_keyword_query(&query);
    let enabled_sources = apply_action_keyword_route(&enabled_sources, &route);
    let password_options = PasswordOptions::default();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: Some(&password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };
    if let Some(quick_entry_route) = parse_quick_entry_query(&query, DEFAULT_TOOL_MENU_ALIAS) {
        let mut results = quick_entry_results(&quick_entry_route, &context);
        icons::attach_cached_icons(&mut results);
        return results;
    }

    let execution = default_search_core().search_with_diagnostics(
        &route.query,
        &context,
        SEARCH_RESULT_LIMIT,
        false,
    );
    log_search_diagnostics(&execution.diagnostics);
    let mut results = execution.results;
    icons::attach_cached_icons(&mut results);
    results
}

#[tauri::command]
async fn search_with_recents(
    query: String,
    request_id: Option<u64>,
    app: AppHandle,
    storage: tauri::State<'_, StorageState>,
    search_requests: tauri::State<'_, SearchRequestTracker>,
    search_cache: tauri::State<'_, SearchResultCacheStore>,
) -> Result<Vec<SearchResult>, String> {
    let storage = storage.inner().clone();
    let search_requests = search_requests.inner().clone();
    let search_cache = search_cache.inner().clone();

    tauri::async_runtime::spawn_blocking(move || {
        search_with_recents_blocking(
            query,
            request_id,
            app,
            storage,
            search_requests,
            search_cache,
        )
    })
    .await
    .map_err(|error| format!("搜索任务失败：{error}"))?
}

fn search_with_recents_blocking(
    query: String,
    request_id: Option<u64>,
    app: AppHandle,
    storage: StorageState,
    search_requests: SearchRequestTracker,
    search_cache: SearchResultCacheStore,
) -> Result<Vec<SearchResult>, String> {
    let request_id = register_search_request(&search_requests, request_id);
    if !is_current_search_request(&search_requests, request_id) {
        return Ok(Vec::new());
    }
    if query.trim().is_empty() {
        return Ok(Vec::new());
    }

    let route = parse_action_keyword_query(&query);
    let mut routed_query = route.query.clone();
    let (
        recent_scores,
        query_selection_scores,
        pinned_scores,
        result_aliases,
        search_source_settings,
        search_weight_settings,
        everything_options,
        password_options,
        tool_menu_alias,
        custom_commands,
        phrases,
        selection_marks,
        todos,
        web_search_templates,
        recent_items,
        exclusion_rules,
        quick_entry_route,
    ) = {
        let storage = storage.lock().map_err(|_| "无法读取搜索数据".to_string())?;

        let smart_ranking_enabled = bool_setting(&storage, "search.smart_ranking.enabled", true)?;
        let recent_scores = if smart_ranking_enabled {
            storage.recent_scores().map_err(|error| error.to_string())?
        } else {
            HashMap::new()
        };
        let normalized_selection_query = normalize_selection_query(&routed_query);
        let query_selection_scores = if smart_ranking_enabled {
            storage
                .query_selection_scores(&normalized_selection_query)
                .map_err(|error| error.to_string())?
        } else {
            HashMap::new()
        };
        let pinned_scores = storage
            .pinned_result_scores()
            .map_err(|error| error.to_string())?;
        let result_aliases = storage
            .list_result_aliases()
            .map_err(|error| error.to_string())?;
        let search_source_settings = read_search_source_settings(&storage)?;
        let search_weight_settings = read_search_weight_settings(&storage)?;
        let everything_options = read_everything_search_options(&storage)?;
        let password_options = read_password_options(&storage)?;
        let tool_menu_alias = read_tool_menu_alias(&storage)?;
        let quick_entry_route = parse_quick_entry_query(&query, &tool_menu_alias);
        let custom_commands = if search_source_settings.system {
            storage
                .list_custom_commands()
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let phrases = if search_source_settings.phrase {
            storage.list_phrases().map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let selection_marks = if matches!(
            quick_entry_route.as_ref(),
            Some(QuickEntryRoute::Category {
                category: QuickEntryCategory::Mark,
                ..
            })
        ) {
            storage
                .list_selection_marks()
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let todos = if matches!(
            quick_entry_route.as_ref(),
            Some(QuickEntryRoute::Category {
                category: QuickEntryCategory::Todo,
                ..
            })
        ) {
            storage
                .list_todos(Some("all"), None)
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let web_search_templates = if search_source_settings.web_search {
            storage
                .list_web_search_templates()
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let recent_items = storage
            .list_recent_items(QUICK_ENTRY_RECENT_STORAGE_LIMIT)
            .map_err(|error| error.to_string())?;
        let exclusion_rules = storage
            .list_exclusion_rules()
            .map_err(|error| error.to_string())?;

        (
            recent_scores,
            query_selection_scores,
            pinned_scores,
            result_aliases,
            search_source_settings,
            search_weight_settings,
            everything_options,
            password_options,
            tool_menu_alias,
            custom_commands,
            phrases,
            selection_marks,
            todos,
            web_search_templates,
            recent_items,
            exclusion_rules,
            quick_entry_route,
        )
    };

    if !is_current_search_request(&search_requests, request_id) {
        return Ok(Vec::new());
    }

    let enabled_sources = apply_action_keyword_route(
        &enabled_sources_from_settings(&search_source_settings),
        &route,
    );
    let source_weights = source_weights_from_settings(&search_weight_settings);
    if let Some(quick_entry_route) = quick_entry_route.as_ref() {
        let results = quick_entry_results_with_recents(
            quick_entry_route,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: Some(&selection_marks),
                todos: Some(&todos),
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            &recent_items,
        )
        .into_iter()
        .take(SEARCH_RESULT_LIMIT)
        .collect::<Vec<_>>();
        let diagnostics = cached_search_diagnostics(&query, results.len(), "quick-entry");
        log_search_diagnostics(&diagnostics);
        let results =
            finalize_search_results(results, Some(app), request_id, Some(search_requests));
        return Ok(results);
    }

    routed_query = normalize_tool_menu_query(&routed_query, &tool_menu_alias);
    let bypass_cache = is_tool_query(&routed_query);
    let cache_key = search_cache_key(
        &routed_query,
        &enabled_sources,
        &search_weight_settings,
        &everything_options,
        &recent_scores,
        &query_selection_scores,
        &pinned_scores,
        &result_aliases,
        &custom_commands,
        &phrases,
        &web_search_templates,
        &exclusion_rules,
    );

    if request_id == 0 {
        let execution = default_search_core().search_with_cancellation(
            &routed_query,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: None,
                todos: None,
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            SEARCH_RESULT_LIMIT,
            false,
            || false,
        );
        log_search_diagnostics(&execution.diagnostics);

        let results = finalize_search_results(execution.results, None, request_id, None);
        return Ok(results);
    }

    if bypass_cache {
        let execution = default_search_core().search_with_cancellation(
            &routed_query,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: None,
                todos: None,
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            SEARCH_RESULT_LIMIT,
            false,
            || !is_current_search_request(&search_requests, request_id),
        );
        log_search_diagnostics(&execution.diagnostics);
        let results = finalize_search_results(
            execution.results,
            Some(app),
            request_id,
            Some(search_requests),
        );
        return Ok(results);
    }

    let prioritize_files = should_prioritize_file_search(&routed_query, &route, &enabled_sources);

    if let Some(cached) = read_cached_search_results(&search_cache, &cache_key) {
        if prioritize_files && !cached.complete {
            return run_complete_search_with_cache(
                &routed_query,
                app,
                request_id,
                &search_requests,
                &search_cache,
                cache_key,
                recent_scores,
                query_selection_scores,
                pinned_scores,
                result_aliases,
                custom_commands,
                phrases,
                web_search_templates,
                password_options,
                exclusion_rules,
                everything_options,
                source_weights,
                enabled_sources,
            );
        }

        let tier = if cached.complete {
            "cache-complete"
        } else {
            "cache-fast"
        };
        let diagnostics = cached_search_diagnostics(&routed_query, cached.results.len(), tier);
        log_search_diagnostics(&diagnostics);

        let results = finalize_search_results(
            cached.results,
            Some(app.clone()),
            request_id,
            Some(search_requests.clone()),
        );
        if !cached.complete && is_current_search_request(&search_requests, request_id) {
            spawn_slow_search_progress(
                app,
                routed_query,
                request_id,
                search_requests,
                search_cache,
                cache_key,
                recent_scores,
                query_selection_scores,
                pinned_scores,
                result_aliases,
                custom_commands,
                phrases,
                web_search_templates,
                password_options,
                exclusion_rules,
                everything_options,
                source_weights,
                enabled_sources,
                results.clone(),
            );
        }

        return Ok(results);
    }

    if prioritize_files {
        return run_complete_search_with_cache(
            &routed_query,
            app,
            request_id,
            &search_requests,
            &search_cache,
            cache_key,
            recent_scores,
            query_selection_scores,
            pinned_scores,
            result_aliases,
            custom_commands,
            phrases,
            web_search_templates,
            password_options,
            exclusion_rules,
            everything_options,
            source_weights,
            enabled_sources,
        );
    }

    let execution = default_search_core().search_tier_with_cancellation(
        ProviderTier::Fast,
        &routed_query,
        &SearchContext {
            recent_scores: Some(&recent_scores),
            query_selection_scores: Some(&query_selection_scores),
            pinned_scores: Some(&pinned_scores),
            result_aliases: Some(&result_aliases),
            custom_commands: Some(&custom_commands),
            phrases: Some(&phrases),
            selection_marks: None,
            todos: None,
            web_search_templates: Some(&web_search_templates),
            password_options: Some(&password_options),
            exclusion_rules: Some(&exclusion_rules),
            source_weights: Some(&source_weights),
            enabled_sources: &enabled_sources,
            everything_options: Some(&everything_options),
        },
        SEARCH_RESULT_LIMIT,
        false,
        || !is_current_search_request(&search_requests, request_id),
    );
    log_search_diagnostics(&execution.diagnostics);
    let fast_results = finalize_search_results(
        execution.results.clone(),
        Some(app.clone()),
        request_id,
        Some(search_requests.clone()),
    );
    if !execution.diagnostics.cancelled && is_current_search_request(&search_requests, request_id) {
        write_cached_search_results(
            &search_cache,
            cache_key.clone(),
            fast_results.clone(),
            false,
        );
        spawn_slow_search_progress(
            app,
            routed_query,
            request_id,
            search_requests,
            search_cache,
            cache_key,
            recent_scores,
            query_selection_scores,
            pinned_scores,
            result_aliases,
            custom_commands,
            phrases,
            web_search_templates,
            password_options,
            exclusion_rules,
            everything_options,
            source_weights,
            enabled_sources,
            fast_results.clone(),
        );
    }

    Ok(fast_results)
}

fn run_complete_search_with_cache(
    query: &str,
    app: AppHandle,
    request_id: u64,
    search_requests: &SearchRequestTracker,
    search_cache: &SearchResultCacheStore,
    cache_key: String,
    recent_scores: HashMap<String, f32>,
    query_selection_scores: HashMap<String, f32>,
    pinned_scores: HashMap<String, f32>,
    result_aliases: Vec<ResultAlias>,
    custom_commands: Vec<CustomCommand>,
    phrases: Vec<Phrase>,
    web_search_templates: Vec<WebSearchTemplate>,
    password_options: PasswordOptions,
    exclusion_rules: Vec<ExclusionRule>,
    everything_options: EverythingSearchOptions,
    source_weights: HashMap<SearchSource, f32>,
    enabled_sources: std::collections::HashSet<SearchSource>,
) -> Result<Vec<SearchResult>, String> {
    let execution = default_search_core().search_with_cancellation(
        query,
        &SearchContext {
            recent_scores: Some(&recent_scores),
            query_selection_scores: Some(&query_selection_scores),
            pinned_scores: Some(&pinned_scores),
            result_aliases: Some(&result_aliases),
            custom_commands: Some(&custom_commands),
            phrases: Some(&phrases),
            selection_marks: None,
            todos: None,
            web_search_templates: Some(&web_search_templates),
            password_options: Some(&password_options),
            exclusion_rules: Some(&exclusion_rules),
            source_weights: Some(&source_weights),
            enabled_sources: &enabled_sources,
            everything_options: Some(&everything_options),
        },
        SEARCH_RESULT_LIMIT,
        false,
        || !is_current_search_request(search_requests, request_id),
    );
    log_search_diagnostics(&execution.diagnostics);
    let results = finalize_search_results(
        execution.results,
        Some(app),
        request_id,
        Some(search_requests.clone()),
    );
    if !execution.diagnostics.cancelled && is_current_search_request(search_requests, request_id) {
        write_cached_search_results(search_cache, cache_key, results.clone(), true);
    }

    Ok(results)
}

fn spawn_slow_search_progress(
    app: AppHandle,
    query: String,
    request_id: u64,
    search_requests: SearchRequestTracker,
    search_cache: SearchResultCacheStore,
    cache_key: String,
    recent_scores: HashMap<String, f32>,
    query_selection_scores: HashMap<String, f32>,
    pinned_scores: HashMap<String, f32>,
    result_aliases: Vec<ResultAlias>,
    custom_commands: Vec<CustomCommand>,
    phrases: Vec<Phrase>,
    web_search_templates: Vec<WebSearchTemplate>,
    password_options: PasswordOptions,
    exclusion_rules: Vec<ExclusionRule>,
    everything_options: EverythingSearchOptions,
    source_weights: HashMap<SearchSource, f32>,
    enabled_sources: std::collections::HashSet<SearchSource>,
    fast_results: Vec<SearchResult>,
) {
    tauri::async_runtime::spawn_blocking(move || {
        if !is_current_search_request(&search_requests, request_id) {
            return;
        }

        let execution = default_search_core().search_tier_with_cancellation(
            ProviderTier::Slow,
            &query,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: None,
                todos: None,
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            SEARCH_RESULT_LIMIT,
            false,
            || !is_current_search_request(&search_requests, request_id),
        );
        log_search_diagnostics(&execution.diagnostics);

        if execution.diagnostics.cancelled
            || execution.results.is_empty()
            || !is_current_search_request(&search_requests, request_id)
        {
            return;
        }

        let mut results = fast_results;
        results.extend(execution.results.clone());
        let mut results = merge_ranked_results(results, SEARCH_RESULT_LIMIT);
        icons::attach_cached_icons(&mut results);
        write_cached_search_results(&search_cache, cache_key, results.clone(), true);

        let _ = app.emit(
            SEARCH_PROGRESS_EVENT,
            SearchProgressEvent {
                request_id,
                results: results.clone(),
                diagnostics: execution.diagnostics,
            },
        );
        spawn_search_icon_resolution(app, request_id, search_requests, results);
    });
}

fn read_cached_search_results(
    cache: &SearchResultCacheStore,
    key: &str,
) -> Option<CachedSearchResults> {
    cache.lock().ok()?.get(key)
}

fn write_cached_search_results(
    cache: &SearchResultCacheStore,
    key: String,
    results: Vec<SearchResult>,
    complete: bool,
) {
    if let Ok(mut cache) = cache.lock() {
        cache.insert(key, CachedSearchResults { results, complete });
    }
}

fn finalize_search_results(
    mut results: Vec<SearchResult>,
    app: Option<AppHandle>,
    request_id: u64,
    search_requests: Option<SearchRequestTracker>,
) -> Vec<SearchResult> {
    icons::attach_cached_icons(&mut results);
    if let (Some(app), Some(search_requests)) = (app, search_requests) {
        if request_id != 0 {
            spawn_search_icon_resolution(app, request_id, search_requests, results.clone());
        }
    }
    results
}

fn spawn_search_icon_resolution(
    app: AppHandle,
    request_id: u64,
    search_requests: SearchRequestTracker,
    results: Vec<SearchResult>,
) {
    let requests = icons::pending_icon_requests(&results, 30);
    if requests.is_empty() {
        return;
    }

    tauri::async_runtime::spawn_blocking(move || {
        let mut updates = Vec::new();
        for request in requests {
            if !is_current_search_request(&search_requests, request_id) {
                return;
            }

            if let Some(icon_path) = icons::resolve_icon_request(&request) {
                updates.push(SearchIconUpdate {
                    result_id: request.result_id,
                    icon_path,
                });
            }
        }

        if updates.is_empty() || !is_current_search_request(&search_requests, request_id) {
            return;
        }

        let _ = app.emit(
            SEARCH_ICONS_UPDATED_EVENT,
            SearchIconsUpdatedEvent {
                request_id,
                icons: updates,
            },
        );
    });
}

fn search_cache_key(
    query: &str,
    sources: &std::collections::HashSet<SearchSource>,
    weights: &SearchWeightSettings,
    everything_options: &EverythingSearchOptions,
    recent_scores: &HashMap<String, f32>,
    query_selection_scores: &HashMap<String, f32>,
    pinned_scores: &HashMap<String, f32>,
    result_aliases: &[ResultAlias],
    custom_commands: &[CustomCommand],
    phrases: &[Phrase],
    web_search_templates: &[WebSearchTemplate],
    exclusion_rules: &[ExclusionRule],
) -> String {
    // 直接写入单个复用缓冲区，避免每个字段先 collect 成 Vec<String> 再 join、
    // 以及外层 format! 收集 12 个 String 实参的多次中间分配。输出与旧实现逐字节一致，
    // 由 search_cache_key_* / everything_options_change_search_cache_key 等测试锁定。
    use std::fmt::Write as _;

    let mut key = String::with_capacity(256);
    let _ = write!(key, "q={}", query.trim().to_lowercase());
    key.push_str("|src=");
    append_search_source_signature(&mut key, sources);
    key.push_str("|w=");
    append_search_weight_signature(&mut key, weights);
    key.push_str("|everything=");
    append_everything_options_signature(&mut key, everything_options);
    key.push_str("|recent=");
    append_scores_signature(&mut key, recent_scores);
    key.push_str("|learned=");
    append_scores_signature(&mut key, query_selection_scores);
    key.push_str("|pinned=");
    append_scores_signature(&mut key, pinned_scores);
    key.push_str("|alias=");
    append_result_aliases_signature(&mut key, result_aliases);
    key.push_str("|cmd=");
    append_custom_commands_signature(&mut key, custom_commands);
    key.push_str("|phrase=");
    append_phrases_signature(&mut key, phrases);
    key.push_str("|web=");
    append_web_search_templates_signature(&mut key, web_search_templates);
    key.push_str("|exclude=");
    append_exclusion_rules_signature(&mut key, exclusion_rules);
    key
}

// 以下 append_* 直接写入 search_cache_key 的缓冲区，输出与旧 *_signature 实现
// （collect::<Vec<_>>() + join("|")）逐字节一致：用 `|` 作元素分隔符，即在除首个
// 之外的每个元素前写入一个分隔符。

fn append_search_source_signature(
    key: &mut String,
    sources: &std::collections::HashSet<SearchSource>,
) {
    use std::fmt::Write as _;
    let _ = write!(
        key,
        "{}{}{}{}{}{}{}{}",
        bool_digit(sources.contains(&SearchSource::Apps)),
        bool_digit(sources.contains(&SearchSource::Files)),
        bool_digit(sources.contains(&SearchSource::Calculator)),
        bool_digit(sources.contains(&SearchSource::System)),
        bool_digit(sources.contains(&SearchSource::Ai)),
        bool_digit(sources.contains(&SearchSource::Phrase)),
        bool_digit(sources.contains(&SearchSource::WebSearch)),
        bool_digit(sources.contains(&SearchSource::Tools))
    );
}

fn append_search_weight_signature(key: &mut String, settings: &SearchWeightSettings) {
    use std::fmt::Write as _;
    let _ = write!(
        key,
        "{:.2},{:.2},{:.2},{:.2},{:.2},{:.2},{:.2},{:.2}",
        settings.apps,
        settings.files,
        settings.calculator,
        settings.system,
        settings.ai,
        settings.phrase,
        settings.web_search,
        settings.tools
    );
}

fn append_everything_options_signature(key: &mut String, options: &EverythingSearchOptions) {
    use std::fmt::Write as _;
    let _ = write!(
        key,
        "path={},content={}",
        bool_digit(options.full_path),
        bool_digit(options.search_content)
    );
}

fn append_scores_signature(key: &mut String, scores: &HashMap<String, f32>) {
    use std::fmt::Write as _;
    let mut entries = scores
        .iter()
        .map(|(id, score)| format!("{id}:{score:.3}"))
        .collect::<Vec<_>>();
    entries.sort();
    for (index, entry) in entries.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(key, "{entry}");
    }
}

fn append_result_aliases_signature(key: &mut String, aliases: &[ResultAlias]) {
    use std::fmt::Write as _;
    for (index, alias) in aliases.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(
            key,
            "{}:{}:{}:{}",
            alias.normalized_alias, alias.result_id, alias.kind, alias.updated_at
        );
    }
}

fn append_custom_commands_signature(key: &mut String, commands: &[CustomCommand]) {
    use std::fmt::Write as _;
    for (index, command) in commands.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(key, "{}:{}", command.id, command.updated_at);
    }
}

fn append_phrases_signature(key: &mut String, phrases: &[Phrase]) {
    use std::fmt::Write as _;
    for (index, phrase) in phrases.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(
            key,
            "{}:{}:{}",
            phrase.id, phrase.updated_at, phrase.use_count
        );
    }
}

fn append_web_search_templates_signature(key: &mut String, templates: &[WebSearchTemplate]) {
    use std::fmt::Write as _;
    for (index, template) in templates.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(
            key,
            "{}:{}:{}:{}",
            template.id, template.keyword, template.updated_at, template.url_template
        );
    }
}

fn append_exclusion_rules_signature(key: &mut String, rules: &[ExclusionRule]) {
    use std::fmt::Write as _;
    for (index, rule) in rules.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(key, "{}:{}:{}", rule.id, rule.match_type, rule.updated_at);
    }
}

fn bool_digit(value: bool) -> &'static str {
    if value {
        "1"
    } else {
        "0"
    }
}

fn normalize_selection_query(query: &str) -> String {
    query
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn register_search_request(search_requests: &SearchRequestTracker, request_id: Option<u64>) -> u64 {
    let request_id = request_id.unwrap_or_default();
    if request_id > 0 {
        search_requests.fetch_max(request_id, Ordering::Relaxed);
    }

    request_id
}

fn is_current_search_request(search_requests: &SearchRequestTracker, request_id: u64) -> bool {
    request_id == 0 || search_requests.load(Ordering::Relaxed) == request_id
}

fn normalize_tool_menu_query(query: &str, _menu_alias: &str) -> String {
    query.to_string()
}

fn is_tool_query(query: &str) -> bool {
    matches!(
        query
            .split_whitespace()
            .next()
            .map(str::to_ascii_lowercase)
            .as_deref(),
        Some("enc" | "dec" | "pwd" | "time")
    )
}

fn should_prioritize_file_search(
    query: &str,
    route: &search::ActionKeywordRoute,
    enabled_sources: &std::collections::HashSet<SearchSource>,
) -> bool {
    if !enabled_sources.contains(&SearchSource::Files) {
        return false;
    }

    if route
        .sources
        .as_ref()
        .is_some_and(|sources| sources.len() == 1 && sources.contains(&SearchSource::Files))
    {
        return true;
    }

    if enabled_sources.len() == 1 {
        return true;
    }

    looks_like_file_query(query)
}

fn looks_like_file_query(query: &str) -> bool {
    let trimmed = query.trim();
    if trimmed.chars().count() < 2 {
        return false;
    }

    let path_like = trimmed.contains('\\')
        || trimmed.contains('/')
        || trimmed.starts_with('.')
        || trimmed.starts_with('~')
        || Path::new(trimmed).is_absolute();
    if path_like {
        return true;
    }

    let Some(last_token) = trimmed.split_whitespace().last() else {
        return false;
    };

    let Some((stem, extension)) = last_token.rsplit_once('.') else {
        return false;
    };

    !stem.is_empty()
        && extension.len() >= 2
        && extension.len() <= 8
        && extension
            .chars()
            .all(|character| character.is_ascii_alphanumeric())
}

fn run_system_command(command: &str) -> Result<(), String> {
    match command {
        "ms-settings:" => launch_app(command),
        "terminal" => Command::new("wt")
            .spawn()
            .or_else(|_| Command::new("cmd").spawn())
            .map(|_| ())
            .map_err(|error| format!("打开终端失败：{error}")),
        "explorer" => Command::new("explorer")
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("打开文件管理器失败：{error}")),
        "task-manager" => Command::new("taskmgr")
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("打开任务管理器失败：{error}")),
        "control-panel" => Command::new("control")
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("打开控制面板失败：{error}")),
        "index-options" => Command::new("control")
            .arg("srchadmin.dll")
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("打开索引选项失败：{error}")),
        "recycle-bin" => Command::new("explorer")
            .arg("shell:RecycleBinFolder")
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("打开回收站失败：{error}")),
        "lock" => Command::new("rundll32.exe")
            .args(["user32.dll,LockWorkStation"])
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("锁屏失败：{error}")),
        "logoff" => Command::new("shutdown")
            .arg("/l")
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("注销失败：{error}")),
        "sleep" => Command::new("rundll32.exe")
            .args(["powrprof.dll,SetSuspendState", "0,1,0"])
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("睡眠失败：{error}")),
        "hibernate" => Command::new("shutdown")
            .arg("/h")
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("休眠失败：{error}")),
        "shutdown" => Command::new("shutdown")
            .args(["/s", "/t", "0"])
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("关机失败：{error}")),
        "restart" => Command::new("shutdown")
            .args(["/r", "/t", "0"])
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("重启失败：{error}")),
        "restart-advanced" => Command::new("shutdown")
            .args(["/r", "/o", "/t", "0"])
            .spawn()
            .map(|_| ())
            .map_err(|error| format!("高级重启失败：{error}")),
        _ => Err("未知系统命令".into()),
    }
}

fn run_custom_command(command: &CustomCommand) -> Result<(), String> {
    // 旧类型仍按参数化原生方式启动，不经 cmd，避免 shell 二次解释。script 是用户
    // 明确保存的 shell 片段，单独写临时脚本文件后交给指定 shell 执行。
    match command.command_type.as_str() {
        "script" => run_script_custom_command(command),
        "program" => launch::open_program(&command.target),
        _ => launch::open_path_or_url(&command.target),
    }
}

fn run_script_custom_command(command: &CustomCommand) -> Result<(), String> {
    let script = command.target.trim();
    if script.is_empty() {
        return Err("脚本内容不能为空".into());
    }

    let shell = command.shell.as_deref().unwrap_or("cmd");
    let extension = match shell {
        "cmd" => "bat",
        "powershell" | "pwsh" => "ps1",
        _ => return Err("脚本 shell 只能是 cmd、powershell 或 pwsh".into()),
    };
    let temp_dir = std::env::temp_dir().join("EasyLauncher").join("scripts");
    fs::create_dir_all(&temp_dir).map_err(|error| format!("创建临时脚本目录失败：{error}"))?;
    let path = temp_dir.join(format!("script-{}.{}", random_script_id(), extension));
    fs::write(&path, script).map_err(|error| format!("写入临时脚本失败：{error}"))?;

    let (program, args) = script_shell_command(
        &path,
        command.shell.as_deref(),
        command.keep_window,
        command.execution_policy.as_deref(),
    )?;
    new_console_command(&program)
        .args(args)
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("启动脚本失败：{error}"))
}

fn random_script_id() -> String {
    let millis = SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default();
    format!("{millis:x}-{:x}", rand::random::<u64>())
}

fn script_shell_command(
    path: &Path,
    shell: Option<&str>,
    keep_window: Option<bool>,
    execution_policy: Option<&str>,
) -> Result<(String, Vec<String>), String> {
    let shell = shell.unwrap_or("cmd");
    let keep_window = keep_window.unwrap_or(true);
    let path_text = path.display().to_string();

    match shell {
        "cmd" => Ok((
            "cmd.exe".into(),
            vec![if keep_window { "/K" } else { "/C" }.into(), path_text],
        )),
        "powershell" | "pwsh" => {
            let mut args = Vec::new();
            if keep_window {
                args.push("-NoExit".into());
            }
            match execution_policy.unwrap_or("remoteSigned") {
                "default" => {}
                "remoteSigned" => {
                    args.push("-ExecutionPolicy".into());
                    args.push("RemoteSigned".into());
                }
                "bypass" => {
                    args.push("-ExecutionPolicy".into());
                    args.push("Bypass".into());
                }
                _ => return Err("PowerShell 执行策略只能是 default、remoteSigned 或 bypass".into()),
            }
            args.push("-File".into());
            args.push(path_text);
            Ok((
                if shell == "powershell" {
                    "powershell.exe".into()
                } else {
                    "pwsh.exe".into()
                },
                args,
            ))
        }
        _ => Err("脚本 shell 只能是 cmd、powershell 或 pwsh".into()),
    }
}

fn open_url(url: &str) -> Result<(), String> {
    launch::open_path_or_url(url)
}

fn validate_path_input_inner(path: &str, accepts: &[String]) -> PathValidationStatus {
    let trimmed = path.trim();
    if trimmed.is_empty() || is_url_like(trimmed) {
        return path_validation_ok();
    }

    let lower_accepts = accepts
        .iter()
        .map(|accept| accept.to_ascii_lowercase())
        .collect::<HashSet<_>>();
    let target = Path::new(trimmed);

    match fs::metadata(target) {
        Ok(metadata) => {
            if lower_accepts.contains("program") && !lower_accepts.contains("path") {
                if !metadata.is_file() {
                    return path_validation_warning("需要选择可执行文件");
                }
                if !trimmed.to_ascii_lowercase().ends_with(".exe") {
                    return path_validation_warning("程序路径通常应为 .exe 文件");
                }
            }

            if lower_accepts.contains("json") {
                if !metadata.is_file() {
                    return path_validation_warning("需要选择 JSON 文件");
                }
                if !trimmed.to_ascii_lowercase().ends_with(".json") {
                    return path_validation_warning("文件扩展名应为 .json");
                }
            }

            path_validation_ok()
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            path_validation_warning("路径不存在")
        }
        Err(error) if error.kind() == std::io::ErrorKind::PermissionDenied => {
            path_validation_warning("无权限访问该路径")
        }
        Err(error) => path_validation_warning(&format!("无法读取路径：{error}")),
    }
}

fn path_validation_ok() -> PathValidationStatus {
    PathValidationStatus {
        ok: true,
        message: String::new(),
    }
}

fn path_validation_warning(message: &str) -> PathValidationStatus {
    PathValidationStatus {
        ok: false,
        message: message.into(),
    }
}

fn is_url_like(value: &str) -> bool {
    value
        .split_once("://")
        .map(|(scheme, _)| {
            scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https")
        })
        .unwrap_or(false)
}

/// 拒绝删除高风险路径：盘符根（`C:\`）与系统关键目录（Windows、Program Files 等）
/// 及其本身。纯函数，便于单测；按规范化的小写形式比较，兼容正反斜杠与尾随分隔符。
fn reject_dangerous_deletion(path: &str) -> Result<(), String> {
    let normalized = path.trim().replace('/', "\\");
    let trimmed = normalized.trim_end_matches('\\');

    // 盘符根：空、`C:`、`C:\`(trim 后变 `C:`) 这类只剩盘符的路径。
    let is_drive_root =
        trimmed.is_empty() || (trimmed.len() == 2 && trimmed.ends_with(':')) || trimmed == "\\";

    if is_drive_root {
        return Err("出于安全考虑，不允许删除盘符根目录".into());
    }

    // UNC：只拒绝服务器根（`\\server`）与共享根（`\\server\share`），更深层的具体
    // 文件/目录（`\\server\share\folder\file`）允许删除——否则网络共享上的搜索结果
    // 无法删除。剥掉前导 `\\` 后按 `\` 切分计数：≤2 段即落在根/共享根层级。
    if let Some(rest) = trimmed.strip_prefix("\\\\") {
        let depth = rest.split('\\').filter(|part| !part.is_empty()).count();
        if depth <= 2 {
            return Err("出于安全考虑，不允许删除网络共享根目录".into());
        }
    }

    let lower = trimmed.to_lowercase();
    // 去掉盘符前缀后比较关键目录，兼容任意盘符。
    let without_drive = lower
        .split_once(':')
        .map(|(_, rest)| rest)
        .unwrap_or(lower.as_str())
        .trim_start_matches('\\');

    const PROTECTED_DIRS: [&str; 6] = [
        "windows",
        "program files",
        "program files (x86)",
        "programdata",
        "users",
        "system volume information",
    ];

    if PROTECTED_DIRS.contains(&without_drive) {
        return Err("出于安全考虑，不允许删除系统关键目录".into());
    }

    Ok(())
}

#[tauri::command]
fn show_native_context_menu(path: String, window: tauri::Window) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在，无法显示 Windows 原生菜单".into());
    }

    show_native_context_menu_inner(target, &window)
}

#[cfg(windows)]
fn show_native_context_menu_inner(target: &Path, window: &tauri::Window) -> Result<(), String> {
    use std::ptr;
    use windows::core::{PCSTR, PCWSTR};
    use windows::Win32::Foundation::{HWND, POINT, RPC_E_CHANGED_MODE, S_FALSE, S_OK};
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::Common::ITEMIDLIST;
    use windows::Win32::UI::Shell::{
        IContextMenu, ILFree, IShellFolder, SHBindToParent, SHParseDisplayName, CMF_EXTENDEDVERBS,
        CMF_NORMAL, CMINVOKECOMMANDINFO,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreatePopupMenu, DestroyMenu, GetCursorPos, TrackPopupMenu, HMENU, SW_SHOWNORMAL,
        TPM_LEFTALIGN, TPM_RETURNCMD, TPM_RIGHTBUTTON, TPM_TOPALIGN,
    };

    struct ComApartment {
        should_uninitialize: bool,
    }

    impl ComApartment {
        fn initialize() -> Result<Self, String> {
            let result = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
            if result == S_OK || result == S_FALSE {
                return Ok(Self {
                    should_uninitialize: true,
                });
            }
            if result == RPC_E_CHANGED_MODE {
                return Ok(Self {
                    should_uninitialize: false,
                });
            }
            Err(format!("初始化 Shell COM 失败：{result:?}"))
        }
    }

    impl Drop for ComApartment {
        fn drop(&mut self) {
            if self.should_uninitialize {
                unsafe {
                    CoUninitialize();
                }
            }
        }
    }

    struct Pidl(*mut ITEMIDLIST);

    impl Drop for Pidl {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    ILFree(Some(self.0));
                }
            }
        }
    }

    struct PopupMenu(HMENU);

    impl Drop for PopupMenu {
        fn drop(&mut self) {
            if !self.0.is_invalid() {
                unsafe {
                    let _ = DestroyMenu(self.0);
                }
            }
        }
    }

    let _com = ComApartment::initialize()?;
    let hwnd = window
        .hwnd()
        .map_err(|error| format!("获取窗口句柄失败：{error}"))?;
    let hwnd = HWND(hwnd.0 as _);
    let target_wide = path_to_wide(target);

    let mut full_pidl = ptr::null_mut();
    unsafe {
        SHParseDisplayName(PCWSTR(target_wide.as_ptr()), None, &mut full_pidl, 0, None)
            .map_err(|error| format!("解析 Shell 路径失败：{error}"))?;
    }
    let full_pidl = Pidl(full_pidl);

    let mut item_pidl = ptr::null_mut();
    let parent_folder: IShellFolder = unsafe {
        SHBindToParent(full_pidl.0, Some(&mut item_pidl))
            .map_err(|error| format!("绑定 Shell 父目录失败：{error}"))?
    };
    if item_pidl.is_null() {
        return Err("无法取得 Shell 菜单目标".into());
    }

    let context_menu: IContextMenu = unsafe {
        parent_folder
            .GetUIObjectOf(hwnd, &[item_pidl], None)
            .map_err(|error| format!("读取 Windows 原生菜单失败：{error}"))?
    };
    let menu =
        PopupMenu(unsafe { CreatePopupMenu() }.map_err(|error| format!("创建菜单失败：{error}"))?);
    const FIRST_COMMAND_ID: u32 = 1;
    const LAST_COMMAND_ID: u32 = 0x7fff;
    let query_result = unsafe {
        context_menu.QueryContextMenu(
            menu.0,
            0,
            FIRST_COMMAND_ID,
            LAST_COMMAND_ID,
            CMF_NORMAL | CMF_EXTENDEDVERBS,
        )
    };
    if query_result.is_err() {
        return Err(format!("查询 Windows 原生菜单失败：{query_result:?}"));
    }

    let mut cursor = POINT::default();
    unsafe {
        GetCursorPos(&mut cursor).map_err(|error| format!("获取鼠标位置失败：{error}"))?;
    }
    let selected_command = unsafe {
        TrackPopupMenu(
            menu.0,
            TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_LEFTALIGN | TPM_TOPALIGN,
            cursor.x,
            cursor.y,
            None,
            hwnd,
            None,
        )
    };
    if selected_command.0 == 0 {
        return Ok(());
    }
    if selected_command.0 < FIRST_COMMAND_ID as i32 {
        return Err("Windows 原生菜单返回了无效命令".into());
    }

    let command_offset = (selected_command.0 as u32 - FIRST_COMMAND_ID) as usize;
    let command_verb = PCSTR(command_offset as *const u8);
    let invoke_info = CMINVOKECOMMANDINFO {
        cbSize: std::mem::size_of::<CMINVOKECOMMANDINFO>() as u32,
        hwnd,
        lpVerb: command_verb,
        nShow: SW_SHOWNORMAL.0,
        ..Default::default()
    };

    unsafe {
        context_menu
            .InvokeCommand(&invoke_info)
            .map_err(|error| format!("执行 Windows 原生命令失败：{error}"))?;
    }

    Ok(())
}

#[cfg(not(windows))]
fn show_native_context_menu_inner(_target: &Path, _window: &tauri::Window) -> Result<(), String> {
    Err("Windows 原生菜单仅支持 Windows".into())
}

fn write_text_clipboard(text: &str, error_context: &str) -> Result<(), String> {
    set_clipboard_string(text).map_err(|error| format!("{error_context}：{error}"))
}

fn parent_dir_target(target: &Path) -> Result<PathBuf, String> {
    if target.is_dir() {
        return Ok(target.to_path_buf());
    }

    target
        .parent()
        .map(Path::to_path_buf)
        .ok_or_else(|| "无法找到所在目录".to_string())
}

#[cfg(windows)]
fn open_shortcut_target_parent_inner(path: &str) -> Result<(), String> {
    hidden_command("powershell")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            "$shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($args[0]); if (-not $shortcut.TargetPath) { exit 1 }; explorer.exe /select, $shortcut.TargetPath",
            path,
        ])
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("打开快捷方式目标所在目录失败：{error}"))
}

#[cfg(not(windows))]
fn open_shortcut_target_parent_inner(_path: &str) -> Result<(), String> {
    Err("打开快捷方式目标所在目录仅支持 Windows".into())
}

#[cfg(windows)]
fn run_path_as_admin(path: &str) -> Result<(), String> {
    use std::ptr;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;

    let operation = wide_null("runas");
    let file = wide_null(path);
    let result = unsafe {
        ShellExecuteW(
            ptr::null_mut(),
            operation.as_ptr(),
            file.as_ptr(),
            ptr::null(),
            ptr::null(),
            1,
        )
    };

    if result as isize <= 32 {
        return Err(format!("以管理员运行失败，ShellExecute 返回 {result:?}"));
    }

    Ok(())
}

#[cfg(not(windows))]
fn run_path_as_admin(_path: &str) -> Result<(), String> {
    Err("以管理员运行仅支持 Windows".into())
}

#[cfg(windows)]
fn wide_null(value: &str) -> Vec<u16> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    OsStr::new(value).encode_wide().chain(Some(0)).collect()
}

#[cfg(windows)]
fn path_to_wide(path: &Path) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;

    path.as_os_str().encode_wide().chain(Some(0)).collect()
}

fn apply_launcher_shortcut(
    app: &AppHandle,
    storage: &Storage,
    shortcut_status: &ShortcutStatusStore,
    shortcut: &str,
) -> Result<ShortcutStatus, String> {
    apply_named_shortcut(
        app,
        storage,
        shortcut_status,
        shortcut,
        "launcher.shortcut",
        "呼出/隐藏启动器",
    )
}

fn apply_ai_shortcut(
    app: &AppHandle,
    storage: &Storage,
    shortcut_status: &ShortcutStatusStore,
    shortcut: &str,
) -> Result<ShortcutStatus, String> {
    apply_named_shortcut(
        app,
        storage,
        shortcut_status,
        shortcut,
        "ai.shortcut",
        "打开 AI 面板",
    )
}

fn apply_named_shortcut(
    app: &AppHandle,
    storage: &Storage,
    shortcut_status: &ShortcutStatusStore,
    shortcut: &str,
    setting_key: &str,
    usage: &str,
) -> Result<ShortcutStatus, String> {
    let new_shortcut = parse_shortcut_label(shortcut)?;
    let normalized_label = normalize_shortcut_label(shortcut)?;

    let previous_status = shortcut_status
        .lock()
        .map_err(|_| "无法读取快捷键状态".to_string())?
        .clone();

    if previous_status.registered {
        if let Ok(previous_shortcut) = parse_shortcut_label(&previous_status.shortcut) {
            let _ = app.global_shortcut().unregister(previous_shortcut);
        }
    }

    match app.global_shortcut().register(new_shortcut) {
        Ok(_) => {
            storage
                .set_setting(setting_key, &normalized_label)
                .map_err(|error| error.to_string())?;

            let status = ShortcutStatus {
                shortcut: normalized_label,
                registered: true,
                message: format!("{} 用于{usage}", shortcut_display(shortcut)),
            };
            *shortcut_status
                .lock()
                .map_err(|_| "无法更新快捷键状态".to_string())? = status.clone();
            Ok(status)
        }
        Err(error) => {
            if previous_status.registered {
                if let Ok(previous_shortcut) = parse_shortcut_label(&previous_status.shortcut) {
                    let _ = app.global_shortcut().register(previous_shortcut);
                }
            }

            let status = ShortcutStatus {
                shortcut: previous_status.shortcut,
                registered: previous_status.registered,
                message: format!(
                    "快捷键 {} 注册失败，可能已被占用：{error}",
                    shortcut_display(shortcut)
                ),
            };
            *shortcut_status
                .lock()
                .map_err(|_| "无法更新快捷键状态".to_string())? = status.clone();
            Err(status.message)
        }
    }
}

fn unregister_recording_shortcut(
    app: &AppHandle,
    shortcut_status: &ShortcutStatusStore,
) -> Result<(), String> {
    let status = shortcut_status
        .lock()
        .map_err(|_| "无法读取快捷键状态".to_string())?
        .clone();

    if !status.registered {
        return Ok(());
    }

    let shortcut = parse_shortcut_label(&status.shortcut)?;
    app.global_shortcut()
        .unregister(shortcut)
        .map_err(|error| format!("临时注销快捷键失败：{error}"))
}

fn restore_recording_shortcut(
    app: &AppHandle,
    shortcut_status: &ShortcutStatusStore,
) -> Result<(), String> {
    let status = shortcut_status
        .lock()
        .map_err(|_| "无法读取快捷键状态".to_string())?
        .clone();

    if !status.registered {
        return Ok(());
    }

    let shortcut = parse_shortcut_label(&status.shortcut)?;
    app.global_shortcut()
        .register(shortcut)
        .or_else(|error| {
            let already_registered = error.to_string().to_lowercase().contains("already");
            if already_registered {
                Ok(())
            } else {
                Err(error)
            }
        })
        .map_err(|error| format!("恢复快捷键注册失败：{error}"))
}

fn validate_import_setting(key: &str, value: &str) -> Result<String, String> {
    normalize_setting_value(key, value).map(|value| {
        if key == "slash.board.scopes" {
            value
        } else {
            value.trim().to_string()
        }
    })
}

fn normalize_setting_value(key: &str, value: &str) -> Result<String, String> {
    match key {
        "slash.board.scopes" => Ok(normalize_slash_board_scope_settings(value)),
        _ => {
            validate_setting_value(key, value)?;
            Ok(value.to_string())
        }
    }
}

fn validate_setting_value(key: &str, value: &str) -> Result<(), String> {
    match key {
        "launcher.shortcut" | "ai.shortcut" => {
            parse_shortcut_label(value)?;
            Ok(())
        }
        "selection.trigger.mode" => {
            if matches!(value.trim(), SELECTION_TRIGGER_MODE_CTRL_MOUSE) {
                Ok(())
            } else {
                Err("selection.trigger.mode 只能是 ctrl_mouse".into())
            }
        }
        SELECTION_MARK_LIMIT_SETTING_KEY => {
            let limit = value
                .trim()
                .parse::<usize>()
                .map_err(|_| "selection.mark.limit 必须是整数".to_string())?;
            validate_selection_mark_limit(limit)
        }
        "ui.language" => {
            if matches!(value.trim(), "system" | "zh-CN" | "en-US") {
                Ok(())
            } else {
                Err("ui.language 只能是 system、zh-CN 或 en-US".into())
            }
        }
        "launcher.double_alt.enabled"
        | "selection.enabled"
        | "startup.enabled"
        | "search.source.apps"
        | "search.source.files"
        | "search.source.calculator"
        | "search.source.system"
        | "search.source.ai"
        | "search.source.phrase"
        | "search.source.web_search"
        | "search.source.tools"
        | "search.smart_ranking.enabled"
        | "everything.search.full_path"
        | "everything.search.content"
        | "tools.password.uppercase"
        | "tools.password.lowercase"
        | "tools.password.digits"
        | "tools.password.hyphen"
        | "tools.password.underscore"
        | "tools.password.special"
        | "tools.password.brackets"
        | "updates.check.enabled"
        | "updates.check.include_prerelease" => {
            if matches!(value.trim(), "true" | "false") {
                Ok(())
            } else {
                Err(format!("{key} 只能是 true 或 false"))
            }
        }
        "search.weight.apps"
        | "search.weight.files"
        | "search.weight.calculator"
        | "search.weight.system"
        | "search.weight.ai"
        | "search.weight.phrase"
        | "search.weight.web_search"
        | "search.weight.tools" => parse_weight(value).map(|_| ()),
        "tools.menu.alias" => validate_tool_menu_alias(value),
        "slash.board.scopes" => {
            let _ = normalize_slash_board_scope_settings(value);
            Ok(())
        }
        "tools.password.length" => parse_password_length(value).map(|_| ()),
        "updates.check.interval_hours" => parse_update_interval_hours(value).map(|_| ()),
        "updates.check.last_checked_at"
        | "updates.check.last_seen_tag"
        | "updates.check.dismissed_tag" => Ok(()),
        "ai.prompt.custom_templates" => validate_custom_ai_prompt_templates(value),
        "file.editor.path" | "folder.editor.path" => validate_optional_existing_path(value),
        "everything.exe.path" => validate_everything_exe_path(value),
        _ => Ok(()),
    }
}

fn validate_custom_ai_prompt_templates(value: &str) -> Result<(), String> {
    let parsed: serde_json::Value = serde_json::from_str(value)
        .map_err(|error| format!("ai.prompt.custom_templates 必须是 JSON 数组：{error}"))?;
    let templates = parsed
        .as_array()
        .ok_or_else(|| "ai.prompt.custom_templates 必须是 JSON 数组".to_string())?;
    if templates.len() > CUSTOM_AI_PROMPT_TEMPLATE_LIMIT {
        return Err(format!(
            "ai.prompt.custom_templates 最多 {CUSTOM_AI_PROMPT_TEMPLATE_LIMIT} 个模板"
        ));
    }

    let mut seen_ids = HashSet::new();
    let mut seen_labels = HashSet::new();
    for template in templates {
        let object = template
            .as_object()
            .ok_or_else(|| "ai.prompt.custom_templates 模板项必须是对象".to_string())?;
        let id = object
            .get("id")
            .and_then(|value| value.as_str())
            .map(str::trim)
            .unwrap_or("");
        let label = object
            .get("label")
            .and_then(|value| value.as_str())
            .map(str::trim)
            .unwrap_or("");
        let prompt = object
            .get("prompt")
            .and_then(|value| value.as_str())
            .map(str::trim)
            .unwrap_or("");
        if id.is_empty() || label.is_empty() || prompt.is_empty() {
            return Err("ai.prompt.custom_templates 模板项必须包含 id、label 和 prompt".into());
        }
        if label.chars().count() > AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS {
            return Err(format!(
                "ai.prompt.custom_templates 模板名称最多 {AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS} 个字符"
            ));
        }
        if prompt.chars().count() > AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS {
            return Err(format!(
                "ai.prompt.custom_templates 模板内容最多 {AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS} 个字符"
            ));
        }
        if !seen_ids.insert(id.to_string()) {
            return Err("ai.prompt.custom_templates 模板 id 不能重复".into());
        }
        if !seen_labels.insert(label.to_lowercase()) {
            return Err("ai.prompt.custom_templates 模板名称不能重复".into());
        }
    }

    Ok(())
}

fn storage_export_dir(storage: &Storage) -> Result<std::path::PathBuf, String> {
    let database_path = storage.status().database_path;
    let database_path = std::path::PathBuf::from(database_path);
    database_path
        .parent()
        .map(|path| path.join("exports"))
        .ok_or_else(|| "无法定位导出目录".to_string())
}

fn current_timestamp() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};

    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default();
    format!("{seconds}")
}

fn parse_utc_time(value: &str) -> Result<DateTime<Utc>, String> {
    DateTime::parse_from_rfc3339(value.trim())
        .map(|value| value.with_timezone(&Utc))
        .map_err(|_| "时间格式无效".into())
}

fn bool_setting(storage: &Storage, key: &str, default: bool) -> Result<bool, String> {
    storage
        .get_setting(key)
        .map_err(|error| error.to_string())
        .map(|value| value.map(|value| value == "true").unwrap_or(default))
}

fn write_bool_setting(storage: &Storage, key: &str, value: bool) -> Result<(), String> {
    storage
        .set_setting(key, if value { "true" } else { "false" })
        .map_err(|error| error.to_string())
}

fn write_weight_setting(storage: &Storage, key: &str, value: f32) -> Result<(), String> {
    let value = sanitize_weight(value);
    storage
        .set_setting(key, &format!("{value:.2}"))
        .map_err(|error| error.to_string())
}

fn read_search_source_settings(storage: &Storage) -> Result<SearchSourceSettings, String> {
    Ok(SearchSourceSettings {
        apps: bool_setting(storage, "search.source.apps", true)?,
        files: bool_setting(storage, "search.source.files", true)?,
        calculator: bool_setting(storage, "search.source.calculator", true)?,
        system: bool_setting(storage, "search.source.system", true)?,
        ai: bool_setting(storage, "search.source.ai", true)?,
        phrase: bool_setting(storage, "search.source.phrase", true)?,
        web_search: bool_setting(storage, "search.source.web_search", true)?,
        tools: bool_setting(storage, "search.source.tools", true)?,
    })
}

fn read_search_weight_settings(storage: &Storage) -> Result<SearchWeightSettings, String> {
    Ok(SearchWeightSettings {
        apps: weight_setting(storage, "search.weight.apps", 1.0)?,
        files: weight_setting(storage, "search.weight.files", 1.0)?,
        calculator: weight_setting(storage, "search.weight.calculator", 1.0)?,
        system: weight_setting(storage, "search.weight.system", 1.0)?,
        ai: weight_setting(storage, "search.weight.ai", 1.0)?,
        phrase: weight_setting(storage, "search.weight.phrase", 1.0)?,
        web_search: weight_setting(storage, "search.weight.web_search", 1.0)?,
        tools: weight_setting(storage, "search.weight.tools", 1.0)?,
    })
}

fn read_password_options(storage: &Storage) -> Result<PasswordOptions, String> {
    let defaults = PasswordOptions::default();
    let length = storage
        .get_setting("tools.password.length")
        .map_err(|error| error.to_string())?
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(defaults.length);

    Ok(sanitize_password_options(PasswordOptions {
        length,
        uppercase: bool_setting(storage, "tools.password.uppercase", defaults.uppercase)?,
        lowercase: bool_setting(storage, "tools.password.lowercase", defaults.lowercase)?,
        digits: bool_setting(storage, "tools.password.digits", defaults.digits)?,
        hyphen: bool_setting(storage, "tools.password.hyphen", defaults.hyphen)?,
        underscore: bool_setting(storage, "tools.password.underscore", defaults.underscore)?,
        special: bool_setting(storage, "tools.password.special", defaults.special)?,
        brackets: bool_setting(storage, "tools.password.brackets", defaults.brackets)?,
    }))
}

fn read_tool_menu_alias(storage: &Storage) -> Result<String, String> {
    let alias = storage
        .get_setting("tools.menu.alias")
        .map_err(|error| error.to_string())?
        .unwrap_or_else(|| DEFAULT_TOOL_MENU_ALIAS.into());
    validate_tool_menu_alias(&alias)?;
    Ok(alias.trim().to_string())
}

fn read_everything_search_options(storage: &Storage) -> Result<EverythingSearchOptions, String> {
    Ok(EverythingSearchOptions {
        full_path: bool_setting(storage, "everything.search.full_path", false)?,
        search_content: bool_setting(storage, "everything.search.content", false)?,
    })
}

fn weight_setting(storage: &Storage, key: &str, default: f32) -> Result<f32, String> {
    storage
        .get_setting(key)
        .map_err(|error| error.to_string())
        .map(|value| {
            value
                .as_deref()
                .and_then(|value| parse_weight(value).ok())
                .unwrap_or(default)
        })
}

fn parse_weight(value: &str) -> Result<f32, String> {
    value
        .trim()
        .parse::<f32>()
        .ok()
        .map(sanitize_weight)
        .filter(|value| value.is_finite())
        .ok_or_else(|| "搜索权重必须是有效数字".to_string())
}

fn validate_optional_existing_path(value: &str) -> Result<(), String> {
    let trimmed = value.trim();
    if trimmed.is_empty() || Path::new(trimmed).exists() {
        Ok(())
    } else {
        Err("配置路径不存在".into())
    }
}

fn validate_everything_exe_path(value: &str) -> Result<(), String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(());
    }

    let path = Path::new(trimmed);
    if !path.is_file() {
        return Err("Everything 路径必须是一个已存在的文件".into());
    }

    let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
        return Err("Everything 路径无效".into());
    };
    if !file_name.eq_ignore_ascii_case("Everything.exe") {
        return Err("请选择 Everything.exe".into());
    }

    Ok(())
}

fn sanitize_weight(value: f32) -> f32 {
    if !value.is_finite() {
        return 1.0;
    }

    value.clamp(0.1, 3.0)
}

fn validate_tool_menu_alias(value: &str) -> Result<(), String> {
    let alias = value.trim();
    if alias.is_empty() {
        return Err("快捷入口不能为空".into());
    }
    if alias.chars().any(char::is_whitespace) {
        return Err("快捷入口不能包含空格".into());
    }
    if matches!(
        alias.to_ascii_lowercase().as_str(),
        "tools" | "enc" | "dec" | "pwd" | "time" | "="
    ) {
        return Err("快捷入口不能使用已有快捷指令".into());
    }
    Ok(())
}

fn parse_password_length(value: &str) -> Result<usize, String> {
    let length = value
        .trim()
        .parse::<usize>()
        .map_err(|_| "密码长度必须是数字".to_string())?;
    if (4..=128).contains(&length) {
        Ok(length)
    } else {
        Err("密码长度必须在 4 到 128 之间".into())
    }
}

fn parse_update_interval_hours(value: &str) -> Result<u32, String> {
    let hours = value
        .trim()
        .parse::<u32>()
        .map_err(|_| "更新检查间隔必须是数字".to_string())?;
    if (1..=720).contains(&hours) {
        Ok(hours)
    } else {
        Err("更新检查间隔必须在 1 到 720 小时之间".into())
    }
}

fn enabled_sources_from_settings(
    settings: &SearchSourceSettings,
) -> std::collections::HashSet<SearchSource> {
    let mut sources = std::collections::HashSet::new();
    if settings.apps {
        sources.insert(SearchSource::Apps);
    }
    if settings.files {
        sources.insert(SearchSource::Files);
    }
    if settings.calculator {
        sources.insert(SearchSource::Calculator);
    }
    if settings.system {
        sources.insert(SearchSource::System);
    }
    if settings.ai {
        sources.insert(SearchSource::Ai);
    }
    if settings.phrase {
        sources.insert(SearchSource::Phrase);
    }
    if settings.web_search {
        sources.insert(SearchSource::WebSearch);
    }
    if settings.tools {
        sources.insert(SearchSource::Tools);
    }
    sources
}

fn default_enabled_sources() -> std::collections::HashSet<SearchSource> {
    enabled_sources_from_settings(&SearchSourceSettings {
        apps: true,
        files: true,
        calculator: true,
        system: true,
        ai: true,
        phrase: true,
        web_search: true,
        tools: true,
    })
}

fn source_weights_from_settings(
    settings: &SearchWeightSettings,
) -> std::collections::HashMap<SearchSource, f32> {
    [
        (SearchSource::Apps, settings.apps),
        (SearchSource::Files, settings.files),
        (SearchSource::Calculator, settings.calculator),
        (SearchSource::System, settings.system),
        (SearchSource::Ai, settings.ai),
        (SearchSource::Phrase, settings.phrase),
        (SearchSource::WebSearch, settings.web_search),
        (SearchSource::Tools, settings.tools),
    ]
    .into_iter()
    .collect()
}

fn toggle_launcher_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(true);

        if is_visible {
            if settings_panel_is_open(app) {
                let _ = window.set_focus();
                return;
            }
            hide_window_to_tray(&window);
        } else {
            set_settings_panel_open(app, false);
            if let Some(launcher_position) = app.try_state::<LauncherWindowPositionStore>() {
                restore_search_window(&window, launcher_position.inner());
            }
            let _ = app.emit(LAUNCHER_OPENED_EVENT, ());
            disable_native_window_frame(&window);
            let _ = window.show();
            disable_native_window_frame(&window);
            let _ = window.set_focus();
        }
    }
}

fn settings_panel_is_open(app: &AppHandle) -> bool {
    app.try_state::<SettingsPanelOpenStore>()
        .map(|state| state.load(Ordering::Relaxed))
        .unwrap_or(false)
}

fn set_settings_panel_open(app: &AppHandle, open: bool) {
    if let Some(state) = app.try_state::<SettingsPanelOpenStore>() {
        state.store(open, Ordering::Relaxed);
    }
}

fn hide_window_to_tray(window: &tauri::WebviewWindow) {
    // Remember where the launcher is before hiding (Esc, shortcut toggle, tray),
    // so re-summoning it — including after a full restart — keeps the user's
    // position instead of falling back to the default placement.
    if let Some(launcher_position) = window
        .app_handle()
        .try_state::<LauncherWindowPositionStore>()
    {
        store_launcher_position(window, launcher_position.inner());
    }
    let _ = window.eval(
        "if (document.activeElement instanceof HTMLElement) { document.activeElement.blur(); }",
    );
    std::thread::sleep(Duration::from_millis(80));
    let _ = window.hide();
}

fn show_main_window(app: &AppHandle) {
    set_settings_panel_open(app, false);
    if let Some(window) = app.get_webview_window("main") {
        if let Some(launcher_position) = app.try_state::<LauncherWindowPositionStore>() {
            restore_search_window(&window, launcher_position.inner());
        }
        let _ = app.emit(LAUNCHER_OPENED_EVENT, ());
        disable_native_window_frame(&window);
        let _ = window.show();
        disable_native_window_frame(&window);
        let _ = window.set_focus();
    }
}

fn store_launcher_position(
    window: &tauri::WebviewWindow,
    launcher_position: &LauncherWindowPositionStore,
) {
    if let Ok(position) = window.outer_position() {
        if let Ok(mut stored_position) = launcher_position.lock() {
            *stored_position = Some(position);
        }
        // Also persist to SQLite so the position survives a restart, not just
        // hide/show within one session.
        if let Some(storage) = window.app_handle().try_state::<StorageState>() {
            if let Ok(storage) = storage.lock() {
                let _ = storage.set_setting(
                    LAUNCHER_POSITION_SETTING_KEY,
                    &format!("{},{}", position.x, position.y),
                );
            }
        }
    }
}

// Parse a persisted "x,y" launcher position back into a point.
fn parse_launcher_position(value: &str) -> Option<PhysicalPosition<i32>> {
    let (x, y) = value.split_once(',')?;
    Some(PhysicalPosition::new(
        x.trim().parse().ok()?,
        y.trim().parse().ok()?,
    ))
}

// Default launcher placement when nothing has been stored yet: horizontally
// centered, vertically a little below center (~58% of the work area height), so
// it sits just under the middle rather than dead center or top-left.
fn default_launcher_position(window: &tauri::WebviewWindow) -> Option<PhysicalPosition<i32>> {
    let monitor = window.current_monitor().ok().flatten()?;
    let monitor_pos = monitor.position();
    let monitor_size = monitor.size();
    let window_size = window
        .outer_size()
        .unwrap_or(PhysicalSize::new(SEARCH_WINDOW_WIDTH, SEARCH_WINDOW_HEIGHT));
    let x = monitor_pos.x + (monitor_size.width as i32 - window_size.width as i32) / 2;
    let y = monitor_pos.y + (monitor_size.height as i32 * 58 / 100 - window_size.height as i32 / 2);
    Some(PhysicalPosition::new(
        x.max(monitor_pos.x),
        y.max(monitor_pos.y),
    ))
}

fn restore_search_window(
    window: &tauri::WebviewWindow,
    launcher_position: &LauncherWindowPositionStore,
) {
    let position = launcher_position
        .lock()
        .ok()
        .and_then(|stored_position| *stored_position);
    disable_native_window_frame(window);
    let _ = window.set_size(LogicalSize::new(
        SEARCH_WINDOW_WIDTH as f64,
        SEARCH_WINDOW_HEIGHT as f64,
    ));
    match position {
        // Restore the position the user last left the launcher at (recorded when
        // they hide it or open settings, and persisted across restarts).
        Some(position) => {
            let _ = window.set_position(position);
        }
        // No stored position yet (first ever launch). Place it horizontally
        // centered and a little below center, rather than dead-center or drifting
        // to the top-left corner.
        None => match default_launcher_position(window) {
            Some(position) => {
                let _ = window.set_position(position);
            }
            None => {
                let _ = window.center();
            }
        },
    }
    disable_native_window_frame(window);
}

fn restore_settings_window(window: &tauri::WebviewWindow) {
    disable_native_window_frame(window);
    let _ = window.set_size(PhysicalSize::new(
        SETTINGS_WINDOW_WIDTH,
        SETTINGS_WINDOW_HEIGHT,
    ));
    let _ = window.center();
    disable_native_window_frame(window);
}

fn show_selection_window(app: &AppHandle, point: Option<(i32, i32)>) {
    set_settings_panel_open(app, false);
    let window = if let Some(window) = app.get_webview_window("selection") {
        window
    } else {
        match WebviewWindowBuilder::new(app, "selection", WebviewUrl::App("index.html".into()))
            .title("Easy Launcher")
            .inner_size(
                SELECTION_PICKER_WINDOW_WIDTH as f64,
                SELECTION_PICKER_WINDOW_HEIGHT as f64,
            )
            .resizable(true)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .skip_taskbar(true)
            .always_on_top(true)
            .build()
        {
            Ok(window) => window,
            Err(_) => return,
        }
    };
    disable_native_window_frame(&window);
    let _ = window.set_size(LogicalSize::new(
        SELECTION_PICKER_WINDOW_WIDTH as f64,
        SELECTION_PICKER_WINDOW_HEIGHT as f64,
    ));
    let _ = window.set_position(selection_window_position(app, point));
    let _ = window.set_always_on_top(true);
    disable_native_window_frame(&window);
    let _ = window.show();
    disable_native_window_frame(&window);
    let _ = window.set_focus();
}

fn selection_window_position(app: &AppHandle, point: Option<(i32, i32)>) -> PhysicalPosition<i32> {
    let (target_x, target_y) = point.unwrap_or((120, 120));
    let mut x = target_x + 12;
    let mut y = target_y + 12;
    if let Ok(monitors) = app.available_monitors() {
        let monitor = monitors
            .iter()
            .find(|monitor| {
                let position = monitor.position();
                let size = monitor.size();
                target_x >= position.x
                    && target_y >= position.y
                    && target_x <= position.x + size.width as i32
                    && target_y <= position.y + size.height as i32
            })
            .or_else(|| monitors.first());
        if let Some(monitor) = monitor {
            let position = monitor.position();
            let size = monitor.size();
            let max_x = position.x + size.width as i32 - SELECTION_RESULT_WINDOW_WIDTH as i32;
            let max_y = position.y + size.height as i32 - SELECTION_RESULT_WINDOW_HEIGHT as i32;
            x = x.clamp(position.x, max_x.max(position.x));
            y = y.clamp(position.y, max_y.max(position.y));
        }
    }
    PhysicalPosition::new(x, y)
}

fn show_ai_panel(app: &AppHandle) {
    set_settings_panel_open(app, false);
    if let Some(window) = app.get_webview_window("main") {
        disable_native_window_frame(&window);
        let _ = window.set_size(LogicalSize::new(
            AI_WINDOW_WIDTH as f64,
            AI_WINDOW_HEIGHT as f64,
        ));
        let _ = window.center();
        let _ = app.emit(AI_OPENED_EVENT, ());
        disable_native_window_frame(&window);
        let _ = window.show();
        disable_native_window_frame(&window);
        let _ = window.set_focus();
    }
}

fn open_settings_from_tray(app: &AppHandle) {
    set_settings_panel_open(app, true);
    if let Some(window) = app.get_webview_window("main") {
        if let Some(launcher_position) = app.try_state::<LauncherWindowPositionStore>() {
            store_launcher_position(&window, launcher_position.inner());
        }
        restore_settings_window(&window);
        disable_native_window_frame(&window);
        let _ = window.show();
        disable_native_window_frame(&window);
        let _ = window.set_focus();
    }
    let _ = app.emit(TRAY_OPEN_SETTINGS_EVENT, ());
}

fn disable_native_window_frame(window: &tauri::WebviewWindow) {
    let _ = window.set_shadow(false);
    // The frameless launcher chrome stays out of the taskbar, but the settings
    // panel should behave like an ordinary window: keep it in the taskbar so
    // that if it loses focus and gets covered, it can be clicked back from
    // there instead of looking like it vanished into the tray.
    let _ = window.set_skip_taskbar(!settings_panel_is_open(window.app_handle()));
    disable_windows_corner_frame(window);
    disable_windows_system_menu(window);
}

#[cfg(windows)]
fn disable_windows_corner_frame(window: &tauri::WebviewWindow) {
    use windows_sys::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND,
    };

    if let Ok(hwnd) = window.hwnd() {
        let preference = DWMWCP_DONOTROUND;
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd.0 as _,
                DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                &preference as *const _ as _,
                std::mem::size_of_val(&preference) as u32,
            );
        }
    }
}

#[cfg(not(windows))]
fn disable_windows_corner_frame(_window: &tauri::WebviewWindow) {}

#[cfg(windows)]
fn disable_windows_system_menu(window: &tauri::WebviewWindow) {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_STYLE, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WS_SYSMENU,
    };

    if let Ok(hwnd) = window.hwnd() {
        let hwnd = hwnd.0 as HWND;
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            let next_style = style & !(WS_SYSMENU as isize);
            if next_style != style {
                SetWindowLongPtrW(hwnd, GWL_STYLE, next_style);
                let _ = SetWindowPos(
                    hwnd,
                    std::ptr::null_mut(),
                    0,
                    0,
                    0,
                    0,
                    SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER,
                );
            }
        }
        if window.label() == "main" {
            install_windows_system_menu_guard(hwnd);
        }
    }
}

#[cfg(not(windows))]
fn disable_windows_system_menu(_window: &tauri::WebviewWindow) {}

#[cfg(windows)]
fn install_windows_system_menu_guard(hwnd: windows_sys::Win32::Foundation::HWND) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, GWLP_WNDPROC,
    };

    let hwnd_value = hwnd as isize;
    let installed_hwnd = MAIN_SYSTEM_MENU_GUARD_HWND.load(Ordering::SeqCst);
    if installed_hwnd != 0 && installed_hwnd != hwnd_value {
        return;
    }

    unsafe {
        let guard_wndproc = windows_system_menu_guard_wndproc as *const () as usize as isize;
        let current_wndproc = GetWindowLongPtrW(hwnd, GWLP_WNDPROC);
        if current_wndproc == guard_wndproc {
            return;
        }
        if current_wndproc == 0 {
            return;
        }

        let previous_wndproc = SetWindowLongPtrW(hwnd, GWLP_WNDPROC, guard_wndproc);
        if GetWindowLongPtrW(hwnd, GWLP_WNDPROC) != guard_wndproc {
            return;
        }

        let original_wndproc = if previous_wndproc != 0 {
            previous_wndproc
        } else {
            current_wndproc
        };

        MAIN_SYSTEM_MENU_ORIGINAL_WNDPROC.store(original_wndproc, Ordering::SeqCst);
        MAIN_SYSTEM_MENU_GUARD_HWND.store(hwnd_value, Ordering::SeqCst);
    }
}

#[cfg(windows)]
unsafe extern "system" fn windows_system_menu_guard_wndproc(
    hwnd: windows_sys::Win32::Foundation::HWND,
    msg: u32,
    wparam: windows_sys::Win32::Foundation::WPARAM,
    lparam: windows_sys::Win32::Foundation::LPARAM,
) -> windows_sys::Win32::Foundation::LRESULT {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_MENU, VK_SPACE};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallWindowProcW, SC_KEYMENU, WM_SYSCOMMAND, WM_SYSKEYDOWN, WNDPROC,
    };

    let recording_app = SHORTCUT_RECORDING_APP_HANDLE
        .lock()
        .ok()
        .and_then(|guard| guard.clone());

    // Capture Alt+Space at WM_SYSKEYDOWN level and forward to WebView as synthetic keydown
    // SAFETY: Alt+Space gets pre-processed as WM_SYSKEYDOWN before it can reach the WebView's
    // JavaScript keydown listener. We intercept it here and emit it as a Tauri event so the
    // shortcut recorder can capture it.
    if recording_app.is_some() && msg == WM_SYSKEYDOWN && wparam == VK_SPACE as usize {
        let alt_pressed = unsafe { GetKeyState(VK_MENU as i32) } < 0;
        if alt_pressed {
            if let Some(app_handle) = recording_app.as_ref() {
                let _ = app_handle.emit(
                    "shortcut-recorder-key",
                    serde_json::json!({
                        "key": "Space",
                        "ctrlKey": false,
                        "altKey": true,
                        "shiftKey": false,
                        "metaKey": false,
                    }),
                );
                return 0; // Consume the event
            }
        }
    }

    // Only block the system menu while recording shortcuts. In normal use, let
    // Windows/Tauri handle SC_KEYMENU so the guard cannot interfere with global
    // shortcut delivery or system menu behavior.
    if recording_app.is_some() && msg == WM_SYSCOMMAND && (wparam & 0xfff0) == SC_KEYMENU as usize {
        if let Some(app_handle) = recording_app.as_ref() {
            let _ = app_handle.emit(
                "shortcut-recorder-key",
                serde_json::json!({
                    "key": "Space",
                    "ctrlKey": false,
                    "altKey": true,
                    "shiftKey": false,
                    "metaKey": false,
                }),
            );
        }

        return 0;
    }

    let original_wndproc = MAIN_SYSTEM_MENU_ORIGINAL_WNDPROC.load(Ordering::SeqCst);
    if original_wndproc == 0 {
        return 0;
    }

    let original_wndproc = unsafe { std::mem::transmute::<isize, WNDPROC>(original_wndproc) };
    unsafe { CallWindowProcW(original_wndproc, hwnd, msg, wparam, lparam) }
}

fn check_everything_from_tray(app: &AppHandle) {
    let status = app
        .state::<StorageState>()
        .lock()
        .ok()
        .and_then(|storage| storage.get_setting("everything.exe.path").ok())
        .flatten()
        .map(|path| detect_everything_status(Some(&path)))
        .unwrap_or_else(|| detect_everything_status(None));
    show_main_window(app);
    let _ = app.emit(TRAY_EVERYTHING_STATUS_EVENT, status);
}

fn create_tray(app: &tauri::App) -> tauri::Result<()> {
    let menu = MenuBuilder::new(app)
        .text(TRAY_MENU_OPEN, "打开主窗口")
        .text(TRAY_MENU_SETTINGS, "打开设置")
        .text(TRAY_MENU_EVERYTHING, "检查 Everything 状态")
        .separator()
        .text(TRAY_MENU_EXIT, "退出")
        .build()?;

    let mut tray = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .tooltip("Easy Launcher")
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            TRAY_MENU_OPEN => show_main_window(app),
            TRAY_MENU_SETTINGS => open_settings_from_tray(app),
            TRAY_MENU_EVERYTHING => check_everything_from_tray(app),
            TRAY_MENU_EXIT => app.exit(0),
            _ => {}
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        tray = tray.icon(icon);
    }

    tray.on_tray_icon_event(|tray, event| {
        if let TrayIconEvent::DoubleClick { .. } = event {
            show_main_window(tray.app_handle());
        }
    })
    .build(app)?;

    Ok(())
}

fn publish_selection_capture(
    app: &AppHandle,
    selection_capture: &SelectionCaptureStore,
    point: Option<(i32, i32)>,
    result: SelectionCaptureResult,
) {
    let event = SelectionCaptureEvent {
        result,
        x: point.map(|point| point.0),
        y: point.map(|point| point.1),
    };
    if let Ok(mut pending) = selection_capture.lock() {
        *pending = Some(event.clone());
    }
    show_selection_window(app, point);
    if let Some(window) = app.get_webview_window("selection") {
        let _ = window.emit(SELECTION_CAPTURE_EVENT, event);
    }
}

pub fn emit_selection_capture(app: &AppHandle, point: Option<(i32, i32)>) {
    let result = capture_selected_text();
    if let Some(selection_capture) = app.try_state::<SelectionCaptureStore>() {
        publish_selection_capture(app, selection_capture.inner(), point, result);
    }
}

fn start_todo_reminder_scheduler(
    app: AppHandle,
    storage: StorageState,
    reminders: TodoReminderStore,
) {
    tauri::async_runtime::spawn(async move {
        loop {
            scan_due_todo_reminders(&app, &storage, &reminders);
            tokio::time::sleep(Duration::from_secs(TODO_REMINDER_POLL_SECONDS)).await;
        }
    });
}

fn scan_due_todo_reminders(app: &AppHandle, storage: &StorageState, reminders: &TodoReminderStore) {
    let now = Utc::now();
    let due_todos = storage
        .lock()
        .ok()
        .and_then(|storage| storage.due_todos(now).ok())
        .unwrap_or_default();
    if due_todos.is_empty() {
        return;
    }

    let should_show = reminders
        .lock()
        .map(|mut state| {
            let added = state.enqueue_due(due_todos, now);
            added > 0 && state.current.is_none()
        })
        .unwrap_or(false);
    if should_show {
        show_next_todo_reminder(app, storage, reminders);
    }
}

fn show_next_todo_reminder(app: &AppHandle, storage: &StorageState, reminders: &TodoReminderStore) {
    let payload = reminders
        .lock()
        .ok()
        .and_then(|mut state| state.promote_next());
    let Some(payload) = payload else {
        if let Some(window) = app.get_webview_window("reminder") {
            let _ = window.hide();
        }
        return;
    };

    if let Ok(storage) = storage.lock() {
        let _ = storage.mark_todo_notified(&payload.todo.id);
    }
    show_reminder_window(app);
    if let Some(window) = app.get_webview_window("reminder") {
        let _ = window.emit(TODO_REMINDER_EVENT, payload);
    }
}

fn finish_todo_reminder(app: &AppHandle, reminders: &TodoReminderStore, id: &str, show_next: bool) {
    let changed = reminders
        .lock()
        .map(|mut state| state.finish(id))
        .unwrap_or(false);
    if !changed {
        return;
    }

    if let Some(storage) = app.try_state::<StorageState>() {
        if show_next {
            show_next_todo_reminder(app, storage.inner(), reminders);
        } else if let Some(window) = app.get_webview_window("reminder") {
            let _ = window.hide();
        }
    }
}

fn snooze_current_todo_reminder(app: &AppHandle) {
    let Some(reminders) = app.try_state::<TodoReminderStore>() else {
        return;
    };
    let Some(storage) = app.try_state::<StorageState>() else {
        return;
    };
    let current_id = reminders.lock().ok().and_then(|state| {
        state
            .current
            .as_ref()
            .map(|payload| payload.todo.id.clone())
    });
    let Some(current_id) = current_id else {
        return;
    };
    if let Ok(storage) = storage.lock() {
        let _ = storage.snooze_todo(&current_id, TODO_REMINDER_SNOOZE_MINUTES);
    }
    finish_todo_reminder(app, reminders.inner(), &current_id, true);
}

fn show_reminder_window(app: &AppHandle) {
    let window = if let Some(window) = app.get_webview_window("reminder") {
        window
    } else {
        match WebviewWindowBuilder::new(app, "reminder", WebviewUrl::App("index.html".into()))
            .title("Easy Launcher Reminder")
            .inner_size(REMINDER_WINDOW_WIDTH as f64, REMINDER_WINDOW_HEIGHT as f64)
            .resizable(false)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .skip_taskbar(true)
            .always_on_top(true)
            .build()
        {
            Ok(window) => window,
            Err(_) => return,
        }
    };
    disable_native_window_frame(&window);
    let _ = window.set_size(LogicalSize::new(
        REMINDER_WINDOW_WIDTH as f64,
        REMINDER_WINDOW_HEIGHT as f64,
    ));
    let _ = window.set_position(reminder_window_position(app));
    let _ = window.set_always_on_top(true);
    disable_native_window_frame(&window);
    let _ = window.show();
    disable_native_window_frame(&window);
    let _ = window.set_focus();
}

fn reminder_window_position(app: &AppHandle) -> PhysicalPosition<i32> {
    let margin_x = 24;
    let margin_y = 64;
    if let Ok(monitors) = app.available_monitors() {
        if let Some(monitor) = monitors.first() {
            let position = monitor.position();
            let size = monitor.size();
            let scale_factor = monitor.scale_factor();
            let window_width = (REMINDER_WINDOW_WIDTH as f64 * scale_factor).round() as i32;
            let window_height = (REMINDER_WINDOW_HEIGHT as f64 * scale_factor).round() as i32;
            let x = position.x + size.width as i32 - window_width - margin_x;
            let y = position.y + size.height as i32 - window_height - margin_y;
            return PhysicalPosition::new(x.max(position.x), y.max(position.y));
        }
    }
    PhysicalPosition::new(120, 120)
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    let launcher_shortcut_matches = app
                        .try_state::<ShortcutStatusStore>()
                        .and_then(|status| status.lock().ok().map(|status| status.shortcut.clone()))
                        .map(|label| shortcut_matches_label(shortcut, &label))
                        .unwrap_or_else(|| {
                            shortcut_matches_label(shortcut, LAUNCHER_SHORTCUT_LABEL)
                        });
                    let ai_shortcut_matches = app
                        .try_state::<AiShortcutStatusStore>()
                        .and_then(|status| {
                            status.0.lock().ok().map(|status| status.shortcut.clone())
                        })
                        .map(|label| shortcut_matches_label(shortcut, &label))
                        .unwrap_or_else(|| shortcut_matches_label(shortcut, AI_SHORTCUT_LABEL));

                    if launcher_shortcut_matches && event.state() == ShortcutState::Pressed {
                        toggle_launcher_window(app);
                    }

                    if ai_shortcut_matches && event.state() == ShortcutState::Pressed {
                        show_ai_panel(app);
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            if window.label() == "main" || window.label() == "selection" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            // Persist the launcher position whenever the window moves, so it
            // survives every dismiss path (Esc, click-away/blur, or a system
            // hide we never see) without having to hook each one. Skipped while
            // the settings panel is open, since the window is then the centered
            // settings view rather than the launcher.
            if window.label() == "main" {
                if let WindowEvent::Moved(_) = event {
                    let app = window.app_handle();
                    if !settings_panel_is_open(app) {
                        if let (Some(webview), Some(launcher_position)) = (
                            app.get_webview_window("main"),
                            app.try_state::<LauncherWindowPositionStore>(),
                        ) {
                            store_launcher_position(&webview, launcher_position.inner());
                        }
                    }
                }
            }
            if window.label() == "reminder" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let app = window.app_handle().clone();
                    tauri::async_runtime::spawn(async move {
                        snooze_current_todo_reminder(&app);
                    });
                }
            }
        })
        .setup(|app| {
            let storage = Storage::initialize().map_err(|error| error.to_string())?;
            let launcher_shortcut_label = storage
                .get_setting("launcher.shortcut")
                .map_err(|error| error.to_string())?
                .unwrap_or_else(|| LAUNCHER_SHORTCUT_LABEL.into());
            let ai_shortcut_label = storage
                .get_setting("ai.shortcut")
                .map_err(|error| error.to_string())?
                .unwrap_or_else(|| AI_SHORTCUT_LABEL.into());
            // Load the persisted launcher window position (if any) before the
            // storage handle is moved into shared state, so the first summon can
            // restore where the user last left the window across restarts.
            let initial_launcher_position = storage
                .get_setting(LAUNCHER_POSITION_SETTING_KEY)
                .ok()
                .flatten()
                .and_then(|value| parse_launcher_position(&value));
            let storage = Arc::new(Mutex::new(storage));
            app.manage(storage);
            let todo_reminders = Arc::new(Mutex::new(TodoReminderRuntimeState::default()));
            app.manage(todo_reminders.clone());
            start_todo_reminder_scheduler(
                app.handle().clone(),
                app.state::<StorageState>().inner().clone(),
                todo_reminders,
            );
            let selection_trigger = SelectionTriggerHandle::start(
                app.handle().clone(),
                app.state::<StorageState>().inner().clone(),
            );
            app.manage(selection_trigger);

            let launcher_shortcut = parse_shortcut_label(&launcher_shortcut_label)
                .unwrap_or_else(|_| Shortcut::new(Some(Modifiers::ALT), Code::Digit1));
            let ai_shortcut = parse_shortcut_label(&ai_shortcut_label)
                .unwrap_or_else(|_| Shortcut::new(Some(Modifiers::ALT), Code::Digit3));
            let shortcut_status = match app.global_shortcut().register(launcher_shortcut) {
                Ok(_) => ShortcutStatus {
                    shortcut: launcher_shortcut_label.clone(),
                    registered: true,
                    message: format!("{} 用于呼出/隐藏启动器", launcher_shortcut_label),
                },
                Err(error) => ShortcutStatus {
                    shortcut: launcher_shortcut_label.clone(),
                    registered: false,
                    message: format!(
                        "{} 注册失败，可能已被占用：{error}",
                        launcher_shortcut_label
                    ),
                },
            };

            let ai_shortcut_status = match app.global_shortcut().register(ai_shortcut) {
                Ok(_) => ShortcutStatus {
                    shortcut: ai_shortcut_label.clone(),
                    registered: true,
                    message: format!("{ai_shortcut_label} 用于打开 AI 面板"),
                },
                Err(error) => ShortcutStatus {
                    shortcut: ai_shortcut_label.clone(),
                    registered: false,
                    message: format!("{ai_shortcut_label} 注册失败，可能已被占用：{error}"),
                },
            };

            app.manage(Mutex::new(shortcut_status));
            app.manage(AiShortcutStatusStore(Mutex::new(ai_shortcut_status)));
            app.manage(Arc::new(Mutex::new(
                HashMap::<String, Arc<AtomicBool>>::new(),
            )));
            app.manage(Arc::new(Mutex::new(None::<SelectionCaptureEvent>)));
            app.manage(Arc::new(AtomicU64::new(0)));
            app.manage(Arc::new(Mutex::new(SearchResultCache::new(
                SEARCH_CACHE_MAX_ENTRIES,
                SEARCH_CACHE_TTL,
            ))));
            app.manage(Mutex::new(initial_launcher_position));
            app.manage(Arc::new(AtomicBool::new(false)));
            warm_app_scan_cache();
            create_tray(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ai_shortcut_status,
            cancel_ai_action,
            cancel_ai_chat_message,
            capture_selection,
            check_for_updates,
            clear_icon_cache,
            clear_query_selection_stats,
            clear_ranking_learning,
            clear_recent_items,
            copy_file_to_clipboard,
            copy_path,
            delete_path,
            delete_ai_assistant,
            delete_ai_conversation,
            delete_ai_message,
            delete_ai_model_profile,
            delete_ai_provider,
            delete_pinned_result,
            delete_result_alias,
            everything_status,
            execute_result,
            export_config,
            fetch_ai_provider_models,
            get_setting,
            get_pending_selection_capture,
            get_app_version,
            get_password_options,
            get_search_source_settings,
            get_search_weight_settings,
            get_everything_search_options,
            icon_cache_status,
            get_ai_config,
            list_ai_assistants,
            list_ai_conversations,
            list_ai_messages,
            list_ai_model_profiles,
            list_ai_models,
            list_ai_provider_models,
            list_ai_providers,
            list_ai_selection_actions,
            list_enabled_ai_provider_models,
            list_pinned_results,
            list_result_aliases,
            list_visible_ai_selection_actions,
            greet,
            launcher_shortcut_status,
            show_native_context_menu,
            open_with_dialog,
            open_configured_editor,
            open_parent_dir,
            open_shortcut_target_parent,
            open_terminal_at_path,
            open_update_release_page,
            import_config,
            preview_config_import,
            open_everything_download,
            reveal_path,
            rename_ai_conversation,
            run_ai_action,
            run_ai_action_stream,
            run_app_as_admin,
            run_app_as_different_user,
            search,
            search_with_recents,
            send_ai_chat_message,
            send_ai_selection_message,
            begin_shortcut_recording,
            finish_shortcut_recording,
            set_ai_shortcut,
            set_ai_provider_model_enabled,
            set_quick_access,
            set_ai_config,
            set_setting,
            set_launcher_shortcut,
            set_search_source_settings,
            set_search_weight_settings,
            set_password_options,
            set_result_pinned,
            set_everything_exe_path,
            set_everything_search_options,
            set_startup_enabled,
            validate_path_input,
            hide_main_window,
            hide_selection_window,
            show_ai_settings_window,
            show_ai_window,
            show_search_window,
            show_selection_assistant,
            show_settings_window,
            storage_status,
            create_ai_conversation,
            list_custom_commands,
            mark_ai_assistant_used,
            save_ai_assistant,
            save_ai_model_profile,
            save_ai_provider,
            save_ai_provider_model,
            delete_ai_provider_model,
            save_ai_selection_action,
            set_ai_assistant_model,
            set_ai_selection_action_model,
            save_custom_command,
            delete_custom_command,
            list_phrases,
            save_phrase,
            delete_phrase,
            list_selection_marks,
            save_selection_mark,
            delete_selection_mark,
            update_selection_mark,
            clear_selection_marks,
            set_selection_mark_limit,
            list_todos,
            save_todo,
            update_todo,
            complete_todo,
            snooze_todo,
            delete_todo,
            clear_completed_todos,
            get_pending_todo_reminder,
            list_web_search_templates,
            save_web_search_template,
            delete_web_search_template,
            list_exclusion_rules,
            save_exclusion_rule,
            save_result_alias,
            delete_exclusion_rule,
            test_ai_model_profile
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reject_dangerous_deletion_blocks_roots_and_system_dirs() {
        // 盘符根 / UNC 根。
        assert!(reject_dangerous_deletion(r"C:\").is_err());
        assert!(reject_dangerous_deletion("C:").is_err());
        assert!(reject_dangerous_deletion(r"c:\").is_err());
        assert!(reject_dangerous_deletion(r"D:/").is_err());

        // UNC 服务器根 / 共享根拒绝，更深层具体路径放行。
        assert!(reject_dangerous_deletion(r"\\server").is_err());
        assert!(reject_dangerous_deletion(r"\\server\share").is_err());
        assert!(reject_dangerous_deletion(r"\\server\share\").is_err());
        assert!(reject_dangerous_deletion(r"\\server\share\folder\file.txt").is_ok());

        // 系统关键目录（任意盘符、大小写、尾随分隔符）。
        assert!(reject_dangerous_deletion(r"C:\Windows").is_err());
        assert!(reject_dangerous_deletion(r"C:\windows\").is_err());
        assert!(reject_dangerous_deletion(r"C:\Program Files").is_err());
        assert!(reject_dangerous_deletion(r"C:\Program Files (x86)").is_err());
        assert!(reject_dangerous_deletion(r"D:\Users").is_err());
        assert!(reject_dangerous_deletion(r"C:/ProgramData").is_err());

        // 正常的具体文件 / 子目录放行。
        assert!(reject_dangerous_deletion(r"C:\Users\Alice\Downloads\note.txt").is_ok());
        assert!(reject_dangerous_deletion(r"C:\Windows\Temp\scratch").is_ok());
        assert!(reject_dangerous_deletion(r"C:\Apps\MyApp").is_ok());
    }

    #[test]
    fn parent_dir_target_returns_parent_for_files_and_self_for_directories() {
        let temp_root =
            std::env::temp_dir().join(format!("easy-launcher-parent-test-{}", std::process::id()));
        let nested_dir = temp_root.join("nested");
        let nested_file = nested_dir.join("app.exe");
        fs::create_dir_all(&nested_dir).expect("create temp dir");
        fs::write(&nested_file, b"test").expect("create temp file");

        assert_eq!(
            parent_dir_target(&nested_file).expect("file parent"),
            nested_dir
        );
        assert_eq!(
            parent_dir_target(&temp_root).expect("directory target"),
            temp_root.clone()
        );

        let _ = fs::remove_dir_all(temp_root);
    }

    #[test]
    fn path_input_validation_reports_non_blocking_risks() {
        let url_status = validate_path_input_inner("https://example.com", &["url".into()]);
        assert!(url_status.ok);

        let missing_status =
            validate_path_input_inner(r"C:\definitely\missing\easy-launcher.exe", &["path".into()]);
        assert!(!missing_status.ok);
        assert_eq!(missing_status.message, "路径不存在");

        let temp_root = std::env::temp_dir().join(format!(
            "easy-launcher-path-validation-test-{}",
            std::process::id()
        ));
        fs::create_dir_all(&temp_root).expect("create temp dir");
        let text_file = temp_root.join("config.txt");
        fs::write(&text_file, b"test").expect("create temp file");

        let json_status =
            validate_path_input_inner(&text_file.display().to_string(), &["json".into()]);
        assert!(!json_status.ok);
        assert_eq!(json_status.message, "文件扩展名应为 .json");

        let program_status =
            validate_path_input_inner(&text_file.display().to_string(), &["program".into()]);
        assert!(!program_status.ok);
        assert_eq!(program_status.message, "程序路径通常应为 .exe 文件");

        let _ = fs::remove_dir_all(temp_root);
    }

    #[test]
    fn file_intent_queries_prioritize_complete_search() {
        let all_sources = std::collections::HashSet::from([
            SearchSource::Apps,
            SearchSource::Files,
            SearchSource::System,
        ]);
        let file_route = parse_action_keyword_query("file notes");
        let app_route = parse_action_keyword_query("app notes");
        let plain_route = parse_action_keyword_query("notes");

        assert!(should_prioritize_file_search(
            &file_route.query,
            &file_route,
            &apply_action_keyword_route(&all_sources, &file_route)
        ));
        assert!(!should_prioritize_file_search(
            &app_route.query,
            &app_route,
            &apply_action_keyword_route(&all_sources, &app_route)
        ));
        assert!(!should_prioritize_file_search(
            &plain_route.query,
            &plain_route,
            &all_sources
        ));
        assert!(should_prioritize_file_search(
            r"C:\work\notes",
            &plain_route,
            &all_sources
        ));
        assert!(should_prioritize_file_search(
            "report.pdf",
            &plain_route,
            &all_sources
        ));
    }

    #[test]
    fn file_intent_requires_file_source_enabled() {
        let app_sources = std::collections::HashSet::from([SearchSource::Apps]);
        let file_route = parse_action_keyword_query("file notes");

        assert!(!should_prioritize_file_search(
            &file_route.query,
            &file_route,
            &app_sources
        ));
    }

    #[cfg(windows)]
    #[test]
    fn wide_null_encodes_runas_operation_for_shell_execute() {
        assert_eq!(wide_null("runas"), vec![114, 117, 110, 97, 115, 0]);
    }

    #[test]
    fn script_shell_command_builds_cmd_keep_and_close_modes() {
        let path = Path::new(r"C:\Temp\Easy Launcher\script.bat");
        assert_eq!(
            script_shell_command(path, Some("cmd"), Some(true), None).expect("cmd keep"),
            (
                "cmd.exe".into(),
                vec!["/K".into(), r"C:\Temp\Easy Launcher\script.bat".into()]
            )
        );
        assert_eq!(
            script_shell_command(path, Some("cmd"), Some(false), None).expect("cmd close"),
            (
                "cmd.exe".into(),
                vec!["/C".into(), r"C:\Temp\Easy Launcher\script.bat".into()]
            )
        );
    }

    #[test]
    fn script_shell_command_builds_powershell_policy_args() {
        let path = Path::new(r"C:\Temp\script.ps1");
        assert_eq!(
            script_shell_command(path, Some("powershell"), Some(true), Some("remoteSigned"))
                .expect("powershell"),
            (
                "powershell.exe".into(),
                vec![
                    "-NoExit".into(),
                    "-ExecutionPolicy".into(),
                    "RemoteSigned".into(),
                    "-File".into(),
                    r"C:\Temp\script.ps1".into()
                ]
            )
        );
        assert_eq!(
            script_shell_command(path, Some("pwsh"), Some(false), Some("default")).expect("pwsh"),
            (
                "pwsh.exe".into(),
                vec!["-File".into(), r"C:\Temp\script.ps1".into()]
            )
        );
    }

    #[test]
    fn config_export_includes_custom_commands_without_api_key() {
        let mut settings = HashMap::new();
        settings.insert("launcher.shortcut".into(), "Alt+1".into());

        let export = ConfigExport {
            version: 1,
            product: "Easy Launcher".into(),
            exported_at: "2026-06-01".into(),
            settings,
            custom_commands: vec![CustomCommand {
                id: "custom-command:docs".into(),
                name: "Docs".into(),
                command_type: "url".into(),
                target: "https://example.com".into(),
                shell: None,
                keep_window: None,
                execution_policy: None,
                created_at: "2026-06-01T00:00:00.000Z".into(),
                updated_at: "2026-06-01T00:00:00.000Z".into(),
            }],
            phrases: Vec::new(),
            web_search_templates: Vec::new(),
            exclusion_rules: Vec::new(),
        };

        let json = serde_json::to_string(&export).expect("serialize config export");

        assert!(json.contains("customCommands"));
        assert!(json.contains("https://example.com"));
        assert!(!json.contains("selectionMarks"));
        assert!(!json.contains("todos"));
        assert!(!json.contains("ai.api_key"));
    }

    #[test]
    fn config_import_accepts_older_exports_without_custom_commands() {
        let json = r#"{
            "version": 1,
            "product": "Easy Launcher",
            "exportedAt": "2026-06-01",
            "settings": {
                "launcher.shortcut": "Alt+1"
            }
        }"#;

        let export: ConfigExport = serde_json::from_str(json).expect("deserialize config export");

        assert!(export.custom_commands.is_empty());
    }

    #[test]
    fn config_import_contract_accepts_prompt_template_web_search_and_legacy_exclusions_sample() {
        let json = r#"{
            "version": 1,
            "product": "Easy Launcher",
            "exportedAt": "2026-06-14T00:00:00Z",
            "settings": {
                "ai.prompt.custom_templates": "[{\"id\":\"manual-template-h5\",\"label\":\"Manual H5\",\"prompt\":\"Summarize selected text in three concise bullets.\"}]"
            },
            "customCommands": [],
            "phrases": [],
            "webSearchTemplates": [
                {
                    "id": "manual-web-h6",
                    "keyword": "h6",
                    "name": "Manual H6",
                    "urlTemplate": "https://example.com/search?q={query}",
                    "createdAt": "2026-06-14T00:00:00Z",
                    "updatedAt": "2026-06-14T00:00:00Z"
                }
            ],
            "exclusionRules": [
                {
                    "id": "manual-hidden-result",
                    "matchType": "result_id",
                    "pattern": "app:manual-hidden",
                    "createdAt": "2026-06-14T00:00:00Z",
                    "updatedAt": "2026-06-14T00:00:00Z"
                },
                {
                    "id": "manual-hidden-prefix",
                    "matchType": "path_pattern",
                    "pattern": "C:\\\\EasyLauncherManual\\\\HiddenFolder",
                    "createdAt": "2026-06-14T00:00:00Z",
                    "updatedAt": "2026-06-14T00:00:00Z"
                }
            ]
        }"#;
        let export: ConfigExport =
            serde_json::from_str(json).expect("deserialize import contract sample");

        assert_eq!(export.version, 1);
        assert_eq!(export.product, "Easy Launcher");
        assert!(!json.contains("api_key"));
        assert!(!json.contains("apiKey"));

        let custom_templates = export
            .settings
            .get("ai.prompt.custom_templates")
            .expect("custom prompt templates setting");
        assert!(validate_import_setting("ai.prompt.custom_templates", custom_templates).is_ok());

        assert_eq!(export.web_search_templates.len(), 1);
        assert_eq!(export.web_search_templates[0].keyword, "h6");
        assert!(export.web_search_templates[0]
            .url_template
            .contains("{query}"));

        let match_types = export
            .exclusion_rules
            .iter()
            .map(|rule| rule.match_type.as_str())
            .collect::<Vec<_>>();
        assert!(match_types.contains(&"result_id"));
        assert!(match_types.contains(&"path_pattern"));
    }

    #[test]
    fn search_weight_defaults_and_invalid_values_fall_back() {
        let connection = rusqlite::Connection::open_in_memory().expect("open in-memory sqlite");
        crate::storage::initialize_schema_for_tests(&connection);
        let storage = Storage::from_connection_for_tests(connection);

        storage
            .set_setting("search.weight.apps", "not-a-number")
            .expect("write invalid weight");

        let settings = read_search_weight_settings(&storage).expect("read weights");

        assert_eq!(settings.apps, 1.0);
        assert_eq!(settings.files, 1.0);
    }

    #[test]
    fn search_weight_import_validation_accepts_numbers() {
        assert!(validate_import_setting("search.weight.apps", "2.5").is_ok());
        assert!(validate_import_setting("search.weight.apps", "invalid").is_err());
    }

    #[test]
    fn search_weight_export_keys_include_all_sources() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"search.weight.apps"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"search.weight.files"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"search.weight.calculator"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"search.weight.system"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"search.weight.ai"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"search.weight.phrase"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"search.weight.web_search"));
    }

    #[test]
    fn selection_mark_limit_export_and_import_validation_are_supported() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"selection.mark.limit"));
        assert!(validate_import_setting("selection.mark.limit", "50").is_ok());
        assert!(validate_import_setting("selection.mark.limit", "5000").is_ok());
        assert!(validate_import_setting("selection.mark.limit", "49").is_err());
        assert!(validate_import_setting("selection.mark.limit", "5001").is_err());
        assert!(validate_import_setting("selection.mark.limit", "not-a-number").is_err());
    }

    #[test]
    fn everything_options_export_and_import_validation_are_supported() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"everything.search.full_path"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"everything.search.content"));
        assert!(validate_import_setting("everything.search.full_path", "true").is_ok());
        assert!(validate_import_setting("everything.search.content", "false").is_ok());
        assert!(validate_import_setting("everything.search.content", "yes").is_err());
    }

    #[test]
    fn update_check_settings_export_and_import_validation_are_supported() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"updates.check.enabled"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"updates.check.interval_hours"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"updates.check.include_prerelease"));
        assert!(validate_import_setting("updates.check.enabled", "true").is_ok());
        assert!(validate_import_setting("updates.check.include_prerelease", "false").is_ok());
        assert!(validate_import_setting("updates.check.interval_hours", "24").is_ok());
        assert!(validate_import_setting("updates.check.interval_hours", "0").is_err());
    }

    #[test]
    fn custom_ai_prompt_templates_export_and_import_validation_are_supported() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"ai.prompt.custom_templates"));
        assert!(validate_import_setting(
            "ai.prompt.custom_templates",
            r#"[{"id":"custom-a","label":"解释模板","prompt":"请解释这段文本"}]"#,
        )
        .is_ok());
        assert!(validate_import_setting("ai.prompt.custom_templates", "not-json").is_err());
        assert!(validate_import_setting(
            "ai.prompt.custom_templates",
            r#"{"id":"custom-a","label":"解释模板","prompt":"请解释这段文本"}"#,
        )
        .is_err());
        assert!(validate_import_setting(
            "ai.prompt.custom_templates",
            r#"[{"id":"custom-a","label":"解释模板","prompt":"请解释这段文本"},{"id":"custom-a","label":"另一个","prompt":"请总结"}]"#,
        )
        .is_err());
        assert!(validate_import_setting(
            "ai.prompt.custom_templates",
            r#"[{"id":"custom-a","label":"解释模板","prompt":"请解释这段文本"},{"id":"custom-b","label":"解释模板","prompt":"请总结"}]"#,
        )
        .is_err());
        assert!(validate_import_setting(
            "ai.prompt.custom_templates",
            r#"[{"id":"custom-a","label":"解释模板","prompt":""}]"#,
        )
        .is_err());
        let too_many_templates = (0..=CUSTOM_AI_PROMPT_TEMPLATE_LIMIT)
            .map(|index| {
                format!(
                    r#"{{"id":"custom-{index}","label":"模板 {index}","prompt":"内容 {index}"}}"#
                )
            })
            .collect::<Vec<_>>()
            .join(",");
        assert!(validate_import_setting(
            "ai.prompt.custom_templates",
            &format!("[{too_many_templates}]"),
        )
        .is_err());
    }

    #[test]
    fn exportable_settings_include_templates_without_sensitive_or_machine_local_keys() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"ai.prompt.custom_templates"));
        assert!(!EXPORTABLE_SETTING_KEYS.contains(&"ai.api_key"));
        assert!(!EXPORTABLE_SETTING_KEYS.contains(&"launcher.window.position"));
        assert!(!EXPORTABLE_SETTING_KEYS
            .iter()
            .any(|key| key.starts_with("ui.template_picker_recent.")));
        assert!(!EXPORTABLE_SETTING_KEYS
            .iter()
            .any(|key| key.contains("api_key") || key.contains("apiKey")));
    }

    #[test]
    fn configured_editor_settings_are_exportable_and_validate_paths() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"file.editor.path"));
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"folder.editor.path"));
        assert!(validate_import_setting("file.editor.path", "").is_ok());
        assert!(validate_import_setting("folder.editor.path", ".").is_ok());
        assert!(validate_import_setting("file.editor.path", "Z:\\missing\\editor.exe").is_err());
    }

    #[test]
    fn launcher_position_round_trips_and_rejects_garbage() {
        let parsed = parse_launcher_position("120,340").expect("parse valid position");
        assert_eq!(parsed.x, 120);
        assert_eq!(parsed.y, 340);

        // Negative coordinates (multi-monitor setups extend left/up) parse fine.
        let negative = parse_launcher_position("-1920,-50").expect("parse negative position");
        assert_eq!(negative.x, -1920);
        assert_eq!(negative.y, -50);

        // Whitespace around the comma is tolerated.
        assert!(parse_launcher_position(" 10 , 20 ").is_some());

        // Malformed values fall back to None so the default placement kicks in.
        assert!(parse_launcher_position("").is_none());
        assert!(parse_launcher_position("120").is_none());
        assert!(parse_launcher_position("a,b").is_none());
        assert!(parse_launcher_position("1,2,3").is_none());
    }

    #[test]
    fn slash_board_scope_settings_are_exportable_and_normalized() {
        assert!(EXPORTABLE_SETTING_KEYS.contains(&"slash.board.scopes"));

        let normalized = validate_import_setting(
            "slash.board.scopes",
            r#"[
                {"id":"web","visible":false},
                {"id":"unknown","visible":true},
                {"id":"web","visible":true},
                {"id":"all","visible":true}
            ]"#,
        )
        .expect("normalize slash board settings");

        assert!(
            normalized.starts_with(r#"[{"id":"web","visible":false},{"id":"all","visible":true}"#)
        );
        assert!(normalized.contains(r#""id":"run""#));
        assert!(!normalized.contains("unknown"));
    }

    #[test]
    fn slash_board_scope_settings_fall_back_when_invalid_or_all_hidden() {
        assert_eq!(
            validate_import_setting("slash.board.scopes", "not-json").unwrap(),
            DEFAULT_SLASH_BOARD_SCOPE_SETTINGS
        );

        assert_eq!(
            validate_import_setting(
                "slash.board.scopes",
                r#"[
                    {"id":"all","visible":false},
                    {"id":"run","visible":false},
                    {"id":"text","visible":false},
                    {"id":"web","visible":false},
                    {"id":"tools","visible":false},
                    {"id":"recent","visible":false},
                    {"id":"open","visible":false},
                    {"id":"system","visible":false}
                ]"#,
            )
            .unwrap(),
            DEFAULT_SLASH_BOARD_SCOPE_SETTINGS
        );
    }

    #[test]
    fn everything_options_change_search_cache_key() {
        let sources = default_enabled_sources();
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };
        let default_key = search_cache_key(
            "easy",
            &sources,
            &weights,
            &EverythingSearchOptions::default(),
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );
        let full_path_key = search_cache_key(
            "easy",
            &sources,
            &weights,
            &EverythingSearchOptions {
                full_path: true,
                search_content: false,
            },
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );

        assert_ne!(default_key, full_path_key);
    }

    #[test]
    fn search_request_tracker_keeps_newest_request_current() {
        let tracker = Arc::new(AtomicU64::new(0));

        let first = register_search_request(&tracker, Some(1));
        assert_eq!(first, 1);
        assert!(is_current_search_request(&tracker, first));

        let second = register_search_request(&tracker, Some(2));
        assert_eq!(second, 2);
        assert!(!is_current_search_request(&tracker, first));
        assert!(is_current_search_request(&tracker, second));

        let late_first = register_search_request(&tracker, Some(1));
        assert_eq!(late_first, 1);
        assert_eq!(tracker.load(Ordering::Relaxed), 2);
        assert!(!is_current_search_request(&tracker, late_first));
    }

    #[test]
    fn selection_query_normalization_collapses_case_and_spacing() {
        assert_eq!(normalize_selection_query("  Code   Editor "), "code editor");
    }

    #[test]
    fn todo_reminder_runtime_dedupes_and_advances_queue() {
        let mut state = TodoReminderRuntimeState::default();
        let now = parse_utc_time("2026-06-02T00:00:00.000Z").expect("parse now");
        let todo = Todo {
            id: "todo:one".into(),
            text: "one".into(),
            source_app: None,
            remind_at: "2026-06-01T23:00:00.000Z".into(),
            status: "pending".into(),
            last_notified_at: None,
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        };

        assert_eq!(state.enqueue_due(vec![todo.clone()], now), 1);
        assert_eq!(state.enqueue_due(vec![todo], now), 0);
        let current = state.promote_next().expect("promote first");
        assert_eq!(current.todo.id, "todo:one");
        assert!(current.overdue);
        assert!(state.finish("todo:one"));
        assert!(state.promote_next().is_none());
    }

    #[test]
    fn search_cache_key_changes_when_local_search_inputs_change() {
        let source_settings = SearchSourceSettings {
            apps: true,
            files: true,
            calculator: true,
            system: true,
            ai: true,
            phrase: true,
            web_search: true,
            tools: true,
        };
        let sources = enabled_sources_from_settings(&source_settings);
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };
        let recent_scores = HashMap::from([("app:one".into(), 0.2)]);
        let changed_recent_scores = HashMap::from([("app:one".into(), 0.5)]);
        let query_selection_scores = HashMap::from([("app:two".into(), 0.35)]);

        let first = search_cache_key(
            "Code",
            &sources,
            &weights,
            &EverythingSearchOptions::default(),
            &recent_scores,
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );
        let second = search_cache_key(
            "Code",
            &sources,
            &weights,
            &EverythingSearchOptions::default(),
            &changed_recent_scores,
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );

        assert_ne!(first, second);
        assert_eq!(
            first,
            search_cache_key(
                " code ",
                &sources,
                &weights,
                &EverythingSearchOptions::default(),
                &recent_scores,
                &HashMap::new(),
                &HashMap::new(),
                &[],
                &[],
                &[],
                &[],
                &[]
            )
        );
        assert_ne!(
            first,
            search_cache_key(
                "Code",
                &sources,
                &weights,
                &EverythingSearchOptions::default(),
                &recent_scores,
                &query_selection_scores,
                &HashMap::new(),
                &[],
                &[],
                &[],
                &[],
                &[]
            )
        );
    }

    #[test]
    fn search_cache_key_changes_when_action_keyword_filters_sources() {
        let source_settings = SearchSourceSettings {
            apps: true,
            files: true,
            calculator: true,
            system: true,
            ai: true,
            phrase: true,
            web_search: true,
            tools: true,
        };
        let all_sources = enabled_sources_from_settings(&source_settings);
        let app_sources = std::collections::HashSet::from([SearchSource::Apps]);
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };

        let all_key = search_cache_key(
            "code",
            &all_sources,
            &weights,
            &EverythingSearchOptions::default(),
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );
        let app_key = search_cache_key(
            "code",
            &app_sources,
            &weights,
            &EverythingSearchOptions::default(),
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );

        assert_ne!(all_key, app_key);
    }

    // 锁定 0.2.4 验收标准：改自定义命令/短语/网页模板/隐藏规则/别名后，cache_key 必须变化，
    // 下一次搜索才会立即反映新配置而非返回 TTL 内旧结果。任何「简化 cache_key 输入集合」
    // 的回退都会让这些断言失败。
    #[test]
    fn search_cache_key_changes_when_config_lists_change() {
        let sources = default_enabled_sources();
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };
        let options = EverythingSearchOptions::default();
        let empty = HashMap::new();

        let key = |aliases: &[ResultAlias],
                   commands: &[CustomCommand],
                   phrases: &[Phrase],
                   templates: &[WebSearchTemplate],
                   rules: &[ExclusionRule]| {
            search_cache_key(
                "code", &sources, &weights, &options, &empty, &empty, &empty, aliases, commands,
                phrases, templates, rules,
            )
        };

        let baseline = key(&[], &[], &[], &[], &[]);

        let alias = vec![ResultAlias {
            alias: "ide".into(),
            normalized_alias: "ide".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Visual Studio Code".into(),
            target: r"C:\Apps\Code.exe".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];
        let command = vec![CustomCommand {
            id: "custom-command:docs".into(),
            name: "Docs".into(),
            command_type: "url".into(),
            target: "https://example.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];
        let phrase = vec![Phrase {
            id: "phrase:greeting".into(),
            title: "Greeting".into(),
            text: "Hello".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
            use_count: 0,
        }];
        let template = vec![WebSearchTemplate {
            id: "web-search:rs".into(),
            keyword: "rs".into(),
            name: "Rust".into(),
            url_template: "https://example.com/?q={query}".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];
        let rule = vec![ExclusionRule {
            id: "exclusion-rule:id:appnotepad".into(),
            match_type: "id".into(),
            pattern: "app:notepad".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];

        assert_ne!(baseline, key(&alias, &[], &[], &[], &[]));
        assert_ne!(baseline, key(&[], &command, &[], &[], &[]));
        assert_ne!(baseline, key(&[], &[], &phrase, &[], &[]));
        assert_ne!(baseline, key(&[], &[], &[], &template, &[]));
        assert_ne!(baseline, key(&[], &[], &[], &[], &rule));

        // 同一条命令 updated_at 变化也要改 key（编辑 target 后立即反映）。
        let mut edited_command = command.clone();
        edited_command[0].updated_at = "2026-06-02T00:00:00.000Z".into();
        assert_ne!(
            key(&[], &command, &[], &[], &[]),
            key(&[], &edited_command, &[], &[], &[])
        );
    }

    #[test]
    fn v2_regression_config_export_shape_includes_v2_collections_and_weights() {
        let mut settings = HashMap::new();
        settings.insert(
            "ai.prompt.custom_templates".into(),
            r#"[{"id":"custom-a","label":"解释模板","prompt":"请解释这段文本"}]"#.into(),
        );
        settings.insert("search.weight.apps".into(), "1.50".into());
        settings.insert("search.source.phrase".into(), "true".into());

        let export = ConfigExport {
            version: 1,
            product: "Easy Launcher".into(),
            exported_at: "2026-06-01".into(),
            settings,
            custom_commands: vec![CustomCommand {
                id: "custom-command:docs".into(),
                name: "Docs".into(),
                command_type: "url".into(),
                target: "https://example.com".into(),
                shell: None,
                keep_window: None,
                execution_policy: None,
                created_at: "2026-06-01T00:00:00.000Z".into(),
                updated_at: "2026-06-01T00:00:00.000Z".into(),
            }],
            phrases: vec![Phrase {
                id: "phrase:greeting".into(),
                title: "Greeting".into(),
                text: "Hello there".into(),
                created_at: "2026-06-01T00:00:00.000Z".into(),
                updated_at: "2026-06-01T00:00:00.000Z".into(),
                use_count: 0,
            }],
            web_search_templates: vec![WebSearchTemplate {
                id: "web-search:gh".into(),
                keyword: "gh".into(),
                name: "GitHub".into(),
                url_template: "https://github.com/search?q={query}".into(),
                created_at: "2026-06-01T00:00:00.000Z".into(),
                updated_at: "2026-06-01T00:00:00.000Z".into(),
            }],
            exclusion_rules: vec![ExclusionRule {
                id: "exclusion-rule:id:appnotepad".into(),
                match_type: "id".into(),
                pattern: "app:notepad".into(),
                created_at: "2026-06-01T00:00:00.000Z".into(),
                updated_at: "2026-06-01T00:00:00.000Z".into(),
            }],
        };

        let json = serde_json::to_string(&export).expect("serialize export");

        assert!(json.contains("customCommands"));
        assert!(json.contains("phrases"));
        assert!(json.contains("webSearchTemplates"));
        assert!(json.contains("exclusionRules"));
        assert!(json.contains("ai.prompt.custom_templates"));
        assert!(json.contains("https://github.com/search?q={query}"));
        assert!(json.contains("search.weight.apps"));
        assert!(!json.contains("selectionMarks"));
        assert!(!json.contains("todos"));
        assert!(!json.contains("ai.api_key"));
    }
}
