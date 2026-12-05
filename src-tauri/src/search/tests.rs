use super::*;
use crate::apps::{AppEntry, SearchableAppEntry};
use crate::storage::{
    CustomCommand, ExclusionRule, Phrase, RecentItem, ResultAlias, SelectionMark, Todo,
    WebSearchTemplate,
};
use crate::tools::PasswordOptions;
use std::collections::{HashMap, HashSet};
use std::time::{Duration, Instant};

use super::scoring::{
    alias_match_score, app_source_boost, compact_query, is_result_excluded, matches_alias,
    wildcard_match,
};

#[test]
fn app_entry_matches_is_equivalent_to_matches_search_text() {
    // 预计算过滤路径必须与原 matches_search_text + matches_alias OR 链逐条等价。
    // 覆盖：英文前缀、子串、紧凑匹配、有序字符模糊、拼音全拼/首字母、路径命中、
    // 别名命中、空查询、不匹配。
    let apps = [
        AppEntry {
            id: "app:vscode".into(),
            name: "Visual Studio Code".into(),
            path: r"C:\Apps\Code.exe".into(),
            source: "开始菜单".into(),
            aliases: vec!["vscode".into(), "vsc".into(), "code".into()],
        },
        AppEntry {
            id: "app:notepad".into(),
            name: "记事本".into(),
            path: r"C:\Windows\notepad.exe".into(),
            source: "开始菜单".into(),
            aliases: vec!["jishiben".into()],
        },
        AppEntry {
            id: "app:wechat".into(),
            name: "微信".into(),
            path: r"C:\Program Files\Tencent\WeChat\WeChat.exe".into(),
            source: "桌面".into(),
            aliases: vec!["weixin".into(), "wechat".into()],
        },
    ];

    let queries = [
        "", "vis", "studio", "code", "vsc", "vscode", "vscd", "notepad", "jsb", "jishiben", "记事",
        "wechat", "weixin", "wx", "tencent", "wc", "zzz", "c o d e", "code.exe",
    ];

    for app in &apps {
        let searchable = SearchableAppEntry::from_entry(app.clone());
        for raw_query in queries {
            let query = raw_query.trim().to_lowercase();
            let compact = compact_query(&query);

            let expected = matches_search_text(&query, &app.name, &app.path)
                || app.aliases.iter().any(|alias| matches_alias(&query, alias));
            let actual = app_entry_matches(&query, compact.as_deref(), &searchable)
                || searchable
                    .entry
                    .aliases
                    .iter()
                    .any(|alias| matches_alias(&query, alias));

            assert_eq!(
                expected, actual,
                "mismatch for query {query:?} on app {:?}",
                app.id
            );
        }
    }
}

#[test]
fn dedupes_results_by_kind_and_subtitle() {
    let result = SearchResult {
        id: "one".into(),
        title: "App One".into(),
        subtitle: "C:\\App\\app.exe".into(),
        kind: ResultKind::App,
        action: ActionKind::LaunchApp,
        source: "test".into(),
        score: 0.1,
        shortcut: None,
        file_metadata: None,
        icon_path: None,
    };

    let deduped = dedupe_results(vec![
        result.clone(),
        SearchResult {
            id: "two".into(),
            ..result
        },
    ]);

    assert_eq!(deduped.len(), 1);
}

#[test]
fn exclusion_rules_hide_app_and_file_results() {
    struct StaticProvider;

    impl SearchProvider for StaticProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            vec![
                SearchResult {
                    id: "app:notepad".into(),
                    title: "Notepad".into(),
                    subtitle: r"C:\Windows\System32\notepad.exe".into(),
                    kind: ResultKind::App,
                    action: ActionKind::LaunchApp,
                    source: "测试应用".into(),
                    score: 0.5,
                    shortcut: None,
                    file_metadata: None,
                    icon_path: None,
                },
                SearchResult {
                    id: "file:notes".into(),
                    title: "notes.txt".into(),
                    subtitle: r"C:\Temp\notes.txt".into(),
                    kind: ResultKind::File,
                    action: ActionKind::OpenFile,
                    source: "测试文件".into(),
                    score: 0.4,
                    shortcut: None,
                    file_metadata: None,
                    icon_path: None,
                },
                SearchResult {
                    id: "command-settings".into(),
                    title: "Settings".into(),
                    subtitle: "ms-settings:".into(),
                    kind: ResultKind::Command,
                    action: ActionKind::RunCommand,
                    source: "系统命令".into(),
                    score: 0.3,
                    shortcut: None,
                    file_metadata: None,
                    icon_path: None,
                },
            ]
        }
    }

    let core = SearchCore::new(vec![Box::new(StaticProvider)]);
    let rules = vec![
        ExclusionRule {
            id: "rule:app".into(),
            match_type: "id".into(),
            pattern: "APP:NOTEPAD".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        },
        ExclusionRule {
            id: "rule:path".into(),
            match_type: "glob".into(),
            pattern: r"C:\Temp\*".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        },
    ];
    let enabled_sources = HashSet::from([SearchSource::Apps]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: Some(&rules),
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let results = core.search("note", &context, 10);

    assert_eq!(results.len(), 1);
    assert_eq!(results[0].id, "command-settings");
}

#[test]
fn prefix_exclusion_matches_directory_boundary() {
    let result = SearchResult {
        id: "file:notes".into(),
        title: "notes.txt".into(),
        subtitle: r"C:\Users\Alice\Downloads\notes.txt".into(),
        kind: ResultKind::File,
        action: ActionKind::OpenFile,
        source: "测试文件".into(),
        score: 0.4,
        shortcut: None,
        file_metadata: None,
        icon_path: None,
    };
    let rules = vec![ExclusionRule {
        id: "rule:path".into(),
        match_type: "prefix".into(),
        pattern: r"C:\Users\Alice\Downloads".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }];

    assert!(is_result_excluded(&result, &rules));

    let near_match_rules = vec![ExclusionRule {
        id: "rule:path".into(),
        match_type: "prefix".into(),
        pattern: r"C:\Users\Alice\Down".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }];

    assert!(!is_result_excluded(&result, &near_match_rules));
}

#[test]
fn legacy_path_pattern_is_mapped_to_prefix_or_glob() {
    let result = SearchResult {
        id: "file:notes".into(),
        title: "notes.txt".into(),
        subtitle: r"C:\Users\Alice\Downloads\notes.txt".into(),
        kind: ResultKind::File,
        action: ActionKind::OpenFile,
        source: "测试文件".into(),
        score: 0.4,
        shortcut: None,
        file_metadata: None,
        icon_path: None,
    };

    let prefix_rule = ExclusionRule {
        id: "rule:prefix".into(),
        match_type: "path_pattern".into(),
        pattern: r"C:\Users\Alice\Downloads".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    };
    let glob_rule = ExclusionRule {
        id: "rule:glob".into(),
        match_type: "path_pattern".into(),
        pattern: r"C:\Users\*\Downloads\*.txt".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    };

    assert!(is_result_excluded(&result, &[prefix_rule]));
    assert!(is_result_excluded(&result, &[glob_rule]));
}

#[test]
fn glob_exclusion_supports_escaped_literal_wildcards() {
    assert!(wildcard_match(
        r"c:\temp\file[?]name\*",
        r"c:\temp\file?name\note.txt"
    ));
    assert!(!wildcard_match(
        r"c:\temp\file[?]name\*",
        r"c:\temp\filexname\note.txt"
    ));
    assert!(wildcard_match(
        r"c:\temp\literal[*]\*",
        r"c:\temp\literal*\child.txt"
    ));
    assert!(!wildcard_match(
        r"c:\temp\literal[*]\*",
        r"c:\temp\literalx\child.txt"
    ));
}

#[test]
fn scores_match_quality() {
    assert!(match_score("code", "code", "") > match_score("code", "my code", ""));
    assert!(match_score("code", "my code", "") > match_score("code", "c o d e", ""));
    assert!(match_score("code", "c o d e", "") > 0.0);
}

#[test]
fn search_scores_exact_match_above_prefix_and_contains() {
    assert!(match_score("code", "code", "") > match_score("code", "code helper", ""));
    assert!(match_score("code", "code helper", "") > match_score("code", "my code helper", ""));
}

#[test]
fn search_scores_prefix_above_regular_contains() {
    assert!(match_score("term", "terminal", "") > match_score("term", "open terminal", ""));
}

#[test]
fn search_scores_contiguous_characters_above_sparse_matches() {
    assert!(match_score("code", "my-code", "") > match_score("code", "c o d e", ""));
}

#[test]
fn search_scores_abbreviation_and_path_segments() {
    assert!(match_score("vsc", "Visual Studio Code", "") > 0.0);
    assert!(match_score("bin", "tool", r"C:\Program Files\App\bin\tool.exe") > 0.0);
    assert!(
        match_score("tool", "tool", r"C:\Program Files\App\bin\tool.exe")
            > match_score("bin", "tool", r"C:\Program Files\App\bin\tool.exe")
    );
}

