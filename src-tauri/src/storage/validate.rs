use super::*;

pub(super) fn validate_custom_command_fields(
    name: &str,
    command_type: &str,
    target: &str,
) -> Result<(), String> {
    if name.is_empty() {
        return Err("自定义命令名称不能为空".into());
    }
    if target.is_empty() {
        return Err("自定义命令目标不能为空".into());
    }
    if !matches!(command_type, "url" | "file" | "program" | "script") {
        return Err("自定义命令类型只能是 url、file、program 或 script".into());
    }
    if target.contains(WEB_SEARCH_QUERY_PLACEHOLDER) {
        return Err("自定义命令不支持 {query}，请使用网页搜索模板".into());
    }

    // 纵深防御（第二层）：根防线是启动链路已改为参数化原生调用、不经 cmd 解释，
    // 这里在校验层再按类型收口 target 内容。手动新增与导入走同一道校验。
    match command_type {
        // 自定义命令 url 仅允许 http/https；mailto:/ms-settings: 等协议 URI 属系统命令/
        // app launch 场景，不在此类型范围。
        "url" => {
            // scheme 大小写不敏感（HTTPS://、Http:// 等合法），按 scheme 段做
            // 大小写无关比较，避免误伤历史配置或用户手输。
            let is_http = target
                .split_once("://")
                .map(|(scheme, _)| {
                    scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https")
                })
                .unwrap_or(false);
            if !is_http {
                return Err("自定义命令 url 必须以 http:// 或 https:// 开头".into());
            }
        }
        // script 是用户明确保存的 shell 片段，允许多行和缩进，但仍拒绝 NUL 等
        // 其他控制字符，避免导入/存储链路混入不可见危险内容。
        "script" => {
            if target
                .chars()
                .any(|character| character.is_control() && !matches!(character, '\r' | '\n' | '\t'))
            {
                return Err("脚本内容不能包含换行、制表符以外的控制字符".into());
            }
        }
        // file/program 只拒绝控制字符；不校验路径是否存在（换机器导入时新机上路径
        // 可能不同或尚未安装，查存在性会误伤正当配置）。
        _ => {
            if target.chars().any(|character| character.is_control()) {
                return Err("自定义命令目标不能包含控制字符".into());
            }
        }
    }

    Ok(())
}

pub(super) fn normalize_custom_command_options(
    command_type: &str,
    shell: Option<&str>,
    keep_window: Option<bool>,
    execution_policy: Option<&str>,
) -> Result<(Option<String>, Option<bool>, Option<String>), String> {
    if command_type != "script" {
        return Ok((None, None, None));
    }

    let normalized_shell = match shell.map(str::trim).filter(|value| !value.is_empty()) {
        Some("cmd") | None => "cmd",
        Some("powershell") => "powershell",
        Some("pwsh") => "pwsh",
        Some(_) => return Err("脚本 shell 只能是 cmd、powershell 或 pwsh".into()),
    };

    let normalized_policy = if normalized_shell == "cmd" {
        None
    } else {
        Some(
            match execution_policy
                .map(str::trim)
                .filter(|value| !value.is_empty())
            {
                Some("default") => "default",
                Some("remoteSigned") | None => "remoteSigned",
                Some("bypass") => "bypass",
                Some(_) => {
                    return Err("PowerShell 执行策略只能是 default、remoteSigned 或 bypass".into())
                }
            },
        )
    };

    Ok((
        Some(normalized_shell.to_string()),
        Some(keep_window.unwrap_or(true)),
        normalized_policy.map(str::to_string),
    ))
}

pub(super) fn custom_command_duplicate_message(
    name: &str,
    command_type: &str,
    target: &str,
) -> String {
    let preview = target.split_whitespace().collect::<Vec<_>>().join(" ");
    let preview = if preview.chars().count() > 48 {
        format!("{}...", preview.chars().take(48).collect::<String>())
    } else {
        preview
    };
    format!("自定义命令名称已存在：{name}（{command_type} · {preview}）")
}

