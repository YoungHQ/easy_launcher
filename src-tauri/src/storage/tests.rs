use super::schema_helpers::*;
use super::validate::{parse_utc_time, utc_time_string};
use super::*;

#[test]
fn initializes_schema_and_seed_settings() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");

    let shortcut: String = connection
        .query_row(
            "SELECT value FROM settings WHERE key = 'launcher.shortcut'",
            [],
            |row| row.get(0),
        )
        .expect("read default shortcut");

    assert_eq!(shortcut, "Alt+1");

    let ai_shortcut: String = connection
        .query_row(
            "SELECT value FROM settings WHERE key = 'ai.shortcut'",
            [],
            |row| row.get(0),
        )
        .expect("read default ai shortcut");

    assert_eq!(ai_shortcut, "Alt+3");

    let profile: (String, String, String) = connection
        .query_row(
            "SELECT provider_type, base_url, model_name
                 FROM ai_model_profiles
                 WHERE id = ?1",
            params![DEFAULT_AI_MODEL_PROFILE_ID],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .expect("read default ai model profile");

    assert_eq!(profile, ("openai_compatible".into(), "".into(), "".into()));

    let assistant_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM ai_assistants", [], |row| row.get(0))
        .expect("count seeded assistants");

    assert_eq!(assistant_count, 6);

    let default_assistant_icon: String = connection
        .query_row(
            "SELECT icon FROM ai_assistants WHERE id = ?1",
            params![DEFAULT_AI_ASSISTANT_ID],
            |row| row.get(0),
        )
        .expect("read default assistant icon");

    assert_eq!(default_assistant_icon, "ai");

    let selection_action_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM ai_selection_actions", [], |row| {
            row.get(0)
        })
        .expect("count selection actions");

    assert_eq!(selection_action_count, 5);

    let storage = Storage::from_connection_for_tests(connection);
    let selection_actions = storage
        .list_ai_selection_actions()
        .expect("list seeded selection actions");
    let translation_action = selection_actions
        .iter()
        .find(|action| action.assistant_id == TRANSLATION_AI_ASSISTANT_ID)
        .expect("translation selection action");

    assert_eq!(translation_action.assistant_icon, "translation");
}

#[test]
fn configure_connection_enables_wal_and_normal_sync() {
    let temp_path = std::env::temp_dir().join(format!(
        "easy-launcher-pragma-test-{}.db",
        std::process::id()
    ));
    let _ = fs::remove_file(&temp_path);

    let connection = Connection::open(&temp_path).expect("open file sqlite");
    configure_connection(&connection).expect("configure connection");

    let journal_mode: String = connection
        .query_row("PRAGMA journal_mode", [], |row| row.get(0))
        .expect("read journal_mode");
    assert_eq!(journal_mode.to_lowercase(), "wal");

    // synchronous: 1 == NORMAL
    let synchronous: i64 = connection
        .query_row("PRAGMA synchronous", [], |row| row.get(0))
        .expect("read synchronous");
    assert_eq!(synchronous, 1);

    let busy_timeout: i64 = connection
        .query_row("PRAGMA busy_timeout", [], |row| row.get(0))
        .expect("read busy_timeout");
    assert_eq!(busy_timeout, 5000);

    drop(connection);
    let _ = fs::remove_file(&temp_path);
    // WAL/SHM 副本一并清理，避免污染临时目录。
    let _ = fs::remove_file(temp_path.with_extension("db-wal"));
    let _ = fs::remove_file(temp_path.with_extension("db-shm"));
}

#[test]
fn upserts_settings() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
        .set_setting("launcher.shortcut", "Alt+1")
        .expect("write setting");
    storage
        .set_setting("launcher.shortcut", "Ctrl+Space")
        .expect("update setting");

    let value = storage
        .get_setting("launcher.shortcut")
        .expect("read setting");

    assert_eq!(value.as_deref(), Some("Ctrl+Space"));
}

#[test]
fn ai_model_profile_crud_roundtrip() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");
    let storage = Storage::from_connection_for_tests(connection);

    let created = storage
        .upsert_ai_model_profile(AiModelProfileInput {
            id: None,
            provider_type: "openai_compatible".into(),
            name: "Local Qwen".into(),
            base_url: "http://127.0.0.1:11434".into(),
            api_key: "".into(),
            model_name: "qwen".into(),
            temperature: Some(0.2),
            top_p: None,
            max_tokens: Some(2048),
            presence_penalty: None,
            frequency_penalty: None,
            stream: true,
            enabled: true,
            sort_order: 3,
        })
        .expect("create ai model profile");

    assert_eq!(created.provider_type, "openai_compatible");
    assert_eq!(created.api_key, "");
    assert_eq!(created.max_tokens, Some(2048));

    let updated = storage
        .upsert_ai_model_profile(AiModelProfileInput {
            id: Some(created.id.clone()),
            provider_type: "openai_compatible".into(),
            name: "Local Qwen Updated".into(),
            base_url: "http://127.0.0.1:11434/v1".into(),
            api_key: "secret".into(),
            model_name: "qwen2".into(),
            temperature: None,
            top_p: Some(0.9),
            max_tokens: None,
            presence_penalty: None,
            frequency_penalty: None,
            stream: false,
            enabled: false,
            sort_order: 4,
        })
        .expect("update ai model profile");

    assert_eq!(updated.name, "Local Qwen Updated");
    assert_eq!(updated.top_p, Some(0.9));
    assert!(!updated.stream);
    assert!(!updated.enabled);
    assert!(storage
        .delete_ai_model_profile(&created.id)
        .expect("delete unused ai model profile"));
}

