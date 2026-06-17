//! 快捷键标签的纯解析/规范化助手。从 `lib.rs` 抽出，不依赖 Tauri 运行时状态，
//! 便于单测。`apply_*` 这类需要 `app.global_shortcut()` 与状态存储的注册逻辑仍留在
//! `lib.rs`，因为它们与运行时耦合、不是纯函数。

use tauri_plugin_global_shortcut::Shortcut;

/// 把用户输入的快捷键标签解析成插件的 [`Shortcut`]，先规范化再解析。
pub fn parse_shortcut_label(shortcut: &str) -> Result<Shortcut, String> {
    normalize_shortcut_label(shortcut)?
        .parse::<Shortcut>()
        .map_err(|error| format!("快捷键格式无效：{error}"))
}

/// 规范化快捷键标签：统一修饰键大小写/别名（ctrl→Ctrl、win→Super 等），
/// 校验至少一个按键；除白名单功能键外，需要一个修饰键，返回 `Ctrl+Alt+K`
/// 这样的规范字符串。
pub fn normalize_shortcut_label(shortcut: &str) -> Result<String, String> {
    let parts = shortcut_label_parts(shortcut, false);
    match normalize_shortcut_parts(&parts) {
        Ok(normalized) => Ok(normalized),
        Err(error) if shortcut.contains('-') => {
            normalize_shortcut_parts(&shortcut_label_parts(shortcut, true)).map_err(|_| error)
        }
        Err(error) => Err(error),
    }
}

fn shortcut_label_parts(shortcut: &str, split_hyphen: bool) -> Vec<String> {
    shortcut
        .split(|character: char| {
            matches!(character, '+' | '＋' | ',' | '，' | '、')
                || character.is_whitespace()
                || (split_hyphen && character == '-')
        })
        .map(|part| part.trim().to_string())
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
}

fn normalize_shortcut_parts(parts: &[String]) -> Result<String, String> {
    if parts.is_empty() {
        return Err("快捷键不能为空，例如 Alt+1".into());
    }

    let mut normalized = Vec::new();
    let mut has_modifier = false;
    let mut has_key = false;
    for part in parts {
        let lower_part = part.to_lowercase();
        let is_modifier = matches!(
            lower_part.as_str(),
            "ctrl" | "control" | "alt" | "option" | "shift" | "super" | "win" | "cmd" | "command"
        );
        let token = match lower_part.as_str() {
            "ctrl" | "control" => {
                has_modifier = true;
                "Ctrl".to_string()
            }
            "alt" | "option" => {
                has_modifier = true;
                "Alt".to_string()
            }
            "shift" => {
                has_modifier = true;
                "Shift".to_string()
            }
            "super" | "win" | "cmd" | "command" => {
                has_modifier = true;
                "Super".to_string()
            }
            "space" => "Space".to_string(),
            "printscreen" | "print_screen" | "print-screen" => "PrintScreen".to_string(),
            "scrolllock" | "scroll_lock" | "scroll-lock" => "ScrollLock".to_string(),
            key if key.chars().count() == 1 => key.to_uppercase(),
            key if key.starts_with('f') && key[1..].parse::<u8>().is_ok() => key.to_uppercase(),
            key => {
                let mut chars = key.chars();
                match chars.next() {
                    Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                    None => String::new(),
                }
            }
        };
        if !is_modifier {
            has_key = true;
        }
        normalized.push(token);
    }

    if !has_key {
        return Err("快捷键需要包含一个非修饰键".into());
    }

    if !has_modifier && !is_allowed_single_key(&normalized) {
        return Err("除 F1-F24、PrintScreen、Pause、Insert、ScrollLock 外，单键快捷键需要搭配 Ctrl、Alt、Shift 或 Win".into());
    }

    Ok(normalized.join("+"))
}

fn is_allowed_single_key(parts: &[String]) -> bool {
    if parts.len() != 1 {
        return false;
    }

    let key = parts[0].as_str();
    matches!(key, "PrintScreen" | "Pause" | "Insert" | "ScrollLock")
        || key
            .strip_prefix('F')
            .and_then(|value| value.parse::<u8>().ok())
            .is_some_and(|number| (1..=24).contains(&number))
}

/// 用于展示的快捷键标签：能规范化就用规范化结果，否则回退到 trim 后的原文。
pub fn shortcut_display(shortcut: &str) -> String {
    normalize_shortcut_label(shortcut).unwrap_or_else(|_| shortcut.trim().to_string())
}

/// 判断已注册的 [`Shortcut`] 是否与某个标签等价（标签解析失败时视为不匹配）。
pub fn shortcut_matches_label(shortcut: &Shortcut, label: &str) -> bool {
    parse_shortcut_label(label)
        .map(|configured| configured == *shortcut)
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_modifier_aliases_and_case() {
        assert_eq!(normalize_shortcut_label("control+k").unwrap(), "Ctrl+K");
        assert_eq!(
            normalize_shortcut_label("WIN+space").unwrap(),
            "Super+Space"
        );
        assert_eq!(normalize_shortcut_label("alt+ f2 ").unwrap(), "Alt+F2");
        assert_eq!(
            normalize_shortcut_label("ctrl+shift+a").unwrap(),
            "Ctrl+Shift+A"
        );
    }

    #[test]
    fn normalizes_legacy_separators_without_writing_original_form() {
        assert_eq!(
            normalize_shortcut_label("Ctrl，Alt，K").unwrap(),
            "Ctrl+Alt+K"
        );
        assert_eq!(
            normalize_shortcut_label("Ctrl Alt K").unwrap(),
            "Ctrl+Alt+K"
        );
        assert_eq!(
            normalize_shortcut_label("Ctrl-Alt-K").unwrap(),
            "Ctrl+Alt+K"
        );
        assert_eq!(normalize_shortcut_label("Alt＋1").unwrap(), "Alt+1");
    }

    #[test]
    fn rejects_labels_without_modifier_or_key() {
        assert!(normalize_shortcut_label("a").is_err());
        assert!(normalize_shortcut_label("k+1").is_err());
        assert!(normalize_shortcut_label("").is_err());
        assert!(normalize_shortcut_label("Ctrl+Alt").is_err());
    }

    #[test]
    fn allows_single_key_whitelist() {
        assert_eq!(normalize_shortcut_label("f12").unwrap(), "F12");
        assert_eq!(
            normalize_shortcut_label("printscreen").unwrap(),
            "PrintScreen"
        );
        assert_eq!(normalize_shortcut_label("pause").unwrap(), "Pause");
        assert_eq!(normalize_shortcut_label("insert").unwrap(), "Insert");
        assert_eq!(
            normalize_shortcut_label("scrolllock").unwrap(),
            "ScrollLock"
        );
        assert!(normalize_shortcut_label("f25").is_err());
    }

    #[test]
    fn parse_shortcut_label_roundtrips_to_shortcut() {
        let parsed = parse_shortcut_label("alt+1").expect("parse alt+1");
        assert!(shortcut_matches_label(&parsed, "Alt+1"));
        assert!(!shortcut_matches_label(&parsed, "Alt+2"));
    }

    #[test]
    fn shortcut_display_falls_back_to_trimmed_input() {
        assert_eq!(shortcut_display("ctrl+k"), "Ctrl+K");
        assert_eq!(shortcut_display("not a shortcut"), "not a shortcut");
    }
}
