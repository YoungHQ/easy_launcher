use super::{ActionKind, ResultKind, SearchContext, SearchResult};
use crate::storage::{CustomCommand, Phrase, SelectionMark, Todo};
use crate::tools::ToolAction;
use chrono::{DateTime, Local, SecondsFormat, Utc};

#[allow(dead_code)]
fn first_line(text: &str) -> String {
    let line = text
        .lines()
        .find(|line| !line.trim().is_empty())
        .unwrap_or(text)
        .trim();

    if line.chars().count() <= 48 {
        line.to_string()
    } else {
        let mut shortened: String = line.chars().take(48).collect();
        shortened.push_str("...");
        shortened
    }
}

pub(super) fn custom_command_result(
    command: &CustomCommand,
    context: &SearchContext<'_>,
) -> SearchResult {
    let recent_score = context
        .recent_scores
        .and_then(|scores| scores.get(&command.id))
        .copied()
        .unwrap_or(0.0);

    SearchResult {
        id: command.id.clone(),
        title: command.name.clone(),
        subtitle: command.target.clone(),
        kind: ResultKind::Command,
        action: ActionKind::RunCommand,
        source: format!("自定义命令 · {}", command.command_type),
        score: 0.56 + recent_score,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

pub(super) fn phrase_result(phrase: &Phrase) -> SearchResult {
    SearchResult {
        id: phrase.id.clone(),
        title: phrase.title.clone(),
        subtitle: phrase.text.clone(),
        kind: ResultKind::Command,
        action: ActionKind::CopyText,
        source: "快捷短语".into(),
        score: 0.57 + (phrase.use_count.min(10) as f32 * 0.01),
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

pub(super) fn selection_mark_result(mark: &SelectionMark, recency_rank: usize) -> SearchResult {
    SearchResult {
        id: mark.id.clone(),
        title: preview_text_line(&mark.text, 72),
        subtitle: mark.text.clone(),
        kind: ResultKind::Command,
        action: ActionKind::CopyText,
        source: "划词记录".into(),
        score: 0.57
            + (mark.use_count.min(10) as f32 * 0.0002)
            + (recency_rank.min(500) as f32 * 0.00001),
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum TodoQuickEntryMode {
    Pending,
    Done,
    All,
    Overdue,
}

pub(super) fn parse_todo_quick_entry_query(query: &str) -> (TodoQuickEntryMode, &str) {
    let trimmed = query.trim();
    let mut parts = trimmed.splitn(2, char::is_whitespace);
    let first = parts.next().unwrap_or_default().to_ascii_lowercase();
    let rest = parts.next().unwrap_or_default().trim();

    match first.as_str() {
        "all" => (TodoQuickEntryMode::All, rest),
        "done" => (TodoQuickEntryMode::Done, rest),
        "overdue" => (TodoQuickEntryMode::Overdue, rest),
        _ => (TodoQuickEntryMode::Pending, trimmed),
    }
}

pub(super) fn todo_matches_quick_entry_mode(
    todo: &Todo,
    mode: TodoQuickEntryMode,
    now: &str,
) -> bool {
    match mode {
        TodoQuickEntryMode::Pending => todo.status == "pending",
        TodoQuickEntryMode::Done => todo.status == "done",
        TodoQuickEntryMode::All => true,
        TodoQuickEntryMode::Overdue => todo.status == "pending" && todo.remind_at.as_str() <= now,
    }
}

pub(super) fn todo_result(todo: &Todo, now: &str, recency_rank: usize) -> SearchResult {
    let overdue = todo.status == "pending" && todo.remind_at.as_str() <= now;
    let status = if todo.status == "done" {
        "完成"
    } else if overdue {
        "已过期"
    } else {
        "待办"
    };
    let source = todo
        .source_app
        .as_deref()
        .filter(|source| !source.trim().is_empty())
        .map(|source| format!(" · {source}"))
        .unwrap_or_default();
    let base_score = if overdue {
        0.68
    } else if todo.status == "pending" {
        0.62
    } else {
        0.48
    };

    SearchResult {
        id: todo.id.clone(),
        title: preview_text_line(&todo.text, 72),
        subtitle: format!(
            "{status} · {}{source}",
            format_todo_reminder_time(&todo.remind_at)
        ),
        kind: ResultKind::Command,
        action: ActionKind::RunCommand,
        source: "待办提醒".into(),
        score: base_score + (recency_rank.min(500) as f32 * 0.00001),
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

pub(super) fn current_utc_sort_time() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn format_todo_reminder_time(remind_at: &str) -> String {
    DateTime::parse_from_rfc3339(remind_at)
        .map(|value| {
            value
                .with_timezone(&Local)
                .format("%Y-%m-%d %H:%M")
                .to_string()
        })
        .unwrap_or_else(|_| remind_at.to_string())
}

fn preview_text_line(text: &str, limit: usize) -> String {
    let first_line = text
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .unwrap_or("")
        .replace('\t', " ");
    if first_line.chars().count() <= limit {
        return first_line;
    }

    let mut preview = first_line
        .chars()
        .take(limit.saturating_sub(1))
        .collect::<String>();
    preview.push('…');
    preview
}

pub(super) fn tool_result_to_search_result(result: crate::tools::ToolResult) -> SearchResult {
    let action = match result.action {
        ToolAction::Enter { .. } => ActionKind::RunCommand,
        ToolAction::Copy { .. } => ActionKind::CopyText,
    };
    let score = tool_result_score(&result.id);

    SearchResult {
        id: result.id,
        title: result.title,
        subtitle: result.subtitle,
        kind: ResultKind::Tool,
        action,
        source: "工具".into(),
        score,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

fn tool_result_score(id: &str) -> f32 {
    match id {
        "tool-entry:enc" => 0.96,
        "tool-entry:dec" => 0.95,
        "tool-entry:pwd" => 0.94,
        "tool-entry:time" => 0.93,
        _ => 0.92,
    }
}