#[test]
fn ai_provider_and_model_roundtrip_deduplicates_models() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");
    let storage = Storage::from_connection_for_tests(connection);

    let provider = storage
        .upsert_ai_provider(AiProviderInput {
            id: None,
            name: "".into(),
            provider_type: "openai_compatible".into(),
            base_url: "https://api.siliconflow.cn/v1".into(),
            api_key: "".into(),
            enabled: true,
            sort_order: 2,
        })
        .expect("create provider");

    assert_eq!(provider.id, DEFAULT_AI_PROVIDER_ID);
    assert_eq!(provider.name, "siliconflow");
    assert_eq!(
        storage.list_ai_providers().expect("list providers").len(),
        1
    );

    let model = storage
        .upsert_ai_provider_model(AiProviderModelInput {
            id: None,
            provider_id: provider.id.clone(),
            model_name: "qwen".into(),
            enabled: false,
            sort_order: 0,
        })
        .expect("create model");
    let enabled_model = storage
        .upsert_ai_provider_model(AiProviderModelInput {
            id: None,
            provider_id: provider.id.clone(),
            model_name: "qwen".into(),
            enabled: true,
            sort_order: 1,
        })
        .expect("enable existing model");

    assert_eq!(model.id, enabled_model.id);
    assert!(enabled_model.enabled);
    assert_eq!(
        storage
            .list_ai_provider_models(Some(&provider.id))
            .expect("list models")
            .len(),
        1
    );
    assert!(storage
        .delete_ai_provider_model(&provider.id, "qwen")
        .expect("delete model"));
    assert!(storage
        .get_ai_provider_model(&provider.id, "qwen")
        .expect("read deleted model")
        .is_none());
}

#[test]
fn seed_defaults_does_not_restore_empty_default_ai_provider_when_real_provider_exists() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");
    let storage = Storage::from_connection_for_tests(connection);

    let provider = storage
        .upsert_ai_provider(AiProviderInput {
            id: None,
            name: "Local".into(),
            provider_type: "openai_compatible".into(),
            base_url: "http://127.0.0.1:11434/v1".into(),
            api_key: "".into(),
            enabled: true,
            sort_order: 0,
        })
        .expect("reuse default provider");

    assert_eq!(provider.id, DEFAULT_AI_PROVIDER_ID);
    assert!(storage
        .delete_ai_provider(DEFAULT_AI_PROVIDER_ID)
        .expect("delete provider"));
    let replacement = storage
        .upsert_ai_provider(AiProviderInput {
            id: Some("ai-provider:local".into()),
            name: "Local".into(),
            provider_type: "openai_compatible".into(),
            base_url: "http://127.0.0.1:11434/v1".into(),
            api_key: "".into(),
            enabled: true,
            sort_order: 0,
        })
        .expect("create real provider");

    seed_defaults(&storage.connection).expect("seed defaults again");
    let providers = storage.list_ai_providers().expect("list providers");

    assert_eq!(providers.len(), 1);
    assert_eq!(providers[0].id, replacement.id);
}

#[test]
fn old_model_profiles_migrate_to_provider_models() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    connection
            .execute(
                "INSERT INTO ai_model_profiles (
                    id, provider_type, name, base_url, api_key, model_name, enabled, sort_order
                 )
                 VALUES ('legacy', 'openai_compatible', 'Legacy', 'https://api.openai.com/v1', 'secret', 'gpt-test', 1, 7)",
                [],
            )
            .expect("insert legacy profile");

    migrate_ai_model_profiles_to_providers(&connection).expect("migrate legacy profile");
    let storage = Storage::from_connection_for_tests(connection);
    let provider = storage
        .get_ai_provider("ai-provider:legacy")
        .expect("read provider")
        .expect("provider migrated");
    let model = storage
        .get_ai_provider_model(&provider.id, "gpt-test")
        .expect("read model")
        .expect("model migrated");

    assert_eq!(provider.api_key, "secret");
    assert!(model.enabled);
}

#[test]
fn ai_assistant_crud_and_translation_delete_guard() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");
    let storage = Storage::from_connection_for_tests(connection);

    let assistant = storage
        .upsert_ai_assistant(AiAssistantInput {
            id: None,
            name: "Coder".into(),
            icon: "CD".into(),
            description: "Code help".into(),
            model_profile_id: DEFAULT_AI_MODEL_PROFILE_ID.into(),
            system_prompt: "Be concise".into(),
            enabled: true,
            sort_order: 2,
        })
        .expect("create assistant");

    assert_eq!(assistant.icon, "CD");
    assert_eq!(assistant.system_prompt, "Be concise");

    let legacy_icon_assistant = storage
        .upsert_ai_assistant(AiAssistantInput {
            id: Some("ai-assistant:legacy-icon".into()),
            name: "Legacy Icon".into(),
            icon: "译".into(),
            description: "Legacy icon".into(),
            model_profile_id: DEFAULT_AI_MODEL_PROFILE_ID.into(),
            system_prompt: "Translate".into(),
            enabled: true,
            sort_order: 3,
        })
        .expect("create assistant with legacy icon");

    assert_eq!(legacy_icon_assistant.icon, "translation");

    storage
        .mark_ai_assistant_used(&assistant.id)
        .expect("mark assistant used");
    assert!(storage
        .get_ai_assistant(&assistant.id)
        .expect("get assistant")
        .expect("assistant exists")
        .last_used_at
        .is_some());
    assert!(storage
        .delete_ai_assistant(&assistant.id)
        .expect("delete assistant"));
    assert!(storage
        .delete_ai_assistant(TRANSLATION_AI_ASSISTANT_ID)
        .is_err());
}