#[test]
fn search_scores_multi_word_queries() {
    assert!(match_score("visual code", "Visual Studio Code", "") > 0.0);
    assert!(
        match_score("visual code", "Visual Studio Code", "") > match_score("code", "c o d e", "")
    );
}

#[test]
fn fuzzy_matches_ordered_characters() {
    assert!(fuzzy_match("vsc", "Visual Studio Code"));
    assert!(!fuzzy_match("vsz", "Visual Studio Code"));
}

#[test]
fn app_alias_matching_supports_compact_program_names() {
    assert!(matches_alias("vscode", "vscode"));
    assert!(matches_alias("vs code", "vscode"));
    assert!(alias_match_score("vscode", "vscode") > alias_match_score("vsc", "vscode"));
}

#[test]
fn app_source_boost_prefers_shortcuts_over_raw_exes() {
    assert!(app_source_boost("开始菜单") > app_source_boost("Program Files"));
}

#[test]
fn direct_path_provider_returns_existing_paths() {
    let temp_root =
        std::env::temp_dir().join(format!("easy-launcher-search-test-{}", std::process::id()));
    let nested = temp_root.join("SampleFolder");
    std::fs::create_dir_all(&nested).expect("create temp folder");

    let results = direct_path_results(nested.to_str().expect("utf-8 temp path"));

    assert_eq!(results[0].subtitle, nested.display().to_string());

    let _ = std::fs::remove_dir_all(temp_root);
}

#[test]
fn direct_path_provider_completes_child_paths() {
    let temp_root =
        std::env::temp_dir().join(format!("easy-launcher-child-test-{}", std::process::id()));
    let nested = temp_root.join("NeedleApp.exe");
    std::fs::create_dir_all(&temp_root).expect("create temp folder");
    std::fs::write(&nested, "").expect("create temp file");

    let query = temp_root.join("Needle");
    let results = direct_path_results(query.to_str().expect("utf-8 temp path"));

    assert!(results
        .iter()
        .any(|result| result.subtitle == nested.display().to_string()));

    let _ = std::fs::remove_dir_all(temp_root);
}

#[test]
fn directory_search_query_parses_existing_folder_and_term() {
    let temp_root = std::env::temp_dir().join(format!(
        "easy-launcher-dir-query-test-{}",
        std::process::id()
    ));
    std::fs::create_dir_all(&temp_root).expect("create temp folder");

    let query = format!("{} easy", temp_root.display());
    let parsed = parse_directory_search_query(&query).expect("directory query");

    assert_eq!(parsed.directory, temp_root);
    assert_eq!(parsed.search_term, "easy");

    let _ = std::fs::remove_dir_all(temp_root);
}

#[test]
fn directory_search_query_supports_paths_with_spaces() {
    let temp_root = std::env::temp_dir()
        .join(format!(
            "easy-launcher-dir-space-test-{}",
            std::process::id()
        ))
        .join("Folder With Spaces");
    std::fs::create_dir_all(&temp_root).expect("create temp folder");

    let query = format!("{} easy", temp_root.display());
    let parsed = parse_directory_search_query(&query).expect("directory query");

    assert_eq!(parsed.directory, temp_root);
    assert_eq!(parsed.search_term, "easy");

    let _ = std::fs::remove_dir_all(std::env::temp_dir().join(format!(
        "easy-launcher-dir-space-test-{}",
        std::process::id()
    )));
}

#[test]
fn direct_path_provider_searches_inside_directory() {
    let temp_root = std::env::temp_dir().join(format!(
        "easy-launcher-dir-search-test-{}",
        std::process::id()
    ));
    let nested_dir = temp_root.join("nested");
    let matching_file = nested_dir.join("easy-note.txt");
    let non_matching_file = nested_dir.join("plain.txt");
    let outside_file = std::env::temp_dir().join(format!(
        "easy-launcher-outside-easy-{}.txt",
        std::process::id()
    ));
    std::fs::create_dir_all(&nested_dir).expect("create temp folder");
    std::fs::write(&matching_file, "").expect("create matching file");
    std::fs::write(&non_matching_file, "").expect("create non matching file");
    std::fs::write(&outside_file, "").expect("create outside file");

    let query = format!("{} easy", temp_root.display());
    let results = direct_path_results(&query);

    assert!(results
        .iter()
        .any(|result| result.subtitle == matching_file.display().to_string()));
    assert!(!results
        .iter()
        .any(|result| result.subtitle == non_matching_file.display().to_string()));
    assert!(!results
        .iter()
        .any(|result| result.subtitle == outside_file.display().to_string()));

    let _ = std::fs::remove_dir_all(temp_root);
    let _ = std::fs::remove_file(outside_file);
}

#[test]
fn direct_path_provider_prefers_existing_file_paths_with_spaces() {
    let temp_root = std::env::temp_dir().join(format!(
        "easy-launcher-exact-space-path-test-{}",
        std::process::id()
    ));
    let nested_dir = temp_root.join("easy");
    let exact_file = temp_root.join("easy note.txt");
    std::fs::create_dir_all(&nested_dir).expect("create temp folder");
    std::fs::write(&exact_file, "").expect("create exact file");

    let results = direct_path_results(exact_file.to_str().expect("utf-8 temp path"));

    assert_eq!(results.len(), 1);
    assert_eq!(results[0].subtitle, exact_file.display().to_string());
    assert_eq!(results[0].source, "路径直达 文件");

    let _ = std::fs::remove_dir_all(temp_root);
}

#[test]
fn directory_search_does_not_match_everything_from_root_path() {
    let temp_root = std::env::temp_dir().join(format!(
        "easy-launcher-root-easy-test-{}",
        std::process::id()
    ));
    let non_matching_file = temp_root.join("plain.txt");
    std::fs::create_dir_all(&temp_root).expect("create temp folder");
    std::fs::write(&non_matching_file, "").expect("create non matching file");

    let query = format!("{} easy", temp_root.display());
    let results = direct_path_results(&query);

    assert!(!results
        .iter()
        .any(|result| result.subtitle == non_matching_file.display().to_string()));

    let _ = std::fs::remove_dir_all(temp_root);
}

#[test]
fn everything_directory_search_filters_results_to_directory() {
    let directory = PathBuf::from(r"C:\work");
    let files = vec![
        crate::everything::EverythingFileResult {
            name: "easy.txt".into(),
            path: r"C:\work\easy.txt".into(),
            is_folder: false,
        },
        crate::everything::EverythingFileResult {
            name: "easy.txt".into(),
            path: r"C:\other\easy.txt".into(),
            is_folder: false,
        },
    ];

    let filtered = filter_everything_directory_results(files, &directory);

    assert_eq!(filtered.len(), 1);
    assert_eq!(filtered[0].path, r"C:\work\easy.txt");
}

#[test]
fn everything_search_query_respects_advanced_options() {
    assert_eq!(
        everything_search_query("easy note", EverythingSearchOptions::default()),
        r#""easy note""#
    );
    assert_eq!(
        everything_search_query(
            "easy",
            EverythingSearchOptions {
                full_path: true,
                search_content: false,
            },
        ),
        "path:easy"
    );
    assert_eq!(
        everything_search_query(
            "easy note",
            EverythingSearchOptions {
                full_path: true,
                search_content: true,
            },
        ),
        r#"path:"easy note" | content:"easy note""#
    );
}

#[test]
fn everything_http_search_query_wraps_match_path_fallback() {
    assert_eq!(everything_http_search_query("easy", true), "path:easy");
    assert_eq!(
        everything_http_search_query("easy note", true),
        r#"path:"easy note""#
    );
    assert_eq!(everything_http_search_query("path:easy", true), "path:easy");
    assert_eq!(everything_http_search_query("easy", false), "easy");
}

#[test]
fn everything_folder_supplement_runs_only_when_primary_results_are_short() {
    assert!(should_search_everything_folder_supplement(
        EVERYTHING_GENERAL_SEARCH_LIMIT - 1,
        EverythingSearchOptions::default(),
    ));
    assert!(!should_search_everything_folder_supplement(
        EVERYTHING_GENERAL_SEARCH_LIMIT,
        EverythingSearchOptions::default(),
    ));
    assert!(!should_search_everything_folder_supplement(
        0,
        EverythingSearchOptions {
            full_path: true,
            search_content: false,
        },
    ));
}

#[test]
fn everything_path_supplement_skips_full_path_and_content_search() {
    assert!(should_search_everything_path_supplement(
        EVERYTHING_GENERAL_SEARCH_LIMIT - 1,
        EverythingSearchOptions::default(),
    ));
    assert!(!should_search_everything_path_supplement(
        EVERYTHING_GENERAL_SEARCH_LIMIT,
        EverythingSearchOptions::default(),
    ));
    assert!(!should_search_everything_path_supplement(
        0,
        EverythingSearchOptions {
            full_path: true,
            search_content: false,
        },
    ));
    assert!(!should_search_everything_path_supplement(
        0,
        EverythingSearchOptions {
            full_path: false,
            search_content: true,
        },
    ));
}