pub(super) fn stable_command_slug(name: &str) -> String {
    let mut slug = name
        .chars()
        .filter(|character| character.is_ascii_alphanumeric())
        .flat_map(|character| character.to_lowercase())
        .collect::<String>();

    if slug.is_empty() {
        use std::collections::hash_map::DefaultHasher;
        use std::hash::{Hash, Hasher};

        let mut hasher = DefaultHasher::new();
        name.hash(&mut hasher);
        slug = format!("{:x}", hasher.finish());
    }

    slug
}

pub(super) fn validate_phrase_fields(title: &str, text: &str) -> Result<(), String> {
    if title.is_empty() {
        return Err("快捷短语标题不能为空".into());
    }
    if text.is_empty() {
        return Err("快捷短语内容不能为空".into());
    }
    if text.chars().count() > 4000 {
        return Err("快捷短语内容不能超过 4000 个字符".into());
    }

    Ok(())
}

pub(super) fn validate_selection_mark_text(text: &str) -> Result<(), String> {
    if text.is_empty() {
        return Err("划词记录内容不能为空".into());
    }
    if text.chars().count() > SELECTION_MARK_TEXT_MAX_CHARS {
        return Err(format!(
            "划词记录内容不能超过 {} 个字符",
            SELECTION_MARK_TEXT_MAX_CHARS
        ));
    }

    Ok(())
}

pub fn parse_selection_mark_limit(value: Option<&str>) -> Option<usize> {
    let limit = value?.trim().parse::<usize>().ok()?;
    validate_selection_mark_limit(limit).ok()?;
    Some(limit)
}

pub fn validate_selection_mark_limit(limit: usize) -> Result<(), String> {
    if (SELECTION_MARK_LIMIT_MIN..=SELECTION_MARK_LIMIT_MAX).contains(&limit) {
        Ok(())
    } else {
        Err(format!(
            "划词记录上限必须在 {SELECTION_MARK_LIMIT_MIN} 到 {SELECTION_MARK_LIMIT_MAX} 之间"
        ))
    }
}

pub(super) fn validate_todo_text(text: &str) -> Result<(), String> {
    if text.is_empty() {
        return Err("待办内容不能为空".into());
    }
    if text.chars().count() > TODO_TEXT_MAX_CHARS {
        return Err(format!("待办内容不能超过 {} 个字符", TODO_TEXT_MAX_CHARS));
    }

    Ok(())
}

pub(super) fn parse_future_utc_time(value: &str) -> Result<String, String> {
    let remind_at = parse_utc_time(value)?;
    if remind_at <= Utc::now() {
        return Err("提醒时间必须晚于当前时间".into());
    }

    Ok(utc_time_string(remind_at))
}

pub(super) fn parse_utc_time(value: &str) -> Result<DateTime<Utc>, String> {
    DateTime::parse_from_rfc3339(value.trim())
        .map(|value| value.with_timezone(&Utc))
        .map_err(|_| "提醒时间格式无效".into())
}

pub(super) fn utc_time_string(value: DateTime<Utc>) -> String {
    value.to_rfc3339_opts(SecondsFormat::Millis, true)
}

pub(super) fn normalize_todo_list_status(status: Option<&str>) -> Result<&'static str, String> {
    match status
        .unwrap_or("pending")
        .trim()
        .to_ascii_lowercase()
        .as_str()
    {
        "" | "pending" => Ok("pending"),
        "done" => Ok("done"),
        "all" => Ok("all"),
        _ => Err("待办状态只能是 pending、done 或 all".into()),
    }
}

pub(super) fn escape_like_query(query: &str) -> String {
    query
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

pub(super) fn normalize_optional_text(value: Option<String>) -> Option<String> {
    value
        .map(|value| value.trim().chars().take(512).collect::<String>())
        .filter(|value| !value.is_empty())
}

pub(super) fn generated_record_id(prefix: &str) -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default();
    let mut rng = rand::rng();
    let suffix: u32 = rand::Rng::random(&mut rng);
    format!("{prefix}:{millis:x}-{suffix:08x}")
}