#[test]
fn selection_conversation_title_cleans_whitespace() {
    assert_eq!(
        selection_conversation_title("翻译", "  hello\n   world  again "),
        "翻译：hello worl"
    );
}

#[test]
fn ai_message_delete_removes_one_message() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");
    let storage = Storage::from_connection_for_tests(connection);
    let conversation = storage
        .create_ai_conversation(DEFAULT_AI_ASSISTANT_ID, "")
        .expect("create conversation");
    let first = storage
        .insert_ai_message(&conversation.id, "user", "hello", "complete", None)
        .expect("insert user message");
    storage
        .insert_ai_message(&conversation.id, "assistant", "hi", "complete", None)
        .expect("insert assistant message");

    assert!(storage
        .delete_ai_message(&first.id)
        .expect("delete ai message"));
    let messages = storage
        .list_ai_messages(&conversation.id)
        .expect("list ai messages");

    assert_eq!(messages.len(), 1);
    assert_eq!(messages[0].role, "assistant");
}

#[test]
fn ai_conversation_delete_removes_messages() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");
    let storage = Storage::from_connection_for_tests(connection);
    let conversation = storage
        .create_ai_conversation(DEFAULT_AI_ASSISTANT_ID, "")
        .expect("create conversation");
    storage
        .insert_ai_message(
            &conversation.id,
            "user",
            "0123456789abcdef",
            "complete",
            None,
        )
        .expect("insert user message");

    let renamed = storage
        .get_ai_conversation(&conversation.id)
        .expect("get conversation")
        .expect("conversation exists");
    assert_eq!(renamed.title, "0123456789");
    assert!(storage
        .delete_ai_conversation(&conversation.id)
        .expect("delete conversation"));
    assert!(storage
        .list_ai_messages(&conversation.id)
        .expect("list ai messages")
        .is_empty());
}

#[test]
fn exports_only_requested_settings() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
        .set_setting("launcher.shortcut", "Alt+1")
        .expect("write shortcut");
    storage
        .set_setting("ai.api_key", "secret")
        .expect("write api key");

    let settings = storage
        .export_settings(&["launcher.shortcut"])
        .expect("export settings");

    assert_eq!(
        settings.get("launcher.shortcut").map(String::as_str),
        Some("Alt+1")
    );
    assert!(!settings.contains_key("ai.api_key"));
}

#[test]
fn records_recent_items() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
        .record_recent_item("app:test", "app", "Test App", "C:\\Test.exe")
        .expect("record recent item");
    storage
        .record_recent_item("app:test", "app", "Test App", "C:\\Test.exe")
        .expect("record recent item again");

    let scores = storage.recent_scores().expect("read recent scores");

    assert_eq!(scores.get("app:test").copied(), Some(0.1));
}

#[test]
fn lists_recent_items_by_last_used_with_limit() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
            .connection
            .execute(
                "INSERT INTO recent_items (id, kind, title, target, use_count, last_used_at)
                 VALUES
                    ('app:old', 'app', 'Old App', 'old.exe', 3, '2026-06-01T00:00:00.000Z'),
                    ('file:new', 'file', 'New Folder', 'C:\\New', 1, '2026-06-03T00:00:00.000Z'),
                    ('app:middle', 'app', 'Middle App', 'middle.exe', 2, '2026-06-02T00:00:00.000Z')",
                [],
            )
            .expect("insert recent items");

    let items = storage.list_recent_items(2).expect("list recent items");

    assert_eq!(
        items
            .iter()
            .map(|item| item.id.as_str())
            .collect::<Vec<_>>(),
        vec!["file:new", "app:middle"]
    );
    assert_eq!(items[0].kind, "file");
    assert_eq!(items[0].target, r"C:\New");
    assert_eq!(storage.list_recent_items(0).expect("list none").len(), 0);
}

#[test]
fn recent_scores_decay_for_old_items() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
        .connection
        .execute(
            "INSERT INTO recent_items (id, kind, title, target, use_count, last_used_at)
                 VALUES
                    ('app:fresh', 'app', 'Fresh', 'fresh.exe', 10, '2026-06-01T00:00:00.000Z'),
                    ('app:stale', 'app', 'Stale', 'stale.exe', 10, '2026-05-01T00:00:00.000Z')",
            [],
        )
        .expect("insert recent items");

    let scores = storage
        .recent_scores_at("2026-06-02T00:00:00.000Z")
        .expect("read recent scores");

    assert_eq!(scores.get("app:fresh").copied(), Some(0.5));
    assert_eq!(scores.get("app:stale").copied(), Some(0.1));
}