#[test]
fn everything_unavailable_result_guides_install_or_startup() {
    let install_result = everything_unavailable_result_from_status(EverythingStatus {
        installed: false,
        running: false,
        ipc_available: false,
        http_available: false,
        install_path: None,
        message: "missing".into(),
    })
    .expect("install diagnostic");
    assert_eq!(install_result.action, ActionKind::OpenUrl);
    assert!(install_result.title.contains("安装 Everything"));

    let startup_result = everything_unavailable_result_from_status(EverythingStatus {
        installed: true,
        running: false,
        ipc_available: false,
        http_available: false,
        install_path: Some(r"C:\Tools\Everything.exe".into()),
        message: "stopped".into(),
    })
    .expect("startup diagnostic");
    assert_eq!(startup_result.action, ActionKind::OpenFile);
    assert_eq!(startup_result.subtitle, r"C:\Tools\Everything.exe");

    assert!(everything_unavailable_result_from_status(EverythingStatus {
        installed: true,
        running: true,
        ipc_available: true,
        http_available: false,
        install_path: Some(r"C:\Tools\Everything.exe".into()),
        message: "ready".into(),
    })
    .is_none());
}

#[test]
fn everything_directory_search_query_quotes_paths_with_spaces() {
    let query = DirectorySearchQuery {
        directory: PathBuf::from(r"C:\Program Files"),
        search_term: "easy".into(),
    };

    assert_eq!(
        everything_directory_search_query(&query, EverythingSearchOptions::default()),
        r#"path:"C:\Program Files" easy"#
    );
}

#[test]
fn environment_path_helpers_normalize_home_relative_paths() {
    let path = normalize_env_path(r"\Users", "C:\\").expect("normalized path");

    assert_eq!(path, PathBuf::from(r"C:\Users"));
}

#[test]
fn system_commands_include_flow_style_utilities() {
    let ids = system_command_results()
        .into_iter()
        .map(|result| result.id)
        .collect::<HashSet<_>>();

    assert!(ids.contains("command-task-manager"));
    assert!(ids.contains("command-recycle-bin"));
    assert!(ids.contains("command-restart-advanced"));
}

#[test]
fn action_keyword_parser_routes_known_prefixes_and_preserves_unknown_queries() {
    let app_route = parse_action_keyword_query("app vscode");
    assert_eq!(app_route.query, "vscode");
    assert_eq!(
        app_route.sources.expect("app route sources"),
        HashSet::from([SearchSource::Apps])
    );

    let command_route = parse_action_keyword_query("cmd:settings");
    assert_eq!(command_route.query, "settings");
    assert_eq!(
        command_route.sources.expect("command route sources"),
        HashSet::from([SearchSource::System])
    );

    let web_route = parse_action_keyword_query("web rust tauri");
    assert_eq!(web_route.query, "rust tauri");
    assert_eq!(
        web_route.sources.expect("web route sources"),
        HashSet::from([SearchSource::WebSearch])
    );

    let calculator_route = parse_action_keyword_query("=1+2*3");
    assert_eq!(calculator_route.query, "1+2*3");
    assert_eq!(
        calculator_route.sources.expect("calculator route sources"),
        HashSet::from([SearchSource::Calculator])
    );

    let unknown_route = parse_action_keyword_query("unknown value");
    assert_eq!(unknown_route.query, "unknown value");
    assert!(unknown_route.sources.is_none());
}

#[test]
fn action_keyword_route_filters_enabled_sources_and_falls_back_for_unknown_prefixes() {
    let enabled_sources = HashSet::from([SearchSource::Apps, SearchSource::System]);
    let app_route = parse_action_keyword_query("app code");
    let filtered = apply_action_keyword_route(&enabled_sources, &app_route);

    assert_eq!(filtered, HashSet::from([SearchSource::Apps]));

    let file_route = parse_action_keyword_query("file notes");
    let filtered = apply_action_keyword_route(&enabled_sources, &file_route);

    assert!(filtered.is_empty());

    let unknown_route = parse_action_keyword_query("maybe code");
    let filtered = apply_action_keyword_route(&enabled_sources, &unknown_route);

    assert_eq!(filtered, enabled_sources);
}

#[test]
fn action_keyword_filtered_sources_limit_provider_results() {
    struct AppHitProvider;
    struct CommandHitProvider;

    impl SearchProvider for AppHitProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            vec![SearchResult {
                id: "app:code".into(),
                title: "Code".into(),
                subtitle: "code.exe".into(),
                kind: ResultKind::App,
                action: ActionKind::LaunchApp,
                source: "测试应用".into(),
                score: 0.5,
                shortcut: None,
                file_metadata: None,
                icon_path: None,
            }]
        }
    }

    impl SearchProvider for CommandHitProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::System)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            vec![SearchResult {
                id: "command:code".into(),
                title: "Code Command".into(),
                subtitle: "code command".into(),
                kind: ResultKind::Command,
                action: ActionKind::RunCommand,
                source: "测试命令".into(),
                score: 0.5,
                shortcut: None,
                file_metadata: None,
                icon_path: None,
            }]
        }
    }

    let core = SearchCore::new(vec![Box::new(AppHitProvider), Box::new(CommandHitProvider)]);
    let route = parse_action_keyword_query("cmd code");
    let enabled_sources = apply_action_keyword_route(
        &HashSet::from([SearchSource::Apps, SearchSource::System]),
        &route,
    );
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let results = core.search_with_diagnostics(&route.query, &context, 10, false);

    assert_eq!(results.results.len(), 1);
    assert_eq!(results.results[0].id, "command:code");
}

fn quick_entry_test_context<'a>(
    commands: &'a [CustomCommand],
    phrases: &'a [Phrase],
    templates: &'a [WebSearchTemplate],
    password_options: &'a PasswordOptions,
    enabled_sources: &'a HashSet<SearchSource>,
) -> SearchContext<'a> {
    SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(commands),
        phrases: Some(phrases),
        selection_marks: None,
        todos: None,
        web_search_templates: Some(templates),
        password_options: Some(password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources,
        everything_options: None,
    }
}

fn test_custom_command(id: &str, name: &str, command_type: &str, target: &str) -> CustomCommand {
    CustomCommand {
        id: id.into(),
        name: name.into(),
        command_type: command_type.into(),
        target: target.into(),
        shell: None,
        keep_window: None,
        execution_policy: None,
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }
}

fn test_phrase(id: &str, title: &str, text: &str) -> Phrase {
    Phrase {
        id: id.into(),
        title: title.into(),
        text: text.into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
        use_count: 0,
    }
}

fn test_selection_mark(id: &str, text: &str, created_at: &str, use_count: i64) -> SelectionMark {
    SelectionMark {
        id: id.into(),
        text: text.into(),
        source_app: None,
        created_at: created_at.into(),
        last_used_at: created_at.into(),
        use_count,
    }
}

fn test_todo(id: &str, text: &str, remind_at: &str, status: &str) -> Todo {
    Todo {
        id: id.into(),
        text: text.into(),
        source_app: None,
        remind_at: remind_at.into(),
        status: status.into(),
        last_notified_at: None,
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }
}

fn test_web_template(id: &str, keyword: &str, name: &str) -> WebSearchTemplate {
    WebSearchTemplate {
        id: id.into(),
        keyword: keyword.into(),
        name: name.into(),
        url_template: format!("https://example.com/{keyword}?q={{query}}"),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }
}

fn test_recent_item(id: &str, kind: &str, title: &str, target: &str, use_count: i64) -> RecentItem {
    RecentItem {
        id: id.into(),
        kind: kind.into(),
        title: title.into(),
        target: target.into(),
        use_count,
        last_used_at: "2026-06-01T00:00:00.000Z".into(),
    }
}

#[test]
fn quick_entry_alias_returns_category_entries() {
    let enabled_sources = HashSet::from([
        SearchSource::System,
        SearchSource::Phrase,
        SearchSource::WebSearch,
        SearchSource::Tools,
        SearchSource::Apps,
        SearchSource::Files,
    ]);
    let password_options = PasswordOptions::default();
    let context = quick_entry_test_context(&[], &[], &[], &password_options, &enabled_sources);
    let route = parse_quick_entry_query("/", "/").expect("quick entry route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(
        results
            .iter()
            .map(|result| result.id.as_str())
            .collect::<Vec<_>>(),
        vec![
            "quick-entry-category:cmd",
            "quick-entry-category:text",
            "quick-entry-category:web",
            "quick-entry-category:tools",
            "quick-entry-category:recent-apps",
            "quick-entry-category:recent-folders",
            "quick-entry-category:mark",
            "quick-entry-category:todo",
        ]
    );
}

