use super::*;

pub fn data_dir() -> Result<PathBuf, StorageError> {
    dirs::data_local_dir()
        .map(|dir| dir.join(APP_DATA_DIR))
        .ok_or(StorageError::AppDataDirUnavailable)
}

/// 连接级 PRAGMA 调优。单连接 + 后台写场景下：
/// - `journal_mode=WAL`：读不再被写阻塞，降低每次按键查询与后台写争用。
/// - `synchronous=NORMAL`：WAL 下安全且省去每写 fsync，放大读写吞吐。
/// - `busy_timeout`：读写瞬时冲突时等待而非直接返回 `SQLITE_BUSY`。
///
/// 内存数据库不支持 WAL（`query_row` 会回报非 wal），调用方在文件连接上启用。
pub(super) fn configure_connection(connection: &Connection) -> Result<(), StorageError> {
    // WAL 是持久化属性，对内存库无意义且会静默失败，这里仅对文件连接尝试。
    connection.pragma_update(None, "journal_mode", "WAL")?;
    connection.pragma_update(None, "synchronous", "NORMAL")?;
    connection.busy_timeout(std::time::Duration::from_secs(5))?;
    Ok(())
}

pub(super) fn initialize_schema(connection: &Connection) -> Result<(), StorageError> {
    connection.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS recent_items (
            id TEXT PRIMARY KEY NOT NULL,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            target TEXT NOT NULL,
            use_count INTEGER NOT NULL DEFAULT 0,
            last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS app_index (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            path TEXT NOT NULL,
            launch_command TEXT NOT NULL,
            icon_path TEXT,
            source TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS query_selection_stats (
            normalized_query TEXT NOT NULL,
            result_id TEXT NOT NULL,
            use_count INTEGER NOT NULL DEFAULT 0,
            last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            PRIMARY KEY(normalized_query, result_id)
        );

        CREATE TABLE IF NOT EXISTS pinned_results (
            result_id TEXT PRIMARY KEY NOT NULL,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            target TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS result_aliases (
            normalized_alias TEXT PRIMARY KEY NOT NULL,
            alias TEXT NOT NULL,
            result_id TEXT NOT NULL,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            target TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS custom_commands (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL UNIQUE,
            command_type TEXT NOT NULL,
            target TEXT NOT NULL,
            shell TEXT,
            keep_window INTEGER,
            execution_policy TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS phrases (
            id TEXT PRIMARY KEY NOT NULL,
            title TEXT NOT NULL UNIQUE,
            text TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            use_count INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS selection_marks (
            id TEXT PRIMARY KEY NOT NULL,
            text TEXT NOT NULL,
            source_app TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            use_count INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS todos (
            id TEXT PRIMARY KEY NOT NULL,
            text TEXT NOT NULL,
            source_app TEXT,
            remind_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'done')),
            last_notified_at TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE INDEX IF NOT EXISTS idx_todos_due ON todos(status, remind_at);

        CREATE TABLE IF NOT EXISTS web_search_templates (
            id TEXT PRIMARY KEY NOT NULL,
            keyword TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            url_template TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS exclusion_rules (
            id TEXT PRIMARY KEY NOT NULL,
            match_type TEXT NOT NULL,
            pattern TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            UNIQUE(match_type, pattern)
        );

        CREATE TABLE IF NOT EXISTS ai_model_profiles (
            id TEXT PRIMARY KEY NOT NULL,
            provider_type TEXT NOT NULL,
            name TEXT NOT NULL,
            base_url TEXT NOT NULL,
            api_key TEXT NOT NULL DEFAULT '',
            model_name TEXT NOT NULL,
            temperature REAL,
            top_p REAL,
            max_tokens INTEGER,
            presence_penalty REAL,
            frequency_penalty REAL,
            stream INTEGER NOT NULL DEFAULT 1,
            enabled INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            last_used_at TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS ai_providers (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            provider_type TEXT NOT NULL,
            base_url TEXT NOT NULL,
            api_key TEXT NOT NULL DEFAULT '',
            enabled INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS ai_provider_models (
            id TEXT PRIMARY KEY NOT NULL,
            provider_id TEXT NOT NULL,
            model_name TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0,
            last_used_at TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            UNIQUE(provider_id, model_name)
        );

        CREATE TABLE IF NOT EXISTS ai_assistants (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            icon TEXT NOT NULL DEFAULT 'ai',
            description TEXT NOT NULL DEFAULT '',
            model_profile_id TEXT NOT NULL,
            system_prompt TEXT NOT NULL DEFAULT '',
            temperature REAL,
            top_p REAL,
            max_tokens INTEGER,
            presence_penalty REAL,
            frequency_penalty REAL,
            stream INTEGER,
            enabled INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            last_used_at TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS ai_selection_actions (
            assistant_id TEXT PRIMARY KEY NOT NULL,
            show_in_selection INTEGER NOT NULL DEFAULT 1,
            selection_label TEXT NOT NULL,
            sort_order INTEGER NOT NULL DEFAULT 0,
            last_provider_id TEXT,
            last_model_name TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS ai_conversations (
            id TEXT PRIMARY KEY NOT NULL,
            assistant_id TEXT NOT NULL,
            title TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
            last_message_at TEXT
        );

        CREATE TABLE IF NOT EXISTS ai_messages (
            id TEXT PRIMARY KEY NOT NULL,
            conversation_id TEXT NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'complete',
            error TEXT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );
        ",
    )?;
    connection.execute("DROP TABLE IF EXISTS clipboard_items", [])?;
    connection.execute(
        "DELETE FROM settings
         WHERE key IN (
            'clipboard.shortcut',
            'clipboard.history.enabled',
            'clipboard.history.limit',
            'clipboard.paste.restore_previous',
            'search.source.clipboard',
            'search.weight.clipboard'
         )",
        [],
    )?;
    ensure_selection_mark_last_used_at_column(connection)?;
    ensure_custom_command_script_columns(connection)?;
    migrate_ai_model_profiles_to_providers(connection)?;

    Ok(())
}

pub(super) fn ensure_custom_command_script_columns(
    connection: &Connection,
) -> Result<(), StorageError> {
    if !table_column_exists(connection, "custom_commands", "shell")? {
        connection.execute("ALTER TABLE custom_commands ADD COLUMN shell TEXT", [])?;
    }
    if !table_column_exists(connection, "custom_commands", "keep_window")? {
        connection.execute(
            "ALTER TABLE custom_commands ADD COLUMN keep_window INTEGER",
            [],
        )?;
    }
    if !table_column_exists(connection, "custom_commands", "execution_policy")? {
        connection.execute(
            "ALTER TABLE custom_commands ADD COLUMN execution_policy TEXT",
            [],
        )?;
    }
    Ok(())
}

pub(super) fn ensure_selection_mark_last_used_at_column(
    connection: &Connection,
) -> Result<(), StorageError> {
    if table_column_exists(connection, "selection_marks", "last_used_at")? {
        return Ok(());
    }

    connection.execute(
        "ALTER TABLE selection_marks ADD COLUMN last_used_at TEXT",
        [],
    )?;
    connection.execute(
        "UPDATE selection_marks
         SET last_used_at = created_at
         WHERE last_used_at IS NULL OR trim(last_used_at) = ''",
        [],
    )?;
    Ok(())
}

pub(super) fn table_column_exists(
    connection: &Connection,
    table: &str,
    column: &str,
) -> Result<bool, StorageError> {
    let pragma = format!("PRAGMA table_info({table})");
    let mut statement = connection.prepare(&pragma)?;
    let rows = statement.query_map([], |row| row.get::<_, String>(1))?;

    for row in rows {
        if row? == column {
            return Ok(true);
        }
    }
    Ok(false)
}

pub(super) fn migrate_ai_model_profiles_to_providers(
    connection: &Connection,
) -> Result<(), StorageError> {
    connection.execute(
        "INSERT OR IGNORE INTO ai_providers (
            id, name, provider_type, base_url, api_key, enabled, sort_order, created_at, updated_at
         )
         SELECT 'ai-provider:' || id, name, provider_type, base_url, api_key, enabled, sort_order, created_at, updated_at
         FROM ai_model_profiles
         WHERE trim(base_url) <> '' OR trim(model_name) <> ''",
        [],
    )?;
    connection.execute(
        "INSERT OR IGNORE INTO ai_provider_models (
            id, provider_id, model_name, enabled, sort_order, last_used_at, created_at, updated_at
         )
         SELECT 'ai-provider-model:' || id, 'ai-provider:' || id, model_name, enabled, sort_order,
                last_used_at, created_at, updated_at
         FROM ai_model_profiles
         WHERE trim(model_name) <> ''",
        [],
    )?;

    Ok(())
}

pub(super) fn migrate_selection_action_models_from_assistant_profiles(
    connection: &Connection,
) -> Result<(), StorageError> {
    connection.execute(
        "UPDATE ai_selection_actions
         SET last_provider_id = (
                SELECT 'ai-provider:' || assistant.model_profile_id
                FROM ai_assistants assistant
                JOIN ai_provider_models model
                  ON model.provider_id = 'ai-provider:' || assistant.model_profile_id
                WHERE assistant.id = ai_selection_actions.assistant_id
                  AND trim(model.model_name) <> ''
                LIMIT 1
             ),
             last_model_name = (
                SELECT model.model_name
                FROM ai_assistants assistant
                JOIN ai_provider_models model
                  ON model.provider_id = 'ai-provider:' || assistant.model_profile_id
                WHERE assistant.id = ai_selection_actions.assistant_id
                  AND trim(model.model_name) <> ''
                LIMIT 1
             ),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE last_provider_id IS NULL
           AND EXISTS (
                SELECT 1
                FROM ai_assistants assistant
                JOIN ai_provider_models model
                  ON model.provider_id = 'ai-provider:' || assistant.model_profile_id
                WHERE assistant.id = ai_selection_actions.assistant_id
                  AND trim(model.model_name) <> ''
           )",
        [],
    )?;

    Ok(())
}

#[cfg(test)]
pub(crate) fn initialize_schema_for_tests(connection: &Connection) {
    initialize_schema(connection).expect("initialize schema for tests");
}

pub(super) fn seed_defaults(connection: &Connection) -> Result<(), StorageError> {
    let defaults = [
        ("launcher.shortcut", "Alt+1"),
        ("launcher.double_alt.enabled", "true"),
        ("ai.shortcut", "Alt+3"),
        ("selection.enabled", "true"),
        ("selection.trigger.mode", "ctrl_mouse"),
        (SELECTION_MARK_LIMIT_SETTING_KEY, "500"),
        ("file.editor.path", ""),
        ("folder.editor.path", ""),
        ("ui.language", "system"),
        ("startup.enabled", "false"),
        ("search.source.apps", "true"),
        ("search.source.files", "true"),
        ("search.source.calculator", "true"),
        ("search.source.system", "true"),
        ("search.source.ai", "true"),
        ("search.source.phrase", "true"),
        ("search.weight.apps", "1.00"),
        ("search.weight.files", "1.00"),
        ("search.weight.calculator", "1.00"),
        ("search.weight.system", "1.00"),
        ("search.weight.ai", "1.00"),
        ("search.weight.phrase", "1.00"),
        ("search.source.web_search", "true"),
        ("search.weight.web_search", "1.00"),
        ("search.source.tools", "true"),
        ("search.weight.tools", "1.00"),
        ("search.smart_ranking.enabled", "true"),
        ("everything.search.full_path", "false"),
        ("everything.search.content", "false"),
        ("tools.menu.alias", "/"),
        (
            "slash.board.scopes",
            r#"[{"id":"all","visible":true},{"id":"run","visible":true},{"id":"text","visible":true},{"id":"web","visible":true},{"id":"tools","visible":true},{"id":"recent","visible":true},{"id":"open","visible":true},{"id":"system","visible":true}]"#,
        ),
        ("tools.password.length", "16"),
        ("tools.password.uppercase", "true"),
        ("tools.password.lowercase", "true"),
        ("tools.password.digits", "true"),
        ("tools.password.hyphen", "false"),
        ("tools.password.underscore", "false"),
        ("tools.password.special", "true"),
        ("tools.password.brackets", "false"),
    ];

    for (key, value) in defaults {
        connection.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?1, ?2)",
            params![key, value],
        )?;
    }

    connection.execute(
        "INSERT OR IGNORE INTO web_search_templates (id, keyword, name, url_template)
         VALUES (?1, ?2, ?3, ?4)",
        params![
            "web-search:bing",
            "web",
            "Bing",
            "https://www.bing.com/search?q={query}"
        ],
    )?;

    connection.execute(
        "INSERT OR IGNORE INTO ai_model_profiles (
            id, provider_type, name, base_url, api_key, model_name, stream, enabled, sort_order
         )
         VALUES (?1, 'openai_compatible', ?2, '', '', '', 1, 1, 0)",
        params![DEFAULT_AI_MODEL_PROFILE_ID, "本地 OpenAI 兼容接口"],
    )?;

    connection.execute(
        "DELETE FROM ai_providers
         WHERE id = ?1
           AND trim(base_url) = ''
           AND trim(api_key) = ''
           AND EXISTS (
                SELECT 1
                FROM ai_providers real_provider
                WHERE real_provider.id <> ai_providers.id
           )
           AND NOT EXISTS (
                SELECT 1
                FROM ai_provider_models
                WHERE provider_id = ai_providers.id
           )",
        params![DEFAULT_AI_PROVIDER_ID],
    )?;

    connection.execute(
        "INSERT INTO ai_providers (
            id, name, provider_type, base_url, api_key, enabled, sort_order
         )
         SELECT ?1, ?2, 'openai_compatible', '', '', 1, 0
         WHERE NOT EXISTS (
            SELECT 1
            FROM ai_providers
         )",
        params![DEFAULT_AI_PROVIDER_ID, "本地 OpenAI 兼容接口"],
    )?;

    connection.execute(
        "INSERT OR IGNORE INTO ai_assistants (
            id, name, icon, description, model_profile_id, system_prompt, enabled, sort_order
         )
         VALUES (?1, ?2, 'ai', '', ?3, '', 1, 0)",
        params![
            DEFAULT_AI_ASSISTANT_ID,
            "默认助手",
            DEFAULT_AI_MODEL_PROFILE_ID
        ],
    )?;

    let selection_assistants = [
        (
            TRANSLATION_AI_ASSISTANT_ID,
            "翻译",
            "translation",
            "划词翻译",
            "你是专业翻译助手。请自动判断用户提供文本的主要语言：英文翻译为简体中文，中文翻译为英文，其他语言默认翻译为简体中文。保留原意、术语、数字、代码和格式。只输出译文，不要解释。",
            0,
        ),
        (
            SUMMARY_AI_ASSISTANT_ID,
            "总结",
            "summary",
            "划词总结",
            "你是总结助手。请用简体中文总结用户提供的文本，提炼关键结论、事实和行动项，控制在 5 条要点以内。",
            1,
        ),
        (
            PROFESSIONAL_EXPLANATION_AI_ASSISTANT_ID,
            "专业解释",
            "explain",
            "划词专业解释",
            "你是专业解释助手。请围绕用户提供的文本解释相关专业知识，说明背景、关键概念、原因和影响。表达要准确、清楚，适合非专业读者理解。",
            2,
        ),
        (
            POLISH_AI_ASSISTANT_ID,
            "润色",
            "polish",
            "划词润色",
            "你是中文润色助手。请在不改变原意的前提下，让用户提供的文本更清晰、自然、专业。只输出润色后的文本。",
            3,
        ),
        (
            KEY_POINTS_AI_ASSISTANT_ID,
            "提取要点",
            "points",
            "划词提取要点",
            "你是要点提取助手。请从用户提供的文本中提取核心要点、重要数字、结论和待办事项，用简洁列表输出。",
            4,
        ),
    ];

    for (id, name, icon, description, prompt, sort_order) in selection_assistants {
        connection.execute(
            "INSERT OR IGNORE INTO ai_assistants (
                id, name, icon, description, model_profile_id, system_prompt, enabled, sort_order
             )
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7)",
            params![
                id,
                name,
                icon,
                description,
                DEFAULT_AI_MODEL_PROFILE_ID,
                prompt,
                sort_order + 1
            ],
        )?;
        connection.execute(
            "INSERT OR IGNORE INTO ai_selection_actions (
                assistant_id, show_in_selection, selection_label, sort_order
             )
             VALUES (?1, 1, ?2, ?3)",
            params![id, name, sort_order],
        )?;
    }

    connection.execute(
        "UPDATE ai_assistants
         SET name = '翻译',
             icon = 'translation',
             description = '划词翻译',
             system_prompt = ?1,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?2
           AND (trim(system_prompt) = '' OR system_prompt = '请将用户输入翻译为简体中文，保留原意，直接输出译文。')",
        params![
            selection_assistants[0].4,
            TRANSLATION_AI_ASSISTANT_ID
        ],
    )?;

    migrate_selection_action_models_from_assistant_profiles(connection)?;

    Ok(())
}
