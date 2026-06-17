// Shortcut management commands
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::{
    apply_ai_shortcut, apply_launcher_shortcut, restore_recording_shortcut,
    unregister_recording_shortcut, AiShortcutStatusStore, ShortcutStatus, ShortcutStatusStore,
    StorageState, AI_SHORTCUT_LABEL, LAUNCHER_SHORTCUT_LABEL,
};
use tauri::{AppHandle, State};

#[cfg(windows)]
use crate::SHORTCUT_RECORDING_APP_HANDLE;

#[cfg(windows)]
fn set_shortcut_recording_app_handle(handle: Option<AppHandle>) -> Result<(), String> {
    SHORTCUT_RECORDING_APP_HANDLE
        .lock()
        .map(|mut recording_handle| {
            *recording_handle = handle;
        })
        .map_err(|_| "无法更新快捷键录制状态".to_string())
}

#[cfg(not(windows))]
fn set_shortcut_recording_app_handle(_handle: Option<AppHandle>) -> Result<(), String> {
    Ok(())
}

// ============================================================================
// Shortcut Status
// ============================================================================

#[tauri::command]
pub fn launcher_shortcut_status(shortcut_status: State<'_, ShortcutStatusStore>) -> ShortcutStatus {
    shortcut_status
        .lock()
        .map(|status| status.clone())
        .unwrap_or_else(|_| ShortcutStatus {
            shortcut: LAUNCHER_SHORTCUT_LABEL.into(),
            registered: false,
            message: "无法读取快捷键状态".into(),
        })
}

#[tauri::command]
pub fn ai_shortcut_status(shortcut_status: State<'_, AiShortcutStatusStore>) -> ShortcutStatus {
    shortcut_status
        .0
        .lock()
        .map(|status| status.clone())
        .unwrap_or_else(|_| ShortcutStatus {
            shortcut: AI_SHORTCUT_LABEL.into(),
            registered: false,
            message: "无法读取 AI 快捷键状态".into(),
        })
}

// ============================================================================
// Shortcut Setting
// ============================================================================

#[tauri::command]
pub fn set_launcher_shortcut(
    shortcut: String,
    app: AppHandle,
    storage: State<'_, StorageState>,
    shortcut_status: State<'_, ShortcutStatusStore>,
) -> Result<ShortcutStatus, String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法写入快捷键设置".to_string())?;

    apply_launcher_shortcut(&app, &storage, shortcut_status.inner(), &shortcut)
}

#[tauri::command]
pub fn set_ai_shortcut(
    shortcut: String,
    app: AppHandle,
    storage: State<'_, StorageState>,
    shortcut_status: State<'_, AiShortcutStatusStore>,
) -> Result<ShortcutStatus, String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法写入 AI 快捷键设置".to_string())?;

    apply_ai_shortcut(&app, &storage, &shortcut_status.0, &shortcut)
}

// ============================================================================
// Shortcut Recording
// ============================================================================

#[tauri::command]
pub fn begin_shortcut_recording(
    target: String,
    app: AppHandle,
    launcher_shortcut_status: State<'_, ShortcutStatusStore>,
    ai_shortcut_status: State<'_, AiShortcutStatusStore>,
) -> Result<(), String> {
    let unregister_result = match target.as_str() {
        "launcher" => unregister_recording_shortcut(&app, launcher_shortcut_status.inner()),
        "ai" => unregister_recording_shortcut(&app, &ai_shortcut_status.0),
        _ => Err("未知快捷键录制目标".into()),
    };

    if let Err(error) = unregister_result {
        let _ = set_shortcut_recording_app_handle(None);
        return Err(error);
    }

    if let Err(error) = set_shortcut_recording_app_handle(Some(app.clone())) {
        let _ = match target.as_str() {
            "launcher" => restore_recording_shortcut(&app, launcher_shortcut_status.inner()),
            "ai" => restore_recording_shortcut(&app, &ai_shortcut_status.0),
            _ => Ok(()),
        };
        return Err(error);
    }

    Ok(())
}

#[tauri::command]
pub fn finish_shortcut_recording(
    target: String,
    app: AppHandle,
    launcher_shortcut_status: State<'_, ShortcutStatusStore>,
    ai_shortcut_status: State<'_, AiShortcutStatusStore>,
) -> Result<(), String> {
    let _ = set_shortcut_recording_app_handle(None);

    match target.as_str() {
        "launcher" => restore_recording_shortcut(&app, launcher_shortcut_status.inner()),
        "ai" => restore_recording_shortcut(&app, &ai_shortcut_status.0),
        _ => Err("未知快捷键录制目标".into()),
    }
}