#[test]
fn quick_entry_alias_can_change_without_keeping_slash_active() {
    assert!(parse_quick_entry_query("/", ">").is_none());
    assert_eq!(
        parse_quick_entry_query(">", ">"),
        Some(QuickEntryRoute::Categories {
            filter: String::new()
        })
    );
    assert_eq!(
        parse_quick_entry_query(">cmd", ">"),
        Some(QuickEntryRoute::Category {
            category: QuickEntryCategory::Cmd,
            query: String::new()
        })
    );
}

#[test]
fn quick_entry_unknown_child_filters_categories_without_plain_search_fallback() {
    let enabled_sources = HashSet::from([SearchSource::Tools]);
    let password_options = PasswordOptions::default();
    let context = quick_entry_test_context(&[], &[], &[], &password_options, &enabled_sources);
    let route = parse_quick_entry_query("/to", "/").expect("quick entry filter route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(
        results
            .iter()
            .map(|result| result.id.as_str())
            .collect::<Vec<_>>(),
        vec!["quick-entry-category:tools", "quick-entry-category:todo"]
    );
    assert!(parse_quick_entry_query("cmd", "/").is_none());
    assert!(parse_quick_entry_query("web", "/").is_none());
    assert!(parse_quick_entry_query("tools", "/").is_none());
}

#[test]
fn quick_entry_cmd_lists_and_filters_only_custom_commands() {
    let commands = vec![
        test_custom_command(
            "custom-command:docs",
            "Docs",
            "url",
            "https://example.com/docs",
        ),
        test_custom_command(
            "custom-command:build",
            "Build",
            "program",
            r"C:\Tools\build.exe",
        ),
    ];
    let enabled_sources = HashSet::from([SearchSource::System]);
    let password_options = PasswordOptions::default();
    let context =
        quick_entry_test_context(&commands, &[], &[], &password_options, &enabled_sources);

    let all_route = parse_quick_entry_query("/cmd", "/").expect("cmd route");
    let all_results = quick_entry_results(&all_route, &context);
    assert_eq!(all_results.len(), 2);
    assert!(all_results
        .iter()
        .all(|result| result.id.starts_with("custom-command:")));
    assert!(all_results
        .iter()
        .all(|result| !result.id.starts_with("command-")));

    let filtered_route = parse_quick_entry_query("/cmd program", "/").expect("filtered cmd");
    let filtered_results = quick_entry_results(&filtered_route, &context);
    assert_eq!(filtered_results.len(), 1);
    assert_eq!(filtered_results[0].id, "custom-command:build");
}