pub(super) fn validate_web_search_template_fields(
    keyword: &str,
    name: &str,
    url_template: &str,
) -> Result<(), String> {
    if keyword.is_empty() {
        return Err("网页搜索关键词不能为空".into());
    }
    if !keyword
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'))
    {
        return Err("网页搜索关键词只能包含字母、数字、- 或 _".into());
    }
    if name.is_empty() {
        return Err("网页搜索名称不能为空".into());
    }
    if !url_template.contains(WEB_SEARCH_QUERY_PLACEHOLDER) {
        return Err("网页搜索 URL 模板必须包含 {query}".into());
    }
    if !(url_template.starts_with("https://") || url_template.starts_with("http://")) {
        return Err("网页搜索 URL 模板必须以 http:// 或 https:// 开头".into());
    }

    Ok(())
}

pub(super) fn normalize_exclusion_match_type(match_type: &str, pattern: &str) -> String {
    match match_type {
        "result_id" => "id".into(),
        "path_pattern" => {
            if pattern.contains(['*', '?']) {
                "glob".into()
            } else {
                "prefix".into()
            }
        }
        _ => match_type.into(),
    }
}

pub(super) fn legacy_exclusion_match_type_for(match_type: &str) -> &str {
    match match_type {
        "id" => "result_id",
        "prefix" | "glob" => "path_pattern",
        _ => match_type,
    }
}

pub(super) fn validate_exclusion_rule_fields(
    match_type: &str,
    pattern: &str,
) -> Result<(), String> {
    if !matches!(match_type, "id" | "prefix" | "glob") {
        return Err("排除规则类型只能是 id、prefix 或 glob".into());
    }
    if pattern.is_empty() {
        return Err("排除规则内容不能为空".into());
    }
    if pattern.chars().count() > 512 {
        return Err("排除规则内容不能超过 512 个字符".into());
    }

    Ok(())
}

pub(super) fn validate_ai_provider_fields(provider_type: &str) -> Result<(), String> {
    if provider_type != "openai_compatible" {
        return Err("第一版仅支持 OpenAI 兼容接口供应商".into());
    }

    Ok(())
}

pub(super) fn validate_ai_provider_model_fields(
    provider_id: &str,
    model_name: &str,
) -> Result<(), String> {
    if provider_id.is_empty() {
        return Err("供应商不能为空".into());
    }
    if model_name.is_empty() {
        return Err("模型名称不能为空".into());
    }

    Ok(())
}

pub(super) fn validate_ai_model_profile_fields(
    provider_type: &str,
    name: &str,
    max_tokens: Option<i64>,
) -> Result<(), String> {
    if !matches!(
        provider_type,
        "openai" | "anthropic" | "google" | "openai_compatible"
    ) {
        return Err("模型提供方类型无效".into());
    }
    if name.is_empty() {
        return Err("模型配置名称不能为空".into());
    }
    if let Some(max_tokens) = max_tokens {
        if max_tokens <= 0 {
            return Err("max_tokens 必须大于 0".into());
        }
    }

    Ok(())
}

pub(super) fn normalize_ai_assistant_icon(icon: &str) -> String {
    match icon.trim() {
        "AI" | "ai" => "ai".into(),
        "译" | "TR" | "translation" => "translation".into(),
        "摘" | "SUM" | "summary" => "summary".into(),
        "问" | "Q" | "question" => "question".into(),
        "解" | "EX" | "explain" => "explain".into(),
        "润" | "POL" | "polish" => "polish".into(),
        "要" | "点" | "KEY" | "points" => "points".into(),
        value => value.into(),
    }
}

pub(super) fn validate_ai_assistant_fields(
    name: &str,
    icon: &str,
    model_profile_id: &str,
) -> Result<(), String> {
    if name.is_empty() {
        return Err("助手名称不能为空".into());
    }
    if icon.is_empty() {
        return Err("助手图标不能为空".into());
    }
    if model_profile_id.is_empty() {
        return Err("助手必须绑定模型配置".into());
    }

    Ok(())
}

