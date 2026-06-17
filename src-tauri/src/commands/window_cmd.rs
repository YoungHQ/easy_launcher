// Window management commands
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::{
    capture_selected_text, hide_window_to_tray, publish_selection_capture, restore_settings_window,
    set_settings_panel_open, settings_panel_is_open, show_ai_panel, show_main_window,
    store_launcher_position, LauncherWindowPositionStore, SelectionCaptureStore,
    SettingsOpenedEvent, SETTINGS_OPENED_EVENT,
};
use tauri::{AppHandle, Emitter, Manager, State};

// ============================================================================
// Main Window Operations
// ============================================================================

#[tauri::command]
pub fn show_search_window(app: AppHandle) {
    set_settings_panel_open(&app, false);
    show_main_window(&app);
}

#[tauri::command]
pub fn hide_main_window(app: AppHandle) {
    if settings_panel_is_open(&app) {
        return;
    }
    if let Some(window) = app.get_webview_window("main") {
        hide_window_to_tray(&window);
    }
}

// ============================================================================
// Settings Window Operations
// ============================================================================

#[tauri::command]
pub fn show_settings_window(
    app: AppHandle,
    launcher_position: State<'_, LauncherWindowPositionStore>,
) {
    set_settings_panel_open(&app, true);
    if let Some(window) = app.get_webview_window("main") {
        store_launcher_position(&window, launcher_position.inner());
        restore_settings_window(&window);
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
pub fn show_ai_settings_window(
    app: AppHandle,
    launcher_position: State<'_, LauncherWindowPositionStore>,
) {
    show_settings_window(app.clone(), launcher_position);
    let _ = app.emit(
        SETTINGS_OPENED_EVENT,
        SettingsOpenedEvent {
            section: "ai".into(),
            ai_tab: Some("providers".into()),
        },
    );
}

// ============================================================================
// Selection Window Operations
// ============================================================================

#[tauri::command]
pub fn show_selection_assistant(
    app: AppHandle,
    selection_capture: State<'_, SelectionCaptureStore>,
) {
    let result = capture_selected_text();
    publish_selection_capture(&app, selection_capture.inner(), None, result);
}

#[tauri::command]
pub fn hide_selection_window(app: AppHandle) {
    if let Some(window) = app.get_webview_window("selection") {
        let _ = window.hide();
    }
}

// ============================================================================
// AI Window Operations
// ============================================================================

#[tauri::command]
pub fn show_ai_window(app: AppHandle) {
    set_settings_panel_open(&app, false);
    show_ai_panel(&app);
}