#[test]
fn quick_entry_phrase_empty_query_lists_phrases() {
    let phrases = vec![
        test_phrase("phrase:greeting", "Greeting", "Hello"),
        test_phrase("phrase:bye", "Bye", "Goodbye"),
    ];
    let enabled_sources = HashSet::from([SearchSource::Phrase]);
    let password_options = PasswordOptions::default();
    let context = quick_entry_test_context(&[], &phrases, &[], &password_options, &enabled_sources);
    let route = parse_quick_entry_query("/phrase", "/").expect("phrase route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(results.len(), 2);
    assert!(results
        .iter()
        .all(|result| result.id.starts_with("phrase:")));
}

#[test]
fn quick_entry_mark_empty_query_lists_selection_marks() {
    let marks = vec![
        test_selection_mark("mark:older", "Older note", "2026-06-01T00:00:00.000Z", 0),
        test_selection_mark("mark:newer", "Newer note", "2026-06-02T00:00:00.000Z", 2),
    ];
    let enabled_sources = HashSet::new();
    let password_options = PasswordOptions::default();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(&[]),
        phrases: Some(&[]),
        selection_marks: Some(&marks),
        todos: None,
        web_search_templates: Some(&[]),
        password_options: Some(&password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };
    let route = parse_quick_entry_query("/mark", "/").expect("mark route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(results.len(), 2);
    assert!(results.iter().all(|result| result.id.starts_with("mark:")));
    assert!(results
        .iter()
        .all(|result| matches!(result.action, ActionKind::CopyText)));
    assert_eq!(results[0].id, "mark:newer");
}

#[test]
fn quick_entry_mark_orders_pinned_marks_first() {
    let marks = vec![
        test_selection_mark("mark:older", "Older note", "2026-06-01T00:00:00.000Z", 0),
        test_selection_mark("mark:newer", "Newer note", "2026-06-02T00:00:00.000Z", 2),
    ];
    let pinned_scores = HashMap::from([("mark:older".to_string(), 0.65)]);
    let enabled_sources = HashSet::new();
    let password_options = PasswordOptions::default();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: Some(&pinned_scores),
        result_aliases: None,
        custom_commands: Some(&[]),
        phrases: Some(&[]),
        selection_marks: Some(&marks),
        todos: None,
        web_search_templates: Some(&[]),
        password_options: Some(&password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };
    let route = parse_quick_entry_query("/mark", "/").expect("mark route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(results[0].id, "mark:older");
    assert_eq!(results[1].id, "mark:newer");
}

#[test]
fn quick_entry_mark_filters_without_plain_search_provider() {
    let marks = vec![test_selection_mark(
        "mark:alpha",
        "alpha marked selection",
        "2026-06-01T00:00:00.000Z",
        0,
    )];
    let enabled_sources = HashSet::from([
        SearchSource::Apps,
        SearchSource::Files,
        SearchSource::Calculator,
        SearchSource::System,
        SearchSource::Ai,
        SearchSource::Phrase,
        SearchSource::WebSearch,
        SearchSource::Tools,
    ]);
    let password_options = PasswordOptions::default();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(&[]),
        phrases: Some(&[]),
        selection_marks: Some(&marks),
        todos: None,
        web_search_templates: Some(&[]),
        password_options: Some(&password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let route = parse_quick_entry_query("/mark alpha", "/").expect("mark route");
    let results = quick_entry_results(&route, &context);
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].id, "mark:alpha");

    let plain_results = default_search_core().search("alpha marked selection", &context, 20);
    assert!(plain_results
        .iter()
        .all(|result| !result.id.starts_with("mark:")));
}

#[test]
fn quick_entry_todo_lists_pending_and_filters_modes() {
    let todos = vec![
        test_todo(
            "todo:pending",
            "future alpha task",
            "2999-06-01T09:00:00.000Z",
            "pending",
        ),
        test_todo(
            "todo:overdue",
            "overdue beta task",
            "2000-06-01T09:00:00.000Z",
            "pending",
        ),
        test_todo(
            "todo:done",
            "done gamma task",
            "2999-06-01T09:00:00.000Z",
            "done",
        ),
    ];
    let enabled_sources = HashSet::new();
    let password_options = PasswordOptions::default();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(&[]),
        phrases: Some(&[]),
        selection_marks: Some(&[]),
        todos: Some(&todos),
        web_search_templates: Some(&[]),
        password_options: Some(&password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let pending = quick_entry_results(
        &parse_quick_entry_query("/todo", "/").expect("todo route"),
        &context,
    );
    assert_eq!(pending.len(), 2);
    assert!(pending.iter().all(|result| result.id != "todo:done"));

    let all = quick_entry_results(
        &parse_quick_entry_query("/todo all", "/").expect("todo all route"),
        &context,
    );
    assert_eq!(all.len(), 3);

    let done = quick_entry_results(
        &parse_quick_entry_query("/todo done gamma", "/").expect("todo done route"),
        &context,
    );
    assert_eq!(done.len(), 1);
    assert_eq!(done[0].id, "todo:done");

    let overdue = quick_entry_results(
        &parse_quick_entry_query("/todo overdue", "/").expect("todo overdue route"),
        &context,
    );
    assert_eq!(overdue.len(), 1);
    assert_eq!(overdue[0].id, "todo:overdue");
}

#[test]
fn quick_entry_todo_does_not_join_plain_search() {
    let todos = vec![test_todo(
        "todo:plain",
        "plain todo unique needle",
        "2999-06-01T09:00:00.000Z",
        "pending",
    )];
    let enabled_sources = HashSet::from([
        SearchSource::Apps,
        SearchSource::Files,
        SearchSource::Calculator,
        SearchSource::System,
        SearchSource::Ai,
        SearchSource::Phrase,
        SearchSource::WebSearch,
        SearchSource::Tools,
    ]);
    let password_options = PasswordOptions::default();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(&[]),
        phrases: Some(&[]),
        selection_marks: Some(&[]),
        todos: Some(&todos),
        web_search_templates: Some(&[]),
        password_options: Some(&password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let plain_results = default_search_core().search("plain todo unique needle", &context, 20);
    assert!(plain_results
        .iter()
        .all(|result| !result.id.starts_with("todo:")));
}

#[test]
fn quick_entry_web_empty_query_lists_templates_without_searching_default() {
    let templates = vec![
        test_web_template("web-template:gh", "gh", "GitHub"),
        test_web_template("web-template:bing", "bing", "Bing"),
    ];
    let enabled_sources = HashSet::from([SearchSource::WebSearch]);
    let password_options = PasswordOptions::default();
    let context =
        quick_entry_test_context(&[], &[], &templates, &password_options, &enabled_sources);
    let route = parse_quick_entry_query("/web", "/").expect("web route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(results.len(), 2);
    assert!(results
        .iter()
        .all(|result| result.id.starts_with("quick-entry-web-template:")));
    assert!(results
        .iter()
        .all(|result| matches!(result.action, ActionKind::RunCommand)));
}

#[test]
fn quick_entry_web_keyword_query_uses_matching_template() {
    let templates = vec![test_web_template("web-template:gh", "gh", "GitHub")];
    let enabled_sources = HashSet::from([SearchSource::WebSearch]);
    let password_options = PasswordOptions::default();
    let context =
        quick_entry_test_context(&[], &[], &templates, &password_options, &enabled_sources);
    let route = parse_quick_entry_query("/web gh rust tauri", "/").expect("web search route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(results.len(), 1);
    assert_eq!(results[0].action, ActionKind::OpenUrl);
    assert_eq!(results[0].subtitle, "https://example.com/gh?q=rust%20tauri");
}

#[test]
fn quick_entry_web_keyword_can_be_named_web() {
    let templates = vec![test_web_template("web-template:web", "web", "Default Web")];
    let enabled_sources = HashSet::from([SearchSource::WebSearch]);
    let password_options = PasswordOptions::default();
    let context =
        quick_entry_test_context(&[], &[], &templates, &password_options, &enabled_sources);
    let route = parse_quick_entry_query("/web web asd", "/").expect("web search route");
    let results = quick_entry_results(&route, &context);

    assert_eq!(results.len(), 1);
    assert_eq!(results[0].action, ActionKind::OpenUrl);
    assert_eq!(results[0].subtitle, "https://example.com/web?q=asd");
}

#[test]
fn quick_entry_tools_lists_tools_and_enters_individual_tool() {
    let enabled_sources = HashSet::from([SearchSource::Tools]);
    let password_options = PasswordOptions::default();
    let context = quick_entry_test_context(&[], &[], &[], &password_options, &enabled_sources);
    assert!(ToolProvider.search("/", &context).is_empty());

    let menu_route = parse_quick_entry_query("/tools", "/").expect("tools route");
    let menu_results = quick_entry_results(&menu_route, &context);
    assert_eq!(
        menu_results
            .iter()
            .map(|result| result.id.as_str())
            .collect::<Vec<_>>(),
        vec![
            "tool-entry:enc",
            "tool-entry:dec",
            "tool-entry:pwd",
            "tool-entry:time"
        ]
    );

    let enc_route = parse_quick_entry_query("/tools enc", "/").expect("tool hint route");
    let enc_results = quick_entry_results(&enc_route, &context);
    assert_eq!(enc_results.len(), 1);
    assert_eq!(enc_results[0].id, "tool-hint:enc");
}

#[test]
fn quick_entry_recent_apps_lists_limited_exe_and_shortcut_results() {
    let recent_items = (0..10)
        .map(|index| {
            test_recent_item(
                &format!("app:app-{index}"),
                "app",
                &format!("App {index}"),
                &format!(r"C:\Apps\App{index}.exe"),
                1,
            )
        })
        .chain([
            test_recent_item(
                "app:shortcut",
                "app",
                "Shortcut",
                r"C:\Apps\Shortcut.lnk",
                1,
            ),
            test_recent_item("app:url", "app", "Web Shortcut", r"C:\Apps\Web.url", 1),
            test_recent_item("file:folder", "file", "Folder", r"C:\Apps", 1),
        ])
        .collect::<Vec<_>>();
    let enabled_sources = HashSet::from([SearchSource::Apps]);
    let password_options = PasswordOptions::default();
    let context = quick_entry_test_context(&[], &[], &[], &password_options, &enabled_sources);

    let route = parse_quick_entry_query("/recent-apps", "/").expect("recent apps route");
    let results = quick_entry_results_with_recents(&route, &context, &recent_items);
    assert_eq!(results.len(), MAX_QUICK_ENTRY_RECENT_RESULTS);
    assert!(results
        .iter()
        .all(|result| matches!(&result.kind, ResultKind::App)));
    assert!(results
        .iter()
        .all(|result| matches!(result.action, ActionKind::LaunchApp)));
    assert!(results.iter().all(|result| !result.id.eq("app:url")));

    let filtered_route =
        parse_quick_entry_query("/recent-apps app 2", "/").expect("recent apps filter");
    let filtered_results =
        quick_entry_results_with_recents(&filtered_route, &context, &recent_items);
    assert_eq!(filtered_results.len(), 1);
    assert_eq!(filtered_results[0].id, "app:app-2");
}

#[test]
fn quick_entry_recent_folders_lists_only_existing_directories() {
    let root = env::temp_dir().join(format!(
        "easy-launcher-recent-folders-{}",
        std::process::id()
    ));
    let folder = root.join("Project Folder");
    let file = root.join("notes.txt");
    fs::create_dir_all(&folder).expect("create temp folder");
    fs::write(&file, "notes").expect("write temp file");

    let recent_items = vec![
        test_recent_item(
            "file:folder",
            "file",
            "Project Folder",
            folder.to_str().expect("folder utf-8"),
            3,
        ),
        test_recent_item(
            "file:notes",
            "file",
            "notes.txt",
            file.to_str().expect("file utf-8"),
            2,
        ),
        test_recent_item("app:code", "app", "Code", r"C:\Apps\Code.exe", 1),
    ];
    let enabled_sources = HashSet::from([SearchSource::Files]);
    let password_options = PasswordOptions::default();
    let context = quick_entry_test_context(&[], &[], &[], &password_options, &enabled_sources);

    let route = parse_quick_entry_query("/recent-folders", "/").expect("recent folders route");
    let results = quick_entry_results_with_recents(&route, &context, &recent_items);
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].id, "file:folder");
    assert!(matches!(&results[0].kind, ResultKind::File));
    assert_eq!(results[0].action, ActionKind::OpenFile);
    assert!(results[0]
        .file_metadata
        .as_ref()
        .is_some_and(|metadata| metadata.is_dir));

    let filtered_route =
        parse_quick_entry_query("/recent-folders project", "/").expect("recent folders filter");
    let filtered_results =
        quick_entry_results_with_recents(&filtered_route, &context, &recent_items);
    assert_eq!(filtered_results.len(), 1);
    assert_eq!(filtered_results[0].id, "file:folder");

    let _ = fs::remove_file(file);
    let _ = fs::remove_dir_all(root);
}

#[test]
fn search_diagnostics_record_provider_timings_without_query_text() {
    struct DiagnosticProvider;
    struct DisabledDiagnosticProvider;

    impl SearchProvider for DiagnosticProvider {
        fn provider_id(&self) -> &'static str {
            "diagnostic-provider"
        }

        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            vec![SearchResult {
                id: "app:diagnostic".into(),
                title: "Diagnostic App".into(),
                subtitle: "diagnostic.exe".into(),
                kind: ResultKind::App,
                action: ActionKind::LaunchApp,
                source: "测试应用".into(),
                score: 0.5,
                shortcut: Some("Enter".into()),
                file_metadata: None,
                icon_path: None,
            }]
        }
    }

    impl SearchProvider for DisabledDiagnosticProvider {
        fn provider_id(&self) -> &'static str {
            "disabled-diagnostic-provider"
        }

        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Files)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            panic!("disabled providers must not run");
        }
    }

    let core = SearchCore::new(vec![
        Box::new(DiagnosticProvider),
        Box::new(DisabledDiagnosticProvider),
    ]);
    let enabled_sources = HashSet::from([SearchSource::Apps]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let execution = core.search_with_diagnostics("SecretTerm", &context, 10, true);

    assert_eq!(execution.results.len(), 1);
    assert_eq!(execution.diagnostics.result_count, 1);
    assert_eq!(
        execution.diagnostics.query_length,
        "SecretTerm".chars().count()
    );
    assert!(execution.diagnostics.cache_hit);
    assert!(!execution.diagnostics.cancelled);
    assert_eq!(execution.diagnostics.provider_timings.len(), 2);
    assert_eq!(
        execution
            .diagnostics
            .stage_timings
            .iter()
            .map(|timing| timing.stage.as_str())
            .collect::<Vec<_>>(),
        vec!["dedupe", "exclude", "score", "sort-limit"]
    );

    let active_timing = &execution.diagnostics.provider_timings[0];
    assert_eq!(active_timing.provider, "diagnostic-provider");
    assert_eq!(active_timing.source.as_deref(), Some("apps"));
    assert_eq!(active_timing.result_count, 1);
    assert!(!active_timing.skipped);

    let skipped_timing = &execution.diagnostics.provider_timings[1];
    assert_eq!(skipped_timing.provider, "disabled-diagnostic-provider");
    assert_eq!(skipped_timing.source.as_deref(), Some("files"));
    assert_eq!(skipped_timing.result_count, 0);
    assert!(skipped_timing.skipped);

    let diagnostics_json =
        serde_json::to_string(&execution.diagnostics).expect("serialize diagnostics");
    assert!(!diagnostics_json.contains("SecretTerm"));

    let log_line = format_search_diagnostics(&execution.diagnostics);
    assert!(log_line.contains("query_len=10"));
    assert!(log_line.contains("cancelled=false"));
    assert!(log_line.contains("diagnostic-provider(apps):"));
    assert!(log_line.contains("disabled-diagnostic-provider(files):0ms/0 skipped"));
    assert!(log_line.contains("stages=[dedupe:"));
    assert!(log_line.contains("exclude:"));
    assert!(log_line.contains("score:"));
    assert!(log_line.contains("sort-limit:"));
    assert!(!log_line.contains("SecretTerm"));
}