pub(super) fn validate_ai_selection_action_fields(
    assistant_id: &str,
    selection_label: &str,
) -> Result<(), String> {
    if assistant_id.is_empty() {
        return Err("划词助手不能为空".into());
    }
    if selection_label.is_empty() {
        return Err("划词动作名称不能为空".into());
    }

    Ok(())
}

pub(super) fn validate_ai_message_fields(role: &str, status: &str) -> Result<(), String> {
    if !matches!(role, "user" | "assistant" | "system") {
        return Err("消息角色无效".into());
    }
    if !matches!(status, "streaming" | "complete" | "error") {
        return Err("消息状态无效".into());
    }

    Ok(())
}

pub(super) fn bool_to_i64(value: bool) -> i64 {
    if value {
        1
    } else {
        0
    }
}

pub fn local_conversation_title(content: &str) -> String {
    content.trim().chars().take(10).collect()
}

pub fn selection_conversation_title(action_label: &str, content: &str) -> String {
    let cleaned = cleaned_text_summary(content);
    let snippet: String = cleaned.chars().take(10).collect();
    if snippet.is_empty() {
        action_label.trim().to_string()
    } else {
        format!("{}：{}", action_label.trim(), snippet)
    }
}

pub(super) fn cleaned_text_summary(content: &str) -> String {
    content.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub(super) fn is_builtin_selection_assistant(id: &str) -> bool {
    matches!(
        id,
        TRANSLATION_AI_ASSISTANT_ID
            | SUMMARY_AI_ASSISTANT_ID
            | PROFESSIONAL_EXPLANATION_AI_ASSISTANT_ID
            | POLISH_AI_ASSISTANT_ID
            | KEY_POINTS_AI_ASSISTANT_ID
    )
}

pub(super) fn infer_provider_name_from_base_url(base_url: &str) -> String {
    let without_scheme = base_url
        .trim()
        .trim_start_matches("https://")
        .trim_start_matches("http://");
    let host = without_scheme
        .split('/')
        .next()
        .unwrap_or_default()
        .split('@')
        .last()
        .unwrap_or_default()
        .split(':')
        .next()
        .unwrap_or_default();
    let parts = host
        .split('.')
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>();
    if parts.len() >= 3 && parts[0].eq_ignore_ascii_case("api") {
        parts[1].to_string()
    } else if parts.len() >= 2 {
        parts[parts.len() - 2].to_string()
    } else {
        host.to_string()
    }
}

pub(super) fn random_hex_id(connection: &Connection) -> Result<String, StorageError> {
    connection
        .query_row("SELECT lower(hex(randomblob(16)))", [], |row| row.get(0))
        .map_err(StorageError::from)
}

pub(super) fn recent_score_decay(age_days: f64) -> f32 {
    if age_days <= 7.0 {
        1.0
    } else if age_days <= 30.0 {
        0.5
    } else {
        0.2
    }
}

pub(super) fn normalize_result_alias(alias: &str) -> Result<String, StorageError> {
    let normalized = alias
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    if normalized.is_empty() {
        return Err(StorageError::Validation("Alias 不能为空".into()));
    }
    if normalized.len() > 64 {
        return Err(StorageError::Validation("Alias 不能超过 64 个字符".into()));
    }
    if normalized
        .chars()
        .any(|character| character == '\n' || character == '\r')
    {
        return Err(StorageError::Validation("Alias 不能包含换行".into()));
    }
    if matches!(
        normalized.as_str(),
        "app"
            | "apps"
            | "a"
            | "file"
            | "files"
            | "f"
            | "cmd"
            | "command"
            | "commands"
            | "sys"
            | "system"
            | "calc"
            | "calculator"
            | "phrase"
            | "phrases"
            | "snippet"
            | "snippets"
            | "ai"
            | "gpt"
            | "web"
            | "www"
            | "enc"
            | "dec"
            | "pwd"
            | "time"
            | "tools"
    ) {
        return Err(StorageError::Validation("Alias 与内置关键词冲突".into()));
    }
    Ok(normalized)
}
