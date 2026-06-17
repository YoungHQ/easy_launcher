// Data management commands (Todos, Selection Marks, Pinned Results, Result Aliases)
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::{
    finish_todo_reminder, PinnedResult, PinnedResultInput, ResultAlias, ResultAliasInput,
    SelectionMark, SelectionMarkInput, SelectionMarkUpdateInput, StorageState, Todo, TodoInput,
    TodoReminderPayload, TodoReminderStore, TodoUpdateInput,
};
use tauri::{AppHandle, State};

// ============================================================================
// Selection Marks
// ============================================================================

#[tauri::command]
pub fn list_selection_marks(
    storage: State<'_, StorageState>,
) -> Result<Vec<SelectionMark>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取划词记录".to_string())?
        .list_selection_marks()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_selection_mark(
    input: SelectionMarkInput,
    storage: State<'_, StorageState>,
) -> Result<SelectionMark, String> {
    storage
        .lock()
        .map_err(|_| "无法保存划词记录".to_string())?
        .save_selection_mark(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_selection_mark(id: String, storage: State<'_, StorageState>) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除划词记录".to_string())?
        .delete_selection_mark(&id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn update_selection_mark(
    input: SelectionMarkUpdateInput,
    storage: State<'_, StorageState>,
) -> Result<SelectionMark, String> {
    storage
        .lock()
        .map_err(|_| "无法更新划词记录".to_string())?
        .update_selection_mark(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn clear_selection_marks(storage: State<'_, StorageState>) -> Result<usize, String> {
    storage
        .lock()
        .map_err(|_| "无法清空划词记录".to_string())?
        .clear_selection_marks()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_selection_mark_limit(
    limit: usize,
    storage: State<'_, StorageState>,
) -> Result<usize, String> {
    storage
        .lock()
        .map_err(|_| "无法保存划词记录上限".to_string())?
        .set_selection_mark_limit(limit)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Todos
// ============================================================================

#[tauri::command]
pub fn list_todos(
    status: Option<String>,
    query: Option<String>,
    storage: State<'_, StorageState>,
) -> Result<Vec<Todo>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取待办".to_string())?
        .list_todos(status.as_deref(), query.as_deref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_todo(input: TodoInput, storage: State<'_, StorageState>) -> Result<Todo, String> {
    storage
        .lock()
        .map_err(|_| "无法保存待办".to_string())?
        .save_todo(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn update_todo(
    input: TodoUpdateInput,
    app: AppHandle,
    storage: State<'_, StorageState>,
    reminders: State<'_, TodoReminderStore>,
) -> Result<Todo, String> {
    let updated = storage
        .lock()
        .map_err(|_| "无法更新待办".to_string())?
        .update_todo(input)
        .map_err(|error| error.to_string())?;
    finish_todo_reminder(&app, reminders.inner(), &updated.id, true);
    Ok(updated)
}

#[tauri::command]
pub fn complete_todo(
    id: String,
    app: AppHandle,
    storage: State<'_, StorageState>,
    reminders: State<'_, TodoReminderStore>,
) -> Result<Todo, String> {
    let todo = storage
        .lock()
        .map_err(|_| "无法完成待办".to_string())?
        .complete_todo(&id)
        .map_err(|error| error.to_string())?;
    finish_todo_reminder(&app, reminders.inner(), &id, true);
    Ok(todo)
}

#[tauri::command]
pub fn snooze_todo(
    id: String,
    minutes: i64,
    app: AppHandle,
    storage: State<'_, StorageState>,
    reminders: State<'_, TodoReminderStore>,
) -> Result<Todo, String> {
    let todo = storage
        .lock()
        .map_err(|_| "无法稍后提醒".to_string())?
        .snooze_todo(&id, minutes)
        .map_err(|error| error.to_string())?;
    finish_todo_reminder(&app, reminders.inner(), &id, true);
    Ok(todo)
}

#[tauri::command]
pub fn delete_todo(
    id: String,
    app: AppHandle,
    storage: State<'_, StorageState>,
    reminders: State<'_, TodoReminderStore>,
) -> Result<bool, String> {
    let deleted = storage
        .lock()
        .map_err(|_| "无法删除待办".to_string())?
        .delete_todo(&id)
        .map_err(|error| error.to_string())?;
    if deleted {
        finish_todo_reminder(&app, reminders.inner(), &id, true);
    }
    Ok(deleted)
}

#[tauri::command]
pub fn clear_completed_todos(storage: State<'_, StorageState>) -> Result<usize, String> {
    storage
        .lock()
        .map_err(|_| "无法清空已完成待办".to_string())?
        .clear_completed_todos()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_pending_todo_reminder(
    reminders: State<'_, TodoReminderStore>,
) -> Option<TodoReminderPayload> {
    reminders
        .lock()
        .ok()
        .and_then(|state| state.current.clone())
}

// ============================================================================
// Data Clearing
// ============================================================================

#[tauri::command]
pub fn clear_recent_items(storage: State<'_, StorageState>) -> Result<usize, String> {
    storage
        .lock()
        .map_err(|_| "无法清空最近使用记录".to_string())?
        .clear_recent_items()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn clear_query_selection_stats(storage: State<'_, StorageState>) -> Result<usize, String> {
    storage
        .lock()
        .map_err(|_| "无法清空查询词学习记录".to_string())?
        .clear_query_selection_stats()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn clear_ranking_learning(storage: State<'_, StorageState>) -> Result<usize, String> {
    storage
        .lock()
        .map_err(|_| "无法清空智能排序学习数据".to_string())?
        .clear_ranking_learning()
        .map_err(|error| error.to_string())
}

// ============================================================================
// Pinned Results
// ============================================================================

#[tauri::command]
pub fn list_pinned_results(storage: State<'_, StorageState>) -> Result<Vec<PinnedResult>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取固定结果".to_string())?
        .list_pinned_results()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_result_pinned(
    input: PinnedResultInput,
    pinned: bool,
    storage: State<'_, StorageState>,
) -> Result<Option<PinnedResult>, String> {
    storage
        .lock()
        .map_err(|_| "无法更新固定结果".to_string())?
        .set_result_pinned(input, pinned)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_pinned_result(
    result_id: String,
    storage: State<'_, StorageState>,
) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除固定结果".to_string())?
        .delete_pinned_result(&result_id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Result Aliases
// ============================================================================

#[tauri::command]
pub fn list_result_aliases(storage: State<'_, StorageState>) -> Result<Vec<ResultAlias>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取结果 Alias".to_string())?
        .list_result_aliases()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_result_alias(
    input: ResultAliasInput,
    storage: State<'_, StorageState>,
) -> Result<ResultAlias, String> {
    storage
        .lock()
        .map_err(|_| "无法保存结果 Alias".to_string())?
        .upsert_result_alias(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_result_alias(
    normalized_alias: String,
    storage: State<'_, StorageState>,
) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除结果 Alias".to_string())?
        .delete_result_alias(&normalized_alias)
        .map_err(|error| error.to_string())
}