#[test]
fn records_query_specific_selection_scores() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    assert!(storage
        .record_query_selection("code", "app:vscode")
        .expect("record query selection"));
    storage
        .record_query_selection("code", "app:vscode")
        .expect("record query selection again");
    storage
        .record_query_selection("terminal", "app:vscode")
        .expect("record other query selection");
    assert!(!storage
        .record_query_selection("", "app:vscode")
        .expect("ignore empty query"));

    let scores = storage
        .query_selection_scores("code")
        .expect("read query selection scores");

    assert_eq!(scores.get("app:vscode").copied(), Some(0.07));
    assert!(storage
        .query_selection_scores("terminal")
        .expect("read other query scores")
        .contains_key("app:vscode"));
    assert!(storage
        .query_selection_scores("missing")
        .expect("read missing query scores")
        .is_empty());
}

#[test]
fn clears_ranking_learning_without_removing_manual_rules() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage::from_connection_for_tests(connection);

    storage
        .record_recent_item("app:vscode", "app", "Code", r"C:\Code.exe")
        .expect("record recent item");
    storage
        .record_query_selection("code", "app:vscode")
        .expect("record query selection");
    storage
        .set_result_pinned(
            PinnedResultInput {
                result_id: "app:vscode".into(),
                kind: "app".into(),
                title: "Code".into(),
                target: r"C:\Code.exe".into(),
            },
            true,
        )
        .expect("pin result");
    storage
        .upsert_result_alias(ResultAliasInput {
            alias: "ide".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Code".into(),
            target: r"C:\Code.exe".into(),
        })
        .expect("save alias");

    let cleared = storage
        .clear_ranking_learning()
        .expect("clear ranking learning");

    assert_eq!(cleared, 2);
    assert!(storage.recent_scores().expect("recent scores").is_empty());
    assert!(storage
        .query_selection_scores("code")
        .expect("query selection scores")
        .is_empty());
    assert_eq!(storage.list_pinned_results().expect("pinned").len(), 1);
    assert_eq!(storage.list_result_aliases().expect("aliases").len(), 1);
}

#[test]
fn pinned_results_and_aliases_roundtrip() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage::from_connection_for_tests(connection);

    let pinned = storage
        .set_result_pinned(
            PinnedResultInput {
                result_id: "app:vscode".into(),
                kind: "app".into(),
                title: "Code".into(),
                target: r"C:\Code.exe".into(),
            },
            true,
        )
        .expect("pin result")
        .expect("pinned result");
    assert_eq!(pinned.result_id, "app:vscode");
    assert_eq!(
        storage
            .pinned_result_scores()
            .expect("pinned scores")
            .get("app:vscode")
            .copied(),
        Some(0.65)
    );

    let alias = storage
        .upsert_result_alias(ResultAliasInput {
            alias: "IDE".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Code".into(),
            target: r"C:\Code.exe".into(),
        })
        .expect("save alias");
    assert_eq!(alias.normalized_alias, "ide");

    assert!(storage.delete_result_alias("ide").expect("delete alias"));
    assert!(storage
        .set_result_pinned(
            PinnedResultInput {
                result_id: "app:vscode".into(),
                kind: "app".into(),
                title: "Code".into(),
                target: r"C:\Code.exe".into(),
            },
            false,
        )
        .expect("unpin result")
        .is_none());
}

#[test]
fn result_aliases_reject_conflicts() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    seed_defaults(&connection).expect("seed defaults");
    let storage = Storage::from_connection_for_tests(connection);

    assert!(storage
        .upsert_result_alias(ResultAliasInput {
            alias: "app".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Code".into(),
            target: r"C:\Code.exe".into(),
        })
        .is_err());
    assert!(storage
        .upsert_result_alias(ResultAliasInput {
            alias: "web".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Code".into(),
            target: r"C:\Code.exe".into(),
        })
        .is_err());
    storage
        .set_setting("tools.menu.alias", "go")
        .expect("set tool menu alias");
    assert!(storage
        .upsert_result_alias(ResultAliasInput {
            alias: "go".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Code".into(),
            target: r"C:\Code.exe".into(),
        })
        .is_err());

    storage
        .upsert_result_alias(ResultAliasInput {
            alias: "ide".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Code".into(),
            target: r"C:\Code.exe".into(),
        })
        .expect("save alias");
    assert!(storage
        .upsert_result_alias(ResultAliasInput {
            alias: "ide".into(),
            result_id: "app:other".into(),
            kind: "app".into(),
            title: "Other".into(),
            target: r"C:\Other.exe".into(),
        })
        .is_err());
}