#[test]
fn default_search_core_uses_everything_http_only_as_fallback() {
    let core = default_search_core();
    let provider_ids = core
        .providers
        .iter()
        .map(|provider| provider.provider_id())
        .collect::<Vec<_>>();

    assert!(provider_ids.contains(&"everything-ipc"));
    assert!(!provider_ids.contains(&"everything-http"));
}

#[test]
fn search_cancellation_discards_stale_results_between_providers() {
    use std::sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    };

    struct StaleAfterProvider {
        stale: Arc<AtomicBool>,
    }
    struct MustNotRunProvider;

    impl SearchProvider for StaleAfterProvider {
        fn provider_id(&self) -> &'static str {
            "stale-after-provider"
        }

        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            self.stale.store(true, Ordering::Relaxed);
            vec![SearchResult {
                id: "app:stale".into(),
                title: "Stale App".into(),
                subtitle: "stale.exe".into(),
                kind: ResultKind::App,
                action: ActionKind::LaunchApp,
                source: "测试应用".into(),
                score: 0.5,
                shortcut: Some("Enter".into()),
                file_metadata: None,
                icon_path: None,
            }]
        }
    }

    impl SearchProvider for MustNotRunProvider {
        fn provider_id(&self) -> &'static str {
            "must-not-run-provider"
        }

        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::System)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            panic!("stale searches must stop before running later providers");
        }
    }

    let stale = Arc::new(AtomicBool::new(false));
    let core = SearchCore::new(vec![
        Box::new(StaleAfterProvider {
            stale: stale.clone(),
        }),
        Box::new(MustNotRunProvider),
    ]);
    let enabled_sources = HashSet::from([SearchSource::Apps, SearchSource::System]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let execution = core.search_with_cancellation("stale", &context, 10, false, || {
        stale.load(Ordering::Relaxed)
    });

    assert!(execution.diagnostics.cancelled);
    assert!(execution.results.is_empty());
    assert_eq!(execution.diagnostics.result_count, 0);
    assert_eq!(execution.diagnostics.provider_timings.len(), 1);
    assert_eq!(
        execution.diagnostics.provider_timings[0].provider,
        "stale-after-provider"
    );
}

#[test]
fn fast_tier_search_returns_without_running_slow_providers() {
    use std::sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    };

    struct FastProvider;
    struct SlowProvider {
        ran: Arc<AtomicBool>,
    }

    impl SearchProvider for FastProvider {
        fn provider_id(&self) -> &'static str {
            "fast-provider"
        }

        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            vec![SearchResult {
                id: "app:fast".into(),
                title: "Fast App".into(),
                subtitle: "fast.exe".into(),
                kind: ResultKind::App,
                action: ActionKind::LaunchApp,
                source: "测试应用".into(),
                score: 0.5,
                shortcut: Some("Enter".into()),
                file_metadata: None,
                icon_path: None,
            }]
        }
    }

    impl SearchProvider for SlowProvider {
        fn provider_id(&self) -> &'static str {
            "slow-provider"
        }

        fn provider_tier(&self) -> ProviderTier {
            ProviderTier::Slow
        }

        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Files)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            self.ran.store(true, Ordering::Relaxed);
            std::thread::sleep(std::time::Duration::from_millis(200));
            Vec::new()
        }
    }

    let slow_ran = Arc::new(AtomicBool::new(false));
    let core = SearchCore::new(vec![
        Box::new(FastProvider),
        Box::new(SlowProvider {
            ran: slow_ran.clone(),
        }),
    ]);
    let enabled_sources = HashSet::from([SearchSource::Apps, SearchSource::Files]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let started_at = Instant::now();
    let execution =
        core.search_tier_with_cancellation(ProviderTier::Fast, "fast", &context, 10, false, || {
            false
        });

    assert!(started_at.elapsed() < std::time::Duration::from_millis(100));
    assert!(!slow_ran.load(Ordering::Relaxed));
    assert_eq!(execution.results[0].id, "app:fast");
    assert_eq!(execution.diagnostics.tier, "fast");
    assert!(execution
        .diagnostics
        .provider_timings
        .iter()
        .all(|timing| timing.tier == "fast"));
}

#[test]
fn search_result_cache_returns_recent_entries_and_replaces_fast_snapshot() {
    let mut cache = SearchResultCache::new(2, Duration::from_secs(60));
    let fast_result = SearchResult {
        id: "app:fast".into(),
        title: "Fast App".into(),
        subtitle: "fast.exe".into(),
        kind: ResultKind::App,
        action: ActionKind::LaunchApp,
        source: "测试应用".into(),
        score: 0.5,
        shortcut: None,
        file_metadata: None,
        icon_path: None,
    };
    let slow_result = SearchResult {
        id: "file:slow".into(),
        title: "slow.txt".into(),
        subtitle: r"C:\slow.txt".into(),
        kind: ResultKind::File,
        action: ActionKind::OpenFile,
        source: "测试文件".into(),
        score: 0.4,
        shortcut: None,
        file_metadata: None,
        icon_path: None,
    };

    cache.insert(
        "query".into(),
        CachedSearchResults {
            results: vec![fast_result.clone()],
            complete: false,
        },
    );
    let cached = cache.get("query").expect("fast cache hit");
    assert!(!cached.complete);
    assert_eq!(cached.results[0].id, "app:fast");

    cache.insert(
        "query".into(),
        CachedSearchResults {
            results: vec![fast_result, slow_result],
            complete: true,
        },
    );
    let cached = cache.get("query").expect("complete cache hit");
    assert!(cached.complete);
    assert_eq!(cached.results.len(), 2);
}

#[test]
fn search_result_cache_evicts_oldest_entries() {
    let mut cache = SearchResultCache::new(1, Duration::from_secs(60));
    let result = SearchResult {
        id: "app:one".into(),
        title: "One".into(),
        subtitle: "one.exe".into(),
        kind: ResultKind::App,
        action: ActionKind::LaunchApp,
        source: "测试应用".into(),
        score: 0.5,
        shortcut: None,
        file_metadata: None,
        icon_path: None,
    };

    cache.insert(
        "one".into(),
        CachedSearchResults {
            results: vec![result.clone()],
            complete: true,
        },
    );
    cache.insert(
        "two".into(),
        CachedSearchResults {
            results: vec![result],
            complete: true,
        },
    );

    assert!(cache.get("one").is_none());
    assert!(cache.get("two").is_some());
}

#[test]
fn everything_results_defer_file_metadata_reads() {
    let files = (0..5)
        .map(|index| crate::everything::EverythingFileResult {
            name: format!("file-{index}.txt"),
            path: format!(r"C:\missing\file-{index}.txt"),
            is_folder: false,
        })
        .collect::<Vec<_>>();

    let results = everything_results(files, "Everything Test", "Everything Test");

    assert_eq!(results.len(), 5);
    assert!(results.iter().all(|result| result.file_metadata.is_none()));
}

#[test]
fn everything_results_promote_exact_parent_folder_from_deep_match() {
    let files = vec![crate::everything::EverythingFileResult {
        name: ".bin".into(),
        path: r"D:\workspace_html\huhu_html\h5\xiaoxiaole\node_modules\.bin".into(),
        is_folder: true,
    }];

    let results = everything_results(files, "Everything Test", "huhu_html");

    assert_eq!(results[0].title, "huhu_html");
    assert_eq!(results[0].subtitle, r"D:\workspace_html\huhu_html");
    assert!(results[0].score > results[1].score);
}

