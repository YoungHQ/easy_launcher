//! Slash board 作用域设置的规范化。从 `lib.rs` 抽出：纯数据 + 纯函数，无运行时
//! 耦合，便于单测。校验入口（`validate_import_setting`/`validate_setting_value`）仍在
//! `lib.rs`，通过 `use slash_board::*` 调用这里。

use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// 全部 slash board 作用域默认全可见的规范 JSON，作为非法/全隐藏输入的兜底值。
pub const DEFAULT_SLASH_BOARD_SCOPE_SETTINGS: &str = r#"[{"id":"all","visible":true},{"id":"run","visible":true},{"id":"text","visible":true},{"id":"web","visible":true},{"id":"tools","visible":true},{"id":"recent","visible":true},{"id":"open","visible":true},{"id":"system","visible":true}]"#;

/// 已知作用域 id，顺序即默认展示顺序。
pub const SLASH_BOARD_SCOPE_IDS: [&str; 8] = [
    "all", "run", "text", "web", "tools", "recent", "open", "system",
];

#[derive(Deserialize, Serialize)]
struct SlashBoardScopeSetting {
    id: String,
    #[serde(default = "default_true")]
    visible: bool,
}

fn default_true() -> bool {
    true
}

/// 规范化用户/导入的作用域设置 JSON：丢弃未知 id、去重、按已知顺序补齐缺失项（默认可见），
/// 非法 JSON 或全部隐藏时回退到 [`DEFAULT_SLASH_BOARD_SCOPE_SETTINGS`]。
pub fn normalize_slash_board_scope_settings(value: &str) -> String {
    let Ok(settings) = serde_json::from_str::<Vec<SlashBoardScopeSetting>>(value.trim()) else {
        return DEFAULT_SLASH_BOARD_SCOPE_SETTINGS.into();
    };

    let known_ids = SLASH_BOARD_SCOPE_IDS
        .iter()
        .copied()
        .collect::<HashSet<_>>();
    let mut seen_ids = HashSet::new();
    let mut normalized = Vec::new();

    for setting in settings {
        if !known_ids.contains(setting.id.as_str()) || !seen_ids.insert(setting.id.clone()) {
            continue;
        }
        normalized.push(SlashBoardScopeSetting {
            id: setting.id,
            visible: setting.visible,
        });
    }

    for id in SLASH_BOARD_SCOPE_IDS {
        if seen_ids.insert(id.to_string()) {
            normalized.push(SlashBoardScopeSetting {
                id: id.into(),
                visible: true,
            });
        }
    }

    if normalized.iter().all(|setting| !setting.visible) {
        return DEFAULT_SLASH_BOARD_SCOPE_SETTINGS.into();
    }

    serde_json::to_string(&normalized).unwrap_or_else(|_| DEFAULT_SLASH_BOARD_SCOPE_SETTINGS.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_drops_unknown_ids_and_appends_missing_known_ids() {
        let normalized = normalize_slash_board_scope_settings(
            r#"[{"id":"web","visible":false},{"id":"unknown","visible":true}]"#,
        );

        assert!(normalized.contains("\"id\":\"web\""));
        assert!(normalized.contains("\"visible\":false"));
        assert!(!normalized.contains("unknown"));
        assert!(normalized.contains("\"id\":\"all\""));
    }

    #[test]
    fn normalize_falls_back_on_invalid_or_all_hidden() {
        let all_hidden = SLASH_BOARD_SCOPE_IDS
            .iter()
            .map(|id| format!(r#"{{"id":"{id}","visible":false}}"#))
            .collect::<Vec<_>>()
            .join(",");

        assert_eq!(
            normalize_slash_board_scope_settings("not-json"),
            DEFAULT_SLASH_BOARD_SCOPE_SETTINGS
        );
        assert_eq!(
            normalize_slash_board_scope_settings(&format!("[{all_hidden}]")),
            DEFAULT_SLASH_BOARD_SCOPE_SETTINGS
        );
    }

    #[test]
    fn default_constant_lists_every_scope_id() {
        for id in SLASH_BOARD_SCOPE_IDS {
            assert!(DEFAULT_SLASH_BOARD_SCOPE_SETTINGS.contains(&format!("\"id\":\"{id}\"")));
        }
    }
}