#[test]
fn custom_command_add_update_delete_roundtrip() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let created = storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Docs".into(),
            command_type: "url".into(),
            target: "https://example.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .expect("create custom command");

    assert_eq!(created.name, "Docs");
    assert_eq!(
        storage.list_custom_commands().expect("list commands").len(),
        1
    );

    let updated = storage
        .upsert_custom_command(CustomCommandInput {
            id: Some(created.id.clone()),
            name: "Docs".into(),
            command_type: "file".into(),
            target: r"C:\Docs".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .expect("update custom command");

    assert_eq!(updated.command_type, "file");
    assert!(storage
        .delete_custom_command(&created.id)
        .expect("delete custom command"));
    assert!(storage
        .list_custom_commands()
        .expect("list commands")
        .is_empty());
}

#[test]
fn custom_command_script_roundtrip_normalizes_options_and_allows_multiline() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let created = storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Build".into(),
            command_type: "script".into(),
            target: "cd /d D:\\work\nnpm run build".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .expect("create script command");
    assert_eq!(created.shell.as_deref(), Some("cmd"));
    assert_eq!(created.keep_window, Some(true));
    assert_eq!(created.execution_policy, None);

    let updated = storage
        .upsert_custom_command(CustomCommandInput {
            id: Some(created.id.clone()),
            name: "Build".into(),
            command_type: "script".into(),
            target: "Write-Host \"ok\"".into(),
            shell: Some("pwsh".into()),
            keep_window: Some(false),
            execution_policy: Some("bypass".into()),
        })
        .expect("update script command");
    assert_eq!(updated.shell.as_deref(), Some("pwsh"));
    assert_eq!(updated.keep_window, Some(false));
    assert_eq!(updated.execution_policy.as_deref(), Some("bypass"));

    let old_type = storage
        .upsert_custom_command(CustomCommandInput {
            id: Some(created.id.clone()),
            name: "Docs".into(),
            command_type: "url".into(),
            target: "https://example.com".into(),
            shell: Some("pwsh".into()),
            keep_window: Some(false),
            execution_policy: Some("bypass".into()),
        })
        .expect("update back to url");
    assert_eq!(old_type.shell, None);
    assert_eq!(old_type.keep_window, None);
    assert_eq!(old_type.execution_policy, None);
}

#[test]
fn custom_command_script_columns_are_added_to_old_database() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    connection
        .execute_batch(
            "
                CREATE TABLE custom_commands (
                    id TEXT PRIMARY KEY NOT NULL,
                    name TEXT NOT NULL UNIQUE,
                    command_type TEXT NOT NULL,
                    target TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                );
                ",
        )
        .expect("create old custom_commands table");
    initialize_schema(&connection).expect("migrate schema");
    assert!(table_column_exists(&connection, "custom_commands", "shell").expect("shell column"));
    assert!(
        table_column_exists(&connection, "custom_commands", "keep_window").expect("keep column")
    );
    assert!(
        table_column_exists(&connection, "custom_commands", "execution_policy")
            .expect("policy column")
    );
}

#[test]
fn custom_command_rejects_invalid_fields() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "".into(),
            command_type: "url".into(),
            target: "https://example.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Bad".into(),
            command_type: "shell".into(),
            target: "echo bad".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Empty".into(),
            command_type: "program".into(),
            target: "".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Query URL".into(),
            command_type: "url".into(),
            target: "https://example.com/search?q={query}".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Bad Script".into(),
            command_type: "script".into(),
            target: "echo ok\u{0000}".into(),
            shell: Some("cmd".into()),
            keep_window: Some(true),
            execution_policy: None,
        })
        .is_err());
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Bad Shell".into(),
            command_type: "script".into(),
            target: "echo ok".into(),
            shell: Some("bash".into()),
            keep_window: Some(true),
            execution_policy: None,
        })
        .is_err());
}

#[test]
fn custom_command_url_requires_http_scheme() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    // 非 http/https 的 url（含协议 URI）被拒绝。
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Settings".into(),
            command_type: "url".into(),
            target: "ms-settings:".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Mail".into(),
            command_type: "url".into(),
            target: "mailto:a@b.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());
    // http/https 正常通过。
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Docs".into(),
            command_type: "url".into(),
            target: "http://example.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_ok());
}

#[test]
fn custom_command_program_rejects_control_chars_but_accepts_quoted_and_nonexistent_paths() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    // 含控制字符（如换行）被拒绝；&/%var% 等普通字符不再被拒绝——根防线在启动链路。
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Newline".into(),
            command_type: "program".into(),
            target: "C:\\App\\app.exe\n--flag".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());

    // 带空格 + 外层引号的路径被接受（执行时归一化剥离引号）。
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Quoted".into(),
            command_type: "program".into(),
            target: "\"C:\\Program Files\\App\\app.exe\" --flag value".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_ok());

    // 不存在的本地路径仍被接受（不查存在性，避免换机器导入误伤）。
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Missing".into(),
            command_type: "file".into(),
            target: "D:\\not\\installed\\yet\\tool.exe".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_ok());

    // 含 & 与 %var% 的合法 program target 不再被校验层拒绝。
    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Ampersand".into(),
            command_type: "program".into(),
            target: "C:\\Tools\\R&D\\%APPDATA%.exe".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_ok());
}

#[test]
fn custom_command_rejects_duplicate_names() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Docs".into(),
            command_type: "url".into(),
            target: "https://example.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .expect("create command");

    assert!(storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "docs".into(),
            command_type: "url".into(),
            target: "https://example.org".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .is_err());
}

#[test]
fn phrase_add_update_delete_roundtrip() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let created = storage
        .upsert_phrase(PhraseInput {
            id: None,
            title: "Email".into(),
            text: "Thanks for the update.".into(),
        })
        .expect("create phrase");

    assert_eq!(created.title, "Email");
    assert_eq!(storage.list_phrases().expect("list phrases").len(), 1);

    let updated = storage
        .upsert_phrase(PhraseInput {
            id: Some(created.id.clone()),
            title: "Email".into(),
            text: "Thanks.".into(),
        })
        .expect("update phrase");

    assert_eq!(updated.text, "Thanks.");
    storage
        .mark_phrase_used(&created.id)
        .expect("mark phrase used");
    assert_eq!(
        storage
            .get_phrase(&created.id)
            .expect("get phrase")
            .expect("phrase exists")
            .use_count,
        1
    );
    assert!(storage.delete_phrase(&created.id).expect("delete phrase"));
    assert!(storage.list_phrases().expect("list phrases").is_empty());
}