#[test]
fn everything_results_fold_path_only_files_under_displayed_folder() {
    let files = vec![
        crate::everything::EverythingFileResult {
            name: "project".into(),
            path: r"D:\workspace\project".into(),
            is_folder: true,
        },
        crate::everything::EverythingFileResult {
            name: "notes.txt".into(),
            path: r"D:\workspace\project\notes.txt".into(),
            is_folder: false,
        },
        crate::everything::EverythingFileResult {
            name: "project-plan.txt".into(),
            path: r"D:\workspace\project\project-plan.txt".into(),
            is_folder: false,
        },
    ];

    let results = everything_results(files, "Everything Test", "project");
    let titles = results
        .iter()
        .map(|result| result.title.as_str())
        .collect::<Vec<_>>();

    assert!(titles.contains(&"project"));
    assert!(titles.contains(&"project-plan.txt"));
    assert!(!titles.contains(&"notes.txt"));
}

#[test]
fn everything_results_limit_path_only_files() {
    let files = (0..10)
        .map(|index| crate::everything::EverythingFileResult {
            name: format!("item-{index}.txt"),
            path: format!(r"D:\workspace\project_data\item-{index}.txt"),
            is_folder: false,
        })
        .collect::<Vec<_>>();

    let results = everything_results(files, "Everything Test", "project");

    assert_eq!(results.len(), EVERYTHING_PATH_ONLY_FILE_LIMIT);
    assert!(results.iter().all(|result| result.score < 0.5));
}

#[test]
fn search_sorting_uses_recent_weight_then_stable_tiebreakers() {
    struct StaticProvider;

    impl SearchProvider for StaticProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
            ["app:beta", "app:alpha"]
                .into_iter()
                .map(|id| {
                    let title = id.trim_start_matches("app:").to_string();
                    let recent_score = context
                        .recent_scores
                        .and_then(|scores| scores.get(id))
                        .copied()
                        .unwrap_or(0.0);

                    SearchResult {
                        id: id.into(),
                        title,
                        subtitle: format!("{id}.exe"),
                        kind: ResultKind::App,
                        action: ActionKind::LaunchApp,
                        source: "测试应用".into(),
                        score: 0.5 + recent_score,
                        shortcut: Some("Enter".into()),
                        file_metadata: None,
                        icon_path: None,
                    }
                })
                .collect()
        }
    }

    let core = SearchCore::new(vec![Box::new(StaticProvider)]);
    let enabled_sources = all_search_sources();
    let recent_scores = HashMap::from([("app:beta".to_string(), 0.3)]);
    let context = SearchContext {
        recent_scores: Some(&recent_scores),
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let results = core.search("a", &context, 10);

    assert_eq!(results[0].id, "app:beta");

    let context_without_recents = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };
    let results = core.search("a", &context_without_recents, 10);

    assert_eq!(results[0].id, "app:alpha");
}

#[test]
fn query_selection_scores_only_boost_matching_query_context() {
    struct StaticProvider;

    impl SearchProvider for StaticProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            ["app:alpha", "app:beta"]
                .into_iter()
                .map(|id| SearchResult {
                    id: id.into(),
                    title: id.trim_start_matches("app:").to_string(),
                    subtitle: format!("{id}.exe"),
                    kind: ResultKind::App,
                    action: ActionKind::LaunchApp,
                    source: "测试应用".into(),
                    score: 0.5,
                    shortcut: None,
                    file_metadata: None,
                    icon_path: None,
                })
                .collect()
        }
    }

    let core = SearchCore::new(vec![Box::new(StaticProvider)]);
    let enabled_sources = all_search_sources();
    let learned_scores = HashMap::from([("app:beta".to_string(), 0.35)]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: Some(&learned_scores),
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let results = core.search("a", &context, 10);
    assert_eq!(results[0].id, "app:beta");

    let context_without_learned_query = SearchContext {
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        ..context
    };
    let results = core.search("a", &context_without_learned_query, 10);
    assert_eq!(results[0].id, "app:alpha");
}

#[test]
fn pinned_scores_rank_above_query_selection_scores() {
    struct StaticProvider;

    impl SearchProvider for StaticProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            ["app:alpha", "app:beta"]
                .into_iter()
                .map(|id| SearchResult {
                    id: id.into(),
                    title: id.trim_start_matches("app:").to_string(),
                    subtitle: format!("{id}.exe"),
                    kind: ResultKind::App,
                    action: ActionKind::LaunchApp,
                    source: "测试应用".into(),
                    score: 0.5,
                    shortcut: None,
                    file_metadata: None,
                    icon_path: None,
                })
                .collect()
        }
    }

    let core = SearchCore::new(vec![Box::new(StaticProvider)]);
    let enabled_sources = all_search_sources();
    let learned_scores = HashMap::from([("app:alpha".to_string(), 0.35)]);
    let pinned_scores = HashMap::from([("app:beta".to_string(), 0.65)]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: Some(&learned_scores),
        pinned_scores: Some(&pinned_scores),
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let results = core.search("a", &context, 10);

    assert_eq!(results[0].id, "app:beta");
}

#[test]
fn result_aliases_inject_matching_results_and_respect_source_filter() {
    let core = SearchCore::new(Vec::new());
    let aliases = vec![ResultAlias {
        alias: "ide".into(),
        normalized_alias: "ide".into(),
        result_id: "app:vscode".into(),
        kind: "app".into(),
        title: "Visual Studio Code".into(),
        target: r"C:\Apps\Code.exe".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }];
    let app_sources = HashSet::from([SearchSource::Apps]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: Some(&aliases),
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &app_sources,
        everything_options: None,
    };

    let results = core.search("ide", &context, 10);

    assert_eq!(results[0].id, "app:vscode");

    let file_sources = HashSet::from([SearchSource::Files]);
    let context_without_apps = SearchContext {
        enabled_sources: &file_sources,
        ..context
    };
    assert!(core.search("ide", &context_without_apps, 10).is_empty());
}

#[test]
fn system_commands_are_hidden_until_query_matches() {
    let provider = SystemCommandProvider;
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &all_search_sources(),
        everything_options: None,
    };

    assert!(provider.search("", &context).is_empty());
    assert_eq!(provider.search("设置", &context)[0].id, "command-settings");
}

#[test]
fn pinyin_matches_system_commands() {
    let provider = SystemCommandProvider;
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &all_search_sources(),
        everything_options: None,
    };

    assert_eq!(
        provider.search("dkxtsz", &context)[0].id,
        "command-settings"
    );
    assert_eq!(
        provider.search("dakaixitongshezhi", &context)[0].id,
        "command-settings"
    );
}

#[test]
fn custom_command_provider_returns_search_hits() {
    let commands = vec![CustomCommand {
        id: "custom-command:docs".into(),
        name: "项目文档".into(),
        command_type: "url".into(),
        target: "https://example.com/docs".into(),
        shell: None,
        keep_window: None,
        execution_policy: None,
        created_at: "2026-01-01T00:00:00.000Z".into(),
        updated_at: "2026-01-01T00:00:00.000Z".into(),
    }];
    let provider = SystemCommandProvider;
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(&commands),
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &all_search_sources(),
        everything_options: None,
    };

    let results = provider.search("xmw", &context);

    assert_eq!(results[0].id, "custom-command:docs");
    assert!(matches!(results[0].action, ActionKind::RunCommand));
}

#[test]
fn phrase_provider_returns_copy_result() {
    let phrases = vec![Phrase {
        id: "phrase:greeting".into(),
        title: "问候语".into(),
        text: "你好，感谢你的更新。".into(),
        created_at: "2026-01-01T00:00:00.000Z".into(),
        updated_at: "2026-01-01T00:00:00.000Z".into(),
        use_count: 2,
    }];
    let provider = PhraseProvider;
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: Some(&phrases),
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &all_search_sources(),
        everything_options: None,
    };

    let results = provider.search("wh", &context);

    assert_eq!(results[0].id, "phrase:greeting");
    assert!(matches!(results[0].action, ActionKind::CopyText));
    assert_eq!(results[0].source, "快捷短语");
}

#[test]
fn web_search_provider_returns_keyword_template_result() {
    let templates = vec![WebSearchTemplate {
        id: "web-search:gh".into(),
        keyword: "gh".into(),
        name: "GitHub".into(),
        url_template: "https://github.com/search?q={query}".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }];
    let provider = WebSearchProvider;
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: Some(&templates),
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &all_search_sources(),
        everything_options: None,
    };

    let results = provider.search("gh rust tauri", &context);

    assert_eq!(results.len(), 1);
    assert_eq!(results[0].title, "GitHub 搜索 rust tauri");
    assert_eq!(
        results[0].subtitle,
        "https://github.com/search?q=rust%20tauri"
    );
    assert!(matches!(results[0].kind, ResultKind::WebSearch));
    assert!(matches!(results[0].action, ActionKind::OpenUrl));
}

