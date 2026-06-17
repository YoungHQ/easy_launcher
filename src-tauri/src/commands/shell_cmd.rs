// Shell operation commands (file/directory operations, opening, running, etc.)
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::process::hidden_command;
use crate::{parent_dir_target, reject_dangerous_deletion, StorageState};
use std::fs;
use std::path::Path;
use std::process::Command;
use tauri::State;

// ============================================================================
// Path Validation
// ============================================================================

#[tauri::command]
pub fn validate_path_input(path: String, accepts: Vec<String>) -> PathValidationStatus {
    crate::validate_path_input_inner(&path, &accepts)
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathValidationStatus {
    pub ok: bool,
    pub message: String,
}

// ============================================================================
// File/Directory Operations
// ============================================================================

#[tauri::command]
pub fn open_parent_dir(path: String) -> Result<(), String> {
    let parent = parent_dir_target(Path::new(&path))?;

    Command::new("explorer")
        .arg(parent)
        .spawn()
        .map_err(|error| format!("打开所在目录失败：{error}"))?;

    Ok(())
}

#[tauri::command]
pub fn reveal_path(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在，无法在资源管理器中选中".into());
    }

    Command::new("explorer")
        .arg(format!("/select,{}", target.display()))
        .spawn()
        .map_err(|error| format!("在资源管理器中选中失败：{error}"))?;

    Ok(())
}

#[tauri::command]
pub fn delete_path(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在，无法删除".into());
    }

    // 后台兜底：UI 已有二次确认，但这里再拦一道，避免任何调用方对盘符根、
    // 系统关键目录这类高 blast-radius 路径触发 remove_dir_all 递归删除。
    reject_dangerous_deletion(&path)?;

    if target.is_dir() {
        fs::remove_dir_all(target).map_err(|error| format!("删除目录失败：{error}"))?;
    } else {
        fs::remove_file(target).map_err(|error| format!("删除文件失败：{error}"))?;
    }

    Ok(())
}

#[tauri::command]
pub fn copy_file_to_clipboard(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在，无法复制文件本体".into());
    }

    hidden_command("powershell")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            "Set-Clipboard -LiteralPath $args[0]",
            &path,
        ])
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("复制文件本体失败：{error}"))
}

#[tauri::command]
pub fn open_with_dialog(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在，无法打开打开方式对话框".into());
    }

    Command::new("rundll32.exe")
        .arg("shell32.dll,OpenAs_RunDLL")
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("打开方式失败：{error}"))
}

#[tauri::command]
pub fn open_terminal_at_path(path: String) -> Result<(), String> {
    let directory = parent_dir_target(Path::new(&path))?;
    Command::new("wt")
        .arg("-d")
        .arg(&directory)
        .spawn()
        .or_else(|_| {
            Command::new("cmd")
                .arg("/K")
                .arg(format!("cd /d {}", directory.display()))
                .spawn()
        })
        .map(|_| ())
        .map_err(|error| format!("打开终端失败：{error}"))
}

#[tauri::command]
pub fn open_configured_editor(
    path: String,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("路径不存在，无法用配置编辑器打开".into());
    }

    let setting_key = if target.is_dir() {
        "folder.editor.path"
    } else {
        "file.editor.path"
    };
    let editor_path = storage
        .lock()
        .map_err(|_| "无法读取编辑器设置".to_string())?
        .get_setting(setting_key)
        .map_err(|error| error.to_string())?
        .unwrap_or_default();
    let editor_path = editor_path.trim();
    if editor_path.is_empty() {
        return Err("尚未配置对应编辑器路径".into());
    }
    if !Path::new(editor_path).exists() {
        return Err("配置的编辑器路径不存在".into());
    }

    Command::new(editor_path)
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("配置编辑器打开失败：{error}"))
}

// ============================================================================
// Shortcut Operations
// ============================================================================

#[tauri::command]
pub fn open_shortcut_target_parent(path: String) -> Result<(), String> {
    if !path.to_lowercase().ends_with(".lnk") {
        return Err("仅 .lnk 快捷方式支持打开目标所在目录".into());
    }

    crate::open_shortcut_target_parent_inner(&path)
}

// ============================================================================
// Run As Operations
// ============================================================================

#[tauri::command]
pub fn run_app_as_different_user(path: String, username: String) -> Result<(), String> {
    let username = username.trim();
    if username.is_empty() {
        return Err("用户名不能为空".into());
    }

    Command::new("runas")
        .arg(format!("/user:{username}"))
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("以其他用户运行失败：{error}"))
}

#[tauri::command]
pub fn run_app_as_admin(path: String) -> Result<(), String> {
    crate::run_path_as_admin(&path)
}

// ============================================================================
// Native Context Menu
// Note: show_native_context_menu remains in lib.rs due to complex Windows COM API usage
// ============================================================================