#[test]
fn phrase_rejects_empty_and_too_long_text() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    assert!(storage
        .upsert_phrase(PhraseInput {
            id: None,
            title: "".into(),
            text: "hello".into(),
        })
        .is_err());
    assert!(storage
        .upsert_phrase(PhraseInput {
            id: None,
            title: "Empty".into(),
            text: "".into(),
        })
        .is_err());
    assert!(storage
        .upsert_phrase(PhraseInput {
            id: None,
            title: "Long".into(),
            text: "x".repeat(4001),
        })
        .is_err());
}

#[test]
fn selection_mark_crud_allows_duplicate_text_and_tracks_use_count() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let first = storage
        .save_selection_mark(SelectionMarkInput {
            text: "  same text  ".into(),
            source_app: Some("  ".into()),
        })
        .expect("create first mark");
    let second = storage
        .save_selection_mark(SelectionMarkInput {
            text: "same text".into(),
            source_app: None,
        })
        .expect("create duplicate mark");

    assert_ne!(first.id, second.id);
    assert!(first.id.starts_with("mark:"));
    assert_eq!(first.text, "same text");
    assert_eq!(first.source_app, None);
    assert_eq!(storage.list_selection_marks().expect("list marks").len(), 2);

    storage
        .mark_selection_mark_used(&first.id)
        .expect("mark used");
    let used_first = storage
        .get_selection_mark(&first.id)
        .expect("get mark")
        .expect("mark exists");
    assert_eq!(used_first.use_count, 1);
    assert!(used_first.last_used_at >= used_first.created_at);
    assert!(storage
        .delete_selection_mark(&first.id)
        .expect("delete mark"));
    assert_eq!(storage.clear_selection_marks().expect("clear marks"), 1);
    assert!(storage
        .list_selection_marks()
        .expect("list marks")
        .is_empty());
}

#[test]
fn selection_mark_update_preserves_identity_and_usage_metadata() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let created = storage
        .save_selection_mark(SelectionMarkInput {
            text: "original".into(),
            source_app: Some("Editor".into()),
        })
        .expect("create mark");
    storage
        .mark_selection_mark_used(&created.id)
        .expect("mark used");
    let used = storage
        .get_selection_mark(&created.id)
        .expect("get used mark")
        .expect("mark exists");

    let updated = storage
        .update_selection_mark(SelectionMarkUpdateInput {
            id: created.id.clone(),
            text: "  updated text  ".into(),
        })
        .expect("update mark");

    assert_eq!(updated.id, created.id);
    assert_eq!(updated.text, "updated text");
    assert_eq!(updated.source_app, Some("Editor".into()));
    assert_eq!(updated.created_at, created.created_at);
    assert_eq!(updated.last_used_at, used.last_used_at);
    assert_eq!(updated.use_count, 1);
}

#[test]
fn selection_mark_rejects_empty_and_too_long_text() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    assert!(storage
        .save_selection_mark(SelectionMarkInput {
            text: "   ".into(),
            source_app: None,
        })
        .is_err());
    assert!(storage
        .save_selection_mark(SelectionMarkInput {
            text: "x".repeat(SELECTION_MARK_TEXT_MAX_CHARS + 1),
            source_app: None,
        })
        .is_err());
}

#[test]
fn selection_mark_limit_prunes_oldest_records() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let first = storage
        .save_selection_mark_with_limit(
            SelectionMarkInput {
                text: "first".into(),
                source_app: None,
            },
            2,
        )
        .expect("create first");
    let second = storage
        .save_selection_mark_with_limit(
            SelectionMarkInput {
                text: "second".into(),
                source_app: None,
            },
            2,
        )
        .expect("create second");
    let third = storage
        .save_selection_mark_with_limit(
            SelectionMarkInput {
                text: "third".into(),
                source_app: None,
            },
            2,
        )
        .expect("create third");

    let ids = storage
        .list_selection_marks()
        .expect("list marks")
        .into_iter()
        .map(|mark| mark.id)
        .collect::<Vec<_>>();

    assert!(!ids.contains(&first.id));
    assert!(ids.contains(&second.id));
    assert!(ids.contains(&third.id));
    assert_eq!(ids.len(), 2);
}

#[test]
fn selection_mark_limit_prunes_least_recently_used_records() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let first = storage
        .save_selection_mark_with_limit(
            SelectionMarkInput {
                text: "first".into(),
                source_app: None,
            },
            10,
        )
        .expect("create first");
    let second = storage
        .save_selection_mark_with_limit(
            SelectionMarkInput {
                text: "second".into(),
                source_app: None,
            },
            10,
        )
        .expect("create second");
    let third = storage
        .save_selection_mark_with_limit(
            SelectionMarkInput {
                text: "third".into(),
                source_app: None,
            },
            10,
        )
        .expect("create third");

    storage
        .connection
        .execute(
            "UPDATE selection_marks
                 SET last_used_at = CASE id
                    WHEN ?1 THEN '2026-06-03T00:00:00.000Z'
                    WHEN ?2 THEN '2026-06-01T00:00:00.000Z'
                    ELSE '2026-06-02T00:00:00.000Z'
                 END",
            params![&first.id, &second.id],
        )
        .expect("set deterministic last used timestamps");

    let pruned = storage.prune_selection_marks(2).expect("prune marks");
    let ids = storage
        .list_selection_marks()
        .expect("list marks")
        .into_iter()
        .map(|mark| mark.id)
        .collect::<Vec<_>>();

    assert_eq!(pruned, 1);
    assert!(ids.contains(&first.id));
    assert!(!ids.contains(&second.id));
    assert!(ids.contains(&third.id));
    assert_eq!(ids.len(), 2);
}