#[test]
fn web_search_route_uses_default_template_for_plain_query() {
    let templates = vec![WebSearchTemplate {
        id: "web-search:bing".into(),
        keyword: "web".into(),
        name: "Bing".into(),
        url_template: "https://www.bing.com/search?q={query}".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }];
    let provider = WebSearchProvider;
    let web_only_sources = HashSet::from([SearchSource::WebSearch]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: Some(&templates),
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &web_only_sources,
        everything_options: None,
    };

    let explicit_results = provider.search("web gg", &context);
    let routed_results = provider.search("gg", &context);

    assert_eq!(explicit_results.len(), 1);
    assert_eq!(explicit_results[0].title, "Bing 搜索 gg");
    assert_eq!(
        explicit_results[0].subtitle,
        "https://www.bing.com/search?q=gg"
    );
    assert_eq!(routed_results.len(), 1);
    assert_eq!(routed_results[0].title, "Bing 搜索 gg");
}

#[test]
fn web_search_provider_keeps_template_keywords_separate_from_action_keywords() {
    let templates = vec![WebSearchTemplate {
        id: "web-search:app".into(),
        keyword: "app".into(),
        name: "App Docs".into(),
        url_template: "https://example.com/search?q={query}".into(),
        created_at: "2026-06-01T00:00:00.000Z".into(),
        updated_at: "2026-06-01T00:00:00.000Z".into(),
    }];
    let provider = WebSearchProvider;
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: Some(&templates),
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &all_search_sources(),
        everything_options: None,
    };

    let direct_results = provider.search("app rust", &context);
    let routed_results = provider.search("web app rust", &context);

    assert_eq!(direct_results[0].title, "App Docs 搜索 rust");
    assert_eq!(routed_results[0].title, "App Docs 搜索 rust");
}

#[test]
fn expands_web_search_url_template_with_encoded_query() {
    let url = expand_web_search_url("https://www.bing.com/search?q={query}", "rust tauri 中文");

    assert_eq!(
        url,
        "https://www.bing.com/search?q=rust%20tauri%20%E4%B8%AD%E6%96%87"
    );
}

#[test]
fn search_weight_changes_sort_order_without_enabling_disabled_sources() {
    struct WeightedAppProvider;
    struct WeightedPhraseProvider;

    impl SearchProvider for WeightedAppProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            vec![SearchResult {
                id: "app:test".into(),
                title: "Alpha".into(),
                subtitle: "alpha.exe".into(),
                kind: ResultKind::App,
                action: ActionKind::LaunchApp,
                source: "测试应用".into(),
                score: 0.5,
                shortcut: None,
                file_metadata: None,
                icon_path: None,
            }]
        }
    }

    impl SearchProvider for WeightedPhraseProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Phrase)
        }

        fn search(&self, _query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            vec![SearchResult {
                id: "phrase:test".into(),
                title: "Alpha phrase".into(),
                subtitle: "alpha phrase".into(),
                kind: ResultKind::Command,
                action: ActionKind::CopyText,
                source: "快捷短语".into(),
                score: 0.5,
                shortcut: None,
                file_metadata: None,
                icon_path: None,
            }]
        }
    }

    let core = SearchCore::new(vec![
        Box::new(WeightedAppProvider),
        Box::new(WeightedPhraseProvider),
    ]);
    let enabled_sources = HashSet::from([SearchSource::Apps, SearchSource::Phrase]);
    let weights = HashMap::from([(SearchSource::Phrase, 2.0), (SearchSource::Apps, 0.5)]);
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: Some(&[]),
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: Some(&weights),
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let results = core.search("alpha", &context, 10);

    assert_eq!(results[0].id, "phrase:test");

    let disabled_phrases = HashSet::from([SearchSource::Apps]);
    let context = SearchContext {
        enabled_sources: &disabled_phrases,
        everything_options: None,
        ..context
    };

    assert!(core
        .search("real phrase", &context, 10)
        .iter()
        .all(|result| result.id != "phrase:test"));
}

#[test]
fn v2_regression_disabled_system_source_hides_custom_commands() {
    let commands = vec![CustomCommand {
        id: "custom-command:docs".into(),
        name: "项目文档".into(),
        command_type: "url".into(),
        target: "https://example.com/docs".into(),
        shell: None,
        keep_window: None,
        execution_policy: None,
        created_at: "2026-01-01T00:00:00.000Z".into(),
        updated_at: "2026-01-01T00:00:00.000Z".into(),
    }];
    let core = SearchCore::new(vec![Box::new(SystemCommandProvider)]);
    let enabled_sources = HashSet::new();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(&commands),
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    assert!(core.search("xmw", &context, 10).is_empty());
}

#[test]
fn v2_regression_disabled_phrase_source_hides_phrases() {
    let phrases = vec![Phrase {
        id: "phrase:greeting".into(),
        title: "问候语".into(),
        text: "你好，感谢你的更新。".into(),
        created_at: "2026-01-01T00:00:00.000Z".into(),
        updated_at: "2026-01-01T00:00:00.000Z".into(),
        use_count: 0,
    }];
    let core = SearchCore::new(vec![Box::new(PhraseProvider)]);
    let enabled_sources = HashSet::new();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: Some(&phrases),
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    assert!(core.search("wh", &context, 10).is_empty());
}

#[test]
fn v2_regression_custom_command_and_phrase_actions_are_stable() {
    let commands = vec![CustomCommand {
        id: "custom-command:docs".into(),
        name: "项目文档".into(),
        command_type: "url".into(),
        target: "https://example.com/docs".into(),
        shell: None,
        keep_window: None,
        execution_policy: None,
        created_at: "2026-01-01T00:00:00.000Z".into(),
        updated_at: "2026-01-01T00:00:00.000Z".into(),
    }];
    let phrases = vec![Phrase {
        id: "phrase:greeting".into(),
        title: "问候语".into(),
        text: "你好，感谢你的更新。".into(),
        created_at: "2026-01-01T00:00:00.000Z".into(),
        updated_at: "2026-01-01T00:00:00.000Z".into(),
        use_count: 0,
    }];
    let enabled_sources = all_search_sources();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: Some(&commands),
        phrases: Some(&phrases),
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    let command = SystemCommandProvider.search("xmw", &context);
    let phrase = PhraseProvider.search("wh", &context);

    assert!(matches!(command[0].action, ActionKind::RunCommand));
    assert!(matches!(phrase[0].action, ActionKind::CopyText));
}

#[test]
fn disabled_sources_are_skipped() {
    let core = SearchCore::new(vec![Box::new(SystemCommandProvider)]);
    let enabled_sources = HashSet::new();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    assert!(core.search("设置", &context, 10).is_empty());
}

#[test]
fn disabled_command_source_skips_pinyin_matches() {
    let core = SearchCore::new(vec![Box::new(SystemCommandProvider)]);
    let enabled_sources = HashSet::new();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    assert!(core.search("dakaixitongshezhi", &context, 10).is_empty());
}

#[test]
fn disabled_app_source_skips_pinyin_matches() {
    struct TestAppProvider;

    impl SearchProvider for TestAppProvider {
        fn source(&self) -> Option<SearchSource> {
            Some(SearchSource::Apps)
        }

        fn search(&self, query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
            if matches_search_text(query, "记事本", r"C:\Windows\notepad.exe") {
                vec![SearchResult {
                    id: "app:notepad".into(),
                    title: "记事本".into(),
                    subtitle: r"C:\Windows\notepad.exe".into(),
                    kind: ResultKind::App,
                    action: ActionKind::LaunchApp,
                    source: "测试应用".into(),
                    score: 0.5,
                    shortcut: Some("Enter".into()),
                    file_metadata: None,
                    icon_path: None,
                }]
            } else {
                Vec::new()
            }
        }
    }

    let core = SearchCore::new(vec![Box::new(TestAppProvider)]);
    let enabled_sources = HashSet::new();
    let context = SearchContext {
        recent_scores: None,
        query_selection_scores: None,
        pinned_scores: None,
        result_aliases: None,
        custom_commands: None,
        phrases: None,
        selection_marks: None,
        todos: None,
        web_search_templates: None,
        password_options: None,
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };

    assert!(matches_search_text(
        "jsb",
        "记事本",
        r"C:\Windows\notepad.exe"
    ));
    assert!(core.search("jsb", &context, 10).is_empty());
}

fn all_search_sources() -> HashSet<SearchSource> {
    [
        SearchSource::Apps,
        SearchSource::Files,
        SearchSource::Calculator,
        SearchSource::System,
        SearchSource::Ai,
        SearchSource::Phrase,
        SearchSource::WebSearch,
    ]
    .into_iter()
    .collect()
}

#[test]
fn file_search_requires_at_least_two_query_chars() {
    assert!(is_file_query_too_short(""));
    assert!(is_file_query_too_short("a"));
    assert!(!is_file_query_too_short("ab"));
    assert!(!is_file_query_too_short("文档"));
}
