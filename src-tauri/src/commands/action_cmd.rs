// Selection capture and result execution commands
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::commands::search_cmd::normalize_selection_query;
use crate::search::{parse_action_keyword_query, SearchResult};
use crate::{
    capture_selected_text, hidden_command, launch_app, open_url, run_custom_command,
    write_text_clipboard, ActionKind, SelectionCaptureEvent, SelectionCaptureResult,
    SelectionCaptureStore, StorageState,
};
use std::path::Path;
use tauri::State;

// ============================================================================
// Selection Capture
// ============================================================================

#[tauri::command]
pub fn capture_selection() -> SelectionCaptureResult {
    capture_selected_text()
}

#[tauri::command]
pub fn get_pending_selection_capture(
    selection_capture: State<'_, SelectionCaptureStore>,
) -> Option<SelectionCaptureEvent> {
    selection_capture
        .lock()
        .ok()
        .and_then(|capture| capture.clone())
}

// ============================================================================
// Result Execution
// ============================================================================

#[tauri::command]
pub fn execute_result(
    result: SearchResult,
    query: Option<String>,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    let record_selection = || -> Result<(), String> {
        let Some(query) = query.as_deref() else {
            return Ok(());
        };
        let route = parse_action_keyword_query(query);
        let normalized_query = normalize_selection_query(&route.query);
        storage
            .lock()
            .map_err(|_| "无法记录查询选择".to_string())?
            .record_query_selection(&normalized_query, &result.id)
            .map_err(|error| error.to_string())?;
        Ok(())
    };

    match result.action {
        ActionKind::LaunchApp => {
            launch_app(&result.subtitle)?;
            record_selection()?;
            storage
                .lock()
                .map_err(|_| "无法记录最近使用".to_string())?
                .record_recent_item(&result.id, "app", &result.title, &result.subtitle)
                .map_err(|error| error.to_string())?;
            Ok(())
        }
        ActionKind::OpenFile => {
            launch_app(&result.subtitle)?;
            record_selection()?;
            storage
                .lock()
                .map_err(|_| "无法记录最近使用".to_string())?
                .record_recent_item(&result.id, "file", &result.title, &result.subtitle)
                .map_err(|error| error.to_string())?;
            Ok(())
        }
        ActionKind::CopyText => {
            write_text_clipboard(&result.subtitle, "复制文本失败")?;
            record_selection()?;
            if result.id.starts_with("phrase:") {
                storage
                    .lock()
                    .map_err(|_| "无法记录快捷短语使用".to_string())?
                    .mark_phrase_used(&result.id)
                    .map_err(|error| error.to_string())?;
            }
            if result.id.starts_with("mark:") {
                storage
                    .lock()
                    .map_err(|_| "无法记录划词记录使用".to_string())?
                    .mark_selection_mark_used(&result.id)
                    .map_err(|error| error.to_string())?;
            }
            Ok(())
        }
        ActionKind::RunCommand => {
            if result.id.starts_with("custom-command:") {
                // 回查 storage 取出完整 CustomCommand，按其 command_type + target 执行——
                // 不信任前端传入的 result.subtitle（可能被篡改或陈旧），只执行 storage 里
                // 真实保存的目标。找不到即视为命令不存在。锁在查询后立即释放，启动不持锁。
                let command = {
                    let storage = storage
                        .lock()
                        .map_err(|_| "无法读取自定义命令".to_string())?;
                    storage
                        .get_custom_command(&result.id)
                        .map_err(|error| error.to_string())?
                };
                let command = command.ok_or_else(|| "自定义命令不存在".to_string())?;
                run_custom_command(&command)?;
                record_selection()?;
                storage
                    .lock()
                    .map_err(|_| "无法记录自定义命令使用".to_string())?
                    .record_recent_item(
                        &result.id,
                        "custom-command",
                        &result.title,
                        &result.subtitle,
                    )
                    .map_err(|error| error.to_string())?;
            } else {
                crate::run_system_command(&result.subtitle)?;
                record_selection()?;
            }
            Ok(())
        }
        ActionKind::OpenUrl => {
            open_url(&result.subtitle)?;
            record_selection()?;
            storage
                .lock()
                .map_err(|_| "无法记录网页搜索使用".to_string())?
                .record_recent_item(&result.id, "web-search", &result.title, &result.subtitle)
                .map_err(|error| error.to_string())?;
            Ok(())
        }
        _ => Err("当前结果类型还不支持执行".into()),
    }
}

// ============================================================================
// Quick Actions
// ============================================================================

#[tauri::command]
pub fn set_quick_access(path: String, pinned: bool) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在，无法更新快速访问".into());
    }
    if !target.is_dir() {
        return Err("仅目录支持添加到或移除出快速访问".into());
    }

    let verb = if pinned { "pintohome" } else { "unpinfromhome" };
    hidden_command("powershell")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            "$shell = New-Object -ComObject Shell.Application; $folder = $shell.Namespace($args[0]); if ($null -eq $folder) { throw 'folder unavailable' }; $item = $folder.Self; if ($null -eq $item) { throw 'folder item unavailable' }; $item.InvokeVerb($args[1])",
            &path,
            verb,
        ])
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("快速访问更新失败：{error}"))
}

#[tauri::command]
pub fn copy_path(path: String) -> Result<(), String> {
    write_text_clipboard(&path, "复制路径失败")
}