#[test]
fn todo_crud_complete_snooze_delete_and_clear_completed() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };
    let remind_at = utc_time_string(Utc::now() + ChronoDuration::hours(1));

    let created = storage
        .save_todo(TodoInput {
            text: "  follow up  ".into(),
            source_app: None,
            remind_at,
        })
        .expect("create todo");

    assert!(created.id.starts_with("todo:"));
    assert_eq!(created.text, "follow up");
    assert_eq!(created.status, "pending");
    assert_eq!(
        storage.list_todos(None, None).expect("list pending").len(),
        1
    );

    let updated = storage
        .update_todo(TodoUpdateInput {
            id: created.id.clone(),
            text: Some("follow up later".into()),
            remind_at: Some(utc_time_string(Utc::now() + ChronoDuration::hours(2))),
        })
        .expect("update todo");
    assert_eq!(updated.text, "follow up later");

    let snoozed = storage.snooze_todo(&created.id, 10).expect("snooze todo");
    assert_eq!(snoozed.status, "pending");

    let completed = storage.complete_todo(&created.id).expect("complete todo");
    assert_eq!(completed.status, "done");
    assert_eq!(
        storage
            .clear_completed_todos()
            .expect("clear completed todos"),
        1
    );
    assert!(storage
        .list_todos(Some("all"), None)
        .expect("list all")
        .is_empty());
}

#[test]
fn todo_rejects_invalid_fields() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    assert!(storage
        .save_todo(TodoInput {
            text: " ".into(),
            source_app: None,
            remind_at: utc_time_string(Utc::now() + ChronoDuration::hours(1)),
        })
        .is_err());
    assert!(storage
        .save_todo(TodoInput {
            text: "x".repeat(TODO_TEXT_MAX_CHARS + 1),
            source_app: None,
            remind_at: utc_time_string(Utc::now() + ChronoDuration::hours(1)),
        })
        .is_err());
    assert!(storage
        .save_todo(TodoInput {
            text: "todo".into(),
            source_app: None,
            remind_at: "not-a-time".into(),
        })
        .is_err());
    assert!(storage
        .save_todo(TodoInput {
            text: "todo".into(),
            source_app: None,
            remind_at: utc_time_string(Utc::now() - ChronoDuration::minutes(1)),
        })
        .is_err());
    assert!(storage
        .connection
        .execute(
            "INSERT INTO todos (id, text, remind_at, status)
                 VALUES ('todo:bad-status', 'todo', '2999-06-01T00:00:00.000Z', 'bad')",
            [],
        )
        .is_err());
    assert!(storage.list_todos(Some("bad"), None).is_err());
    assert!(storage.snooze_todo("todo:missing", 0).is_err());
}

#[test]
fn todo_due_query_returns_only_pending_due_items_and_index_exists() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
            .connection
            .execute(
                "INSERT INTO todos (id, text, remind_at, status, created_at, updated_at)
                 VALUES
                 ('todo:due', 'due alpha', '2026-06-01T00:00:00.000Z', 'pending', '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
                 ('todo:future', 'future beta', '2026-06-03T00:00:00.000Z', 'pending', '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
                 ('todo:done', 'done alpha', '2026-06-01T00:00:00.000Z', 'done', '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z')",
                [],
            )
            .expect("seed todos");

    let due = storage
        .due_todos(parse_utc_time("2026-06-02T00:00:00.000Z").expect("parse now"))
        .expect("due todos");
    assert_eq!(due.len(), 1);
    assert_eq!(due[0].id, "todo:due");

    let filtered = storage
        .list_todos(Some("all"), Some("alpha"))
        .expect("filter todos");
    assert_eq!(filtered.len(), 2);

    let index_exists: i64 = storage
        .connection
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'index' AND name = 'idx_todos_due'",
            [],
            |row| row.get(0),
        )
        .expect("query index");
    assert_eq!(index_exists, 1);
}

#[test]
fn v2_regression_storage_crud_for_custom_commands_and_phrases() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let command = storage
        .upsert_custom_command(CustomCommandInput {
            id: None,
            name: "Docs".into(),
            command_type: "url".into(),
            target: "https://example.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
        })
        .expect("create command");
    let phrase = storage
        .upsert_phrase(PhraseInput {
            id: None,
            title: "Greeting".into(),
            text: "Hello there".into(),
        })
        .expect("create phrase");

    assert_eq!(storage.list_custom_commands().expect("commands").len(), 1);
    assert_eq!(storage.list_phrases().expect("phrases").len(), 1);

    storage
        .delete_custom_command(&command.id)
        .expect("delete command");
    storage.delete_phrase(&phrase.id).expect("delete phrase");

    assert!(storage.list_custom_commands().expect("commands").is_empty());
    assert!(storage.list_phrases().expect("phrases").is_empty());
}

#[test]
fn web_search_template_add_update_delete_roundtrip() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let created = storage
        .upsert_web_search_template(WebSearchTemplateInput {
            id: None,
            keyword: "gh".into(),
            name: "GitHub".into(),
            url_template: "https://github.com/search?q={query}".into(),
        })
        .expect("create web search template");

    assert_eq!(created.keyword, "gh");
    assert_eq!(
        storage
            .list_web_search_templates()
            .expect("list templates")
            .len(),
        1
    );

    let updated = storage
        .upsert_web_search_template(WebSearchTemplateInput {
            id: Some(created.id.clone()),
            keyword: "gh".into(),
            name: "GitHub Code".into(),
            url_template: "https://github.com/search?q={query}&type=code".into(),
        })
        .expect("update web search template");

    assert_eq!(updated.name, "GitHub Code");
    assert!(storage
        .delete_web_search_template(&created.id)
        .expect("delete web search template"));
    assert!(storage
        .list_web_search_templates()
        .expect("list templates")
        .is_empty());
}

#[test]
fn web_search_template_rejects_invalid_fields_and_duplicate_keywords() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    assert!(storage
        .upsert_web_search_template(WebSearchTemplateInput {
            id: None,
            keyword: "bad keyword".into(),
            name: "Bad".into(),
            url_template: "https://example.com/search?q={query}".into(),
        })
        .is_err());
    assert!(storage
        .upsert_web_search_template(WebSearchTemplateInput {
            id: None,
            keyword: "bad".into(),
            name: "Bad".into(),
            url_template: "https://example.com/search".into(),
        })
        .is_err());

    storage
        .upsert_web_search_template(WebSearchTemplateInput {
            id: None,
            keyword: "gh".into(),
            name: "GitHub".into(),
            url_template: "https://github.com/search?q={query}".into(),
        })
        .expect("create web search template");

    assert!(storage
        .upsert_web_search_template(WebSearchTemplateInput {
            id: None,
            keyword: "GH".into(),
            name: "GitHub Duplicate".into(),
            url_template: "https://github.com/search?q={query}".into(),
        })
        .is_err());
}

#[test]
fn exclusion_rule_add_update_delete_roundtrip() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    let created = storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "path_pattern".into(),
            pattern: r"C:\Temp\*".into(),
        })
        .expect("create exclusion rule");

    assert_eq!(created.match_type, "glob");
    assert_eq!(
        storage
            .list_exclusion_rules()
            .expect("list exclusion rules")
            .len(),
        1
    );

    let updated = storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: Some(created.id.clone()),
            match_type: "id".into(),
            pattern: "app:notepad".into(),
        })
        .expect("update exclusion rule");

    assert_eq!(updated.match_type, "id");
    assert_eq!(updated.pattern, "app:notepad");
    assert!(storage
        .delete_exclusion_rule(&created.id)
        .expect("delete exclusion rule"));
    assert!(storage
        .list_exclusion_rules()
        .expect("list exclusion rules")
        .is_empty());
}

#[test]
fn legacy_exclusion_rows_normalize_and_block_duplicate_new_rules() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    storage
        .connection
        .execute(
            "INSERT INTO exclusion_rules (id, match_type, pattern)
                 VALUES (?1, ?2, ?3), (?4, ?5, ?6), (?7, ?8, ?9)",
            params![
                "legacy-id",
                "result_id",
                "app:notepad",
                "legacy-prefix",
                "path_pattern",
                r"C:\Temp",
                "legacy-glob",
                "path_pattern",
                r"C:\Temp\*.log"
            ],
        )
        .expect("insert legacy rows");

    let rules = storage
        .list_exclusion_rules()
        .expect("list exclusion rules");
    let match_type_for = |id: &str| {
        rules
            .iter()
            .find(|rule| rule.id == id)
            .map(|rule| rule.match_type.as_str())
    };

    assert_eq!(match_type_for("legacy-id"), Some("id"));
    assert_eq!(match_type_for("legacy-prefix"), Some("prefix"));
    assert_eq!(match_type_for("legacy-glob"), Some("glob"));

    assert!(storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "id".into(),
            pattern: "app:notepad".into(),
        })
        .is_err());
    assert!(storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "prefix".into(),
            pattern: r"C:\Temp".into(),
        })
        .is_err());
    assert!(storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "glob".into(),
            pattern: r"C:\Temp\*.log".into(),
        })
        .is_err());
}

#[test]
fn exclusion_rule_rejects_invalid_fields_and_duplicates() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    initialize_schema(&connection).expect("initialize schema");
    let storage = Storage {
        database_path: PathBuf::from("memory"),
        connection,
    };

    assert!(storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "title".into(),
            pattern: "Notepad".into(),
        })
        .is_err());
    assert!(storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "id".into(),
            pattern: "".into(),
        })
        .is_err());

    storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "id".into(),
            pattern: "app:notepad".into(),
        })
        .expect("create exclusion rule");

    assert!(storage
        .upsert_exclusion_rule(ExclusionRuleInput {
            id: None,
            match_type: "result_id".into(),
            pattern: "APP:NOTEPAD".into(),
        })
        .is_err());
}
