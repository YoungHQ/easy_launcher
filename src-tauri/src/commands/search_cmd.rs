// Search-related Tauri commands
// Extracted from lib.rs to keep search orchestration isolated.

use crate::icons;
use crate::search::{
    apply_action_keyword_route, cached_search_diagnostics, default_search_core,
    log_search_diagnostics, merge_ranked_results, parse_action_keyword_query,
    parse_quick_entry_query, quick_entry_results, quick_entry_results_with_recents,
    ActionKeywordRoute, CachedSearchResults, EverythingSearchOptions, ProviderTier,
    QuickEntryCategory, QuickEntryRoute, SearchContext, SearchDiagnostics, SearchResult,
    SearchResultCache, SearchSource,
};
use crate::storage::{
    CustomCommand, ExclusionRule, Phrase, ResultAlias, StorageState, WebSearchTemplate,
};
use crate::{
    bool_setting, default_enabled_sources, enabled_sources_from_settings,
    read_everything_search_options, read_password_options, read_search_source_settings,
    read_search_weight_settings, read_tool_menu_alias, source_weights_from_settings,
    PasswordOptions, SearchWeightSettings, DEFAULT_TOOL_MENU_ALIAS,
};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub(crate) const SEARCH_RESULT_LIMIT: usize = 20;
pub(crate) const QUICK_ENTRY_RECENT_STORAGE_LIMIT: usize = 50;
pub(crate) const SEARCH_CACHE_MAX_ENTRIES: usize = 64;
pub(crate) const SEARCH_CACHE_TTL: Duration = Duration::from_secs(45);
const SEARCH_PROGRESS_EVENT: &str = "search-progress";
const SEARCH_ICONS_UPDATED_EVENT: &str = "search-icons-updated";

pub(crate) type SearchRequestTracker = Arc<AtomicU64>;
pub(crate) type SearchResultCacheStore = Arc<Mutex<SearchResultCache>>;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchProgressEvent {
    request_id: u64,
    results: Vec<SearchResult>,
    diagnostics: SearchDiagnostics,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchIconUpdate {
    result_id: String,
    icon_path: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SearchIconsUpdatedEvent {
    request_id: u64,
    icons: Vec<SearchIconUpdate>,
}

#[tauri::command]
pub fn search(query: String) -> Vec<SearchResult> {
    if query.trim().is_empty() {
        return Vec::new();
    }

    let enabled_sources = default_enabled_sources();
    let route = parse_action_keyword_query(&query);
    let enabled_sources = apply_action_keyword_route(&enabled_sources, &route);
    let password_options = PasswordOptions::default();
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
        password_options: Some(&password_options),
        exclusion_rules: None,
        source_weights: None,
        enabled_sources: &enabled_sources,
        everything_options: None,
    };
    if let Some(quick_entry_route) = parse_quick_entry_query(&query, DEFAULT_TOOL_MENU_ALIAS) {
        let mut results = quick_entry_results(&quick_entry_route, &context);
        icons::attach_cached_icons(&mut results);
        return results;
    }

    let execution = default_search_core().search_with_diagnostics(
        &route.query,
        &context,
        SEARCH_RESULT_LIMIT,
        false,
    );
    log_search_diagnostics(&execution.diagnostics);
    let mut results = execution.results;
    icons::attach_cached_icons(&mut results);
    results
}

#[tauri::command]
pub async fn search_with_recents(
    query: String,
    request_id: Option<u64>,
    app: AppHandle,
    storage: tauri::State<'_, StorageState>,
    search_requests: tauri::State<'_, SearchRequestTracker>,
    search_cache: tauri::State<'_, SearchResultCacheStore>,
) -> Result<Vec<SearchResult>, String> {
    let storage = storage.inner().clone();
    let search_requests = search_requests.inner().clone();
    let search_cache = search_cache.inner().clone();

    tauri::async_runtime::spawn_blocking(move || {
        search_with_recents_blocking(
            query,
            request_id,
            app,
            storage,
            search_requests,
            search_cache,
        )
    })
    .await
    .map_err(|error| format!("搜索任务失败：{error}"))?
}

fn search_with_recents_blocking(
    query: String,
    request_id: Option<u64>,
    app: AppHandle,
    storage: StorageState,
    search_requests: SearchRequestTracker,
    search_cache: SearchResultCacheStore,
) -> Result<Vec<SearchResult>, String> {
    let request_id = register_search_request(&search_requests, request_id);
    if !is_current_search_request(&search_requests, request_id) {
        return Ok(Vec::new());
    }
    if query.trim().is_empty() {
        return Ok(Vec::new());
    }

    let route = parse_action_keyword_query(&query);
    let mut routed_query = route.query.clone();
    let (
        recent_scores,
        query_selection_scores,
        pinned_scores,
        result_aliases,
        search_source_settings,
        search_weight_settings,
        everything_options,
        password_options,
        tool_menu_alias,
        custom_commands,
        phrases,
        selection_marks,
        todos,
        web_search_templates,
        recent_items,
        exclusion_rules,
        quick_entry_route,
    ) = {
        let storage = storage.lock().map_err(|_| "无法读取搜索数据".to_string())?;

        let smart_ranking_enabled = bool_setting(&storage, "search.smart_ranking.enabled", true)?;
        let recent_scores = if smart_ranking_enabled {
            storage.recent_scores().map_err(|error| error.to_string())?
        } else {
            HashMap::new()
        };
        let normalized_selection_query = normalize_selection_query(&routed_query);
        let query_selection_scores = if smart_ranking_enabled {
            storage
                .query_selection_scores(&normalized_selection_query)
                .map_err(|error| error.to_string())?
        } else {
            HashMap::new()
        };
        let pinned_scores = storage
            .pinned_result_scores()
            .map_err(|error| error.to_string())?;
        let result_aliases = storage
            .list_result_aliases()
            .map_err(|error| error.to_string())?;
        let search_source_settings = read_search_source_settings(&storage)?;
        let search_weight_settings = read_search_weight_settings(&storage)?;
        let everything_options = read_everything_search_options(&storage)?;
        let password_options = read_password_options(&storage)?;
        let tool_menu_alias = read_tool_menu_alias(&storage)?;
        let quick_entry_route = parse_quick_entry_query(&query, &tool_menu_alias);
        let custom_commands = if search_source_settings.system {
            storage
                .list_custom_commands()
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let phrases = if search_source_settings.phrase {
            storage.list_phrases().map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let selection_marks = if matches!(
            quick_entry_route.as_ref(),
            Some(QuickEntryRoute::Category {
                category: QuickEntryCategory::Mark,
                ..
            })
        ) {
            storage
                .list_selection_marks()
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let todos = if matches!(
            quick_entry_route.as_ref(),
            Some(QuickEntryRoute::Category {
                category: QuickEntryCategory::Todo,
                ..
            })
        ) {
            storage
                .list_todos(Some("all"), None)
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let web_search_templates = if search_source_settings.web_search {
            storage
                .list_web_search_templates()
                .map_err(|error| error.to_string())?
        } else {
            Vec::new()
        };
        let recent_items = storage
            .list_recent_items(QUICK_ENTRY_RECENT_STORAGE_LIMIT)
            .map_err(|error| error.to_string())?;
        let exclusion_rules = storage
            .list_exclusion_rules()
            .map_err(|error| error.to_string())?;

        (
            recent_scores,
            query_selection_scores,
            pinned_scores,
            result_aliases,
            search_source_settings,
            search_weight_settings,
            everything_options,
            password_options,
            tool_menu_alias,
            custom_commands,
            phrases,
            selection_marks,
            todos,
            web_search_templates,
            recent_items,
            exclusion_rules,
            quick_entry_route,
        )
    };

    if !is_current_search_request(&search_requests, request_id) {
        return Ok(Vec::new());
    }

    let enabled_sources = apply_action_keyword_route(
        &enabled_sources_from_settings(&search_source_settings),
        &route,
    );
    let source_weights = source_weights_from_settings(&search_weight_settings);
    if let Some(quick_entry_route) = quick_entry_route.as_ref() {
        let results = quick_entry_results_with_recents(
            quick_entry_route,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: Some(&selection_marks),
                todos: Some(&todos),
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            &recent_items,
        )
        .into_iter()
        .take(SEARCH_RESULT_LIMIT)
        .collect::<Vec<_>>();
        let diagnostics = cached_search_diagnostics(&query, results.len(), "quick-entry");
        log_search_diagnostics(&diagnostics);
        let results =
            finalize_search_results(results, Some(app), request_id, Some(search_requests));
        return Ok(results);
    }

    routed_query = normalize_tool_menu_query(&routed_query, &tool_menu_alias);
    let bypass_cache = is_tool_query(&routed_query);
    let cache_key = search_cache_key(
        &routed_query,
        &enabled_sources,
        &search_weight_settings,
        &everything_options,
        &recent_scores,
        &query_selection_scores,
        &pinned_scores,
        &result_aliases,
        &custom_commands,
        &phrases,
        &web_search_templates,
        &exclusion_rules,
    );

    if request_id == 0 {
        let execution = default_search_core().search_with_cancellation(
            &routed_query,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: None,
                todos: None,
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            SEARCH_RESULT_LIMIT,
            false,
            || false,
        );
        log_search_diagnostics(&execution.diagnostics);

        let results = finalize_search_results(execution.results, None, request_id, None);
        return Ok(results);
    }

    if bypass_cache {
        let execution = default_search_core().search_with_cancellation(
            &routed_query,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: None,
                todos: None,
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            SEARCH_RESULT_LIMIT,
            false,
            || !is_current_search_request(&search_requests, request_id),
        );
        log_search_diagnostics(&execution.diagnostics);
        let results = finalize_search_results(
            execution.results,
            Some(app),
            request_id,
            Some(search_requests),
        );
        return Ok(results);
    }

    let prioritize_files = should_prioritize_file_search(&routed_query, &route, &enabled_sources);

    if let Some(cached) = read_cached_search_results(&search_cache, &cache_key) {
        if prioritize_files && !cached.complete {
            return run_complete_search_with_cache(
                &routed_query,
                app,
                request_id,
                &search_requests,
                &search_cache,
                cache_key,
                recent_scores,
                query_selection_scores,
                pinned_scores,
                result_aliases,
                custom_commands,
                phrases,
                web_search_templates,
                password_options,
                exclusion_rules,
                everything_options,
                source_weights,
                enabled_sources,
            );
        }

        let tier = if cached.complete {
            "cache-complete"
        } else {
            "cache-fast"
        };
        let diagnostics = cached_search_diagnostics(&routed_query, cached.results.len(), tier);
        log_search_diagnostics(&diagnostics);

        let results = finalize_search_results(
            cached.results,
            Some(app.clone()),
            request_id,
            Some(search_requests.clone()),
        );
        if !cached.complete && is_current_search_request(&search_requests, request_id) {
            spawn_slow_search_progress(
                app,
                routed_query,
                request_id,
                search_requests,
                search_cache,
                cache_key,
                recent_scores,
                query_selection_scores,
                pinned_scores,
                result_aliases,
                custom_commands,
                phrases,
                web_search_templates,
                password_options,
                exclusion_rules,
                everything_options,
                source_weights,
                enabled_sources,
                results.clone(),
            );
        }

        return Ok(results);
    }

    if prioritize_files {
        return run_complete_search_with_cache(
            &routed_query,
            app,
            request_id,
            &search_requests,
            &search_cache,
            cache_key,
            recent_scores,
            query_selection_scores,
            pinned_scores,
            result_aliases,
            custom_commands,
            phrases,
            web_search_templates,
            password_options,
            exclusion_rules,
            everything_options,
            source_weights,
            enabled_sources,
        );
    }

    let execution = default_search_core().search_tier_with_cancellation(
        ProviderTier::Fast,
        &routed_query,
        &SearchContext {
            recent_scores: Some(&recent_scores),
            query_selection_scores: Some(&query_selection_scores),
            pinned_scores: Some(&pinned_scores),
            result_aliases: Some(&result_aliases),
            custom_commands: Some(&custom_commands),
            phrases: Some(&phrases),
            selection_marks: None,
            todos: None,
            web_search_templates: Some(&web_search_templates),
            password_options: Some(&password_options),
            exclusion_rules: Some(&exclusion_rules),
            source_weights: Some(&source_weights),
            enabled_sources: &enabled_sources,
            everything_options: Some(&everything_options),
        },
        SEARCH_RESULT_LIMIT,
        false,
        || !is_current_search_request(&search_requests, request_id),
    );
    log_search_diagnostics(&execution.diagnostics);
    let fast_results = finalize_search_results(
        execution.results.clone(),
        Some(app.clone()),
        request_id,
        Some(search_requests.clone()),
    );
    if !execution.diagnostics.cancelled && is_current_search_request(&search_requests, request_id) {
        write_cached_search_results(
            &search_cache,
            cache_key.clone(),
            fast_results.clone(),
            false,
        );
        spawn_slow_search_progress(
            app,
            routed_query,
            request_id,
            search_requests,
            search_cache,
            cache_key,
            recent_scores,
            query_selection_scores,
            pinned_scores,
            result_aliases,
            custom_commands,
            phrases,
            web_search_templates,
            password_options,
            exclusion_rules,
            everything_options,
            source_weights,
            enabled_sources,
            fast_results.clone(),
        );
    }

    Ok(fast_results)
}

fn run_complete_search_with_cache(
    query: &str,
    app: AppHandle,
    request_id: u64,
    search_requests: &SearchRequestTracker,
    search_cache: &SearchResultCacheStore,
    cache_key: String,
    recent_scores: HashMap<String, f32>,
    query_selection_scores: HashMap<String, f32>,
    pinned_scores: HashMap<String, f32>,
    result_aliases: Vec<ResultAlias>,
    custom_commands: Vec<CustomCommand>,
    phrases: Vec<Phrase>,
    web_search_templates: Vec<WebSearchTemplate>,
    password_options: PasswordOptions,
    exclusion_rules: Vec<ExclusionRule>,
    everything_options: EverythingSearchOptions,
    source_weights: HashMap<SearchSource, f32>,
    enabled_sources: std::collections::HashSet<SearchSource>,
) -> Result<Vec<SearchResult>, String> {
    let execution = default_search_core().search_with_cancellation(
        query,
        &SearchContext {
            recent_scores: Some(&recent_scores),
            query_selection_scores: Some(&query_selection_scores),
            pinned_scores: Some(&pinned_scores),
            result_aliases: Some(&result_aliases),
            custom_commands: Some(&custom_commands),
            phrases: Some(&phrases),
            selection_marks: None,
            todos: None,
            web_search_templates: Some(&web_search_templates),
            password_options: Some(&password_options),
            exclusion_rules: Some(&exclusion_rules),
            source_weights: Some(&source_weights),
            enabled_sources: &enabled_sources,
            everything_options: Some(&everything_options),
        },
        SEARCH_RESULT_LIMIT,
        false,
        || !is_current_search_request(search_requests, request_id),
    );
    log_search_diagnostics(&execution.diagnostics);
    let results = finalize_search_results(
        execution.results,
        Some(app),
        request_id,
        Some(search_requests.clone()),
    );
    if !execution.diagnostics.cancelled && is_current_search_request(search_requests, request_id) {
        write_cached_search_results(search_cache, cache_key, results.clone(), true);
    }

    Ok(results)
}

fn spawn_slow_search_progress(
    app: AppHandle,
    query: String,
    request_id: u64,
    search_requests: SearchRequestTracker,
    search_cache: SearchResultCacheStore,
    cache_key: String,
    recent_scores: HashMap<String, f32>,
    query_selection_scores: HashMap<String, f32>,
    pinned_scores: HashMap<String, f32>,
    result_aliases: Vec<ResultAlias>,
    custom_commands: Vec<CustomCommand>,
    phrases: Vec<Phrase>,
    web_search_templates: Vec<WebSearchTemplate>,
    password_options: PasswordOptions,
    exclusion_rules: Vec<ExclusionRule>,
    everything_options: EverythingSearchOptions,
    source_weights: HashMap<SearchSource, f32>,
    enabled_sources: std::collections::HashSet<SearchSource>,
    fast_results: Vec<SearchResult>,
) {
    tauri::async_runtime::spawn_blocking(move || {
        if !is_current_search_request(&search_requests, request_id) {
            return;
        }

        let execution = default_search_core().search_tier_with_cancellation(
            ProviderTier::Slow,
            &query,
            &SearchContext {
                recent_scores: Some(&recent_scores),
                query_selection_scores: Some(&query_selection_scores),
                pinned_scores: Some(&pinned_scores),
                result_aliases: Some(&result_aliases),
                custom_commands: Some(&custom_commands),
                phrases: Some(&phrases),
                selection_marks: None,
                todos: None,
                web_search_templates: Some(&web_search_templates),
                password_options: Some(&password_options),
                exclusion_rules: Some(&exclusion_rules),
                source_weights: Some(&source_weights),
                enabled_sources: &enabled_sources,
                everything_options: Some(&everything_options),
            },
            SEARCH_RESULT_LIMIT,
            false,
            || !is_current_search_request(&search_requests, request_id),
        );
        log_search_diagnostics(&execution.diagnostics);

        if execution.diagnostics.cancelled
            || execution.results.is_empty()
            || !is_current_search_request(&search_requests, request_id)
        {
            return;
        }

        let mut results = fast_results;
        results.extend(execution.results.clone());
        let mut results = merge_ranked_results(results, SEARCH_RESULT_LIMIT);
        icons::attach_cached_icons(&mut results);
        write_cached_search_results(&search_cache, cache_key, results.clone(), true);

        let _ = app.emit(
            SEARCH_PROGRESS_EVENT,
            SearchProgressEvent {
                request_id,
                results: results.clone(),
                diagnostics: execution.diagnostics,
            },
        );
        spawn_search_icon_resolution(app, request_id, search_requests, results);
    });
}

fn read_cached_search_results(
    cache: &SearchResultCacheStore,
    key: &str,
) -> Option<CachedSearchResults> {
    cache.lock().ok()?.get(key)
}

fn write_cached_search_results(
    cache: &SearchResultCacheStore,
    key: String,
    results: Vec<SearchResult>,
    complete: bool,
) {
    if let Ok(mut cache) = cache.lock() {
        cache.insert(key, CachedSearchResults { results, complete });
    }
}

fn finalize_search_results(
    mut results: Vec<SearchResult>,
    app: Option<AppHandle>,
    request_id: u64,
    search_requests: Option<SearchRequestTracker>,
) -> Vec<SearchResult> {
    icons::attach_cached_icons(&mut results);
    if let (Some(app), Some(search_requests)) = (app, search_requests) {
        if request_id != 0 {
            spawn_search_icon_resolution(app, request_id, search_requests, results.clone());
        }
    }
    results
}

fn spawn_search_icon_resolution(
    app: AppHandle,
    request_id: u64,
    search_requests: SearchRequestTracker,
    results: Vec<SearchResult>,
) {
    let requests = icons::pending_icon_requests(&results, 30);
    if requests.is_empty() {
        return;
    }

    tauri::async_runtime::spawn_blocking(move || {
        let mut updates = Vec::new();
        for request in requests {
            if !is_current_search_request(&search_requests, request_id) {
                return;
            }

            if let Some(icon_path) = icons::resolve_icon_request(&request) {
                updates.push(SearchIconUpdate {
                    result_id: request.result_id,
                    icon_path,
                });
            }
        }

        if updates.is_empty() || !is_current_search_request(&search_requests, request_id) {
            return;
        }

        let _ = app.emit(
            SEARCH_ICONS_UPDATED_EVENT,
            SearchIconsUpdatedEvent {
                request_id,
                icons: updates,
            },
        );
    });
}

fn search_cache_key(
    query: &str,
    sources: &std::collections::HashSet<SearchSource>,
    weights: &SearchWeightSettings,
    everything_options: &EverythingSearchOptions,
    recent_scores: &HashMap<String, f32>,
    query_selection_scores: &HashMap<String, f32>,
    pinned_scores: &HashMap<String, f32>,
    result_aliases: &[ResultAlias],
    custom_commands: &[CustomCommand],
    phrases: &[Phrase],
    web_search_templates: &[WebSearchTemplate],
    exclusion_rules: &[ExclusionRule],
) -> String {
    // 直接写入单个复用缓冲区，避免每个字段先 collect 成 Vec<String> 再 join、
    // 以及外层 format! 收集 12 个 String 实参的多次中间分配。输出与旧实现逐字节一致，
    // 由 search_cache_key_* / everything_options_change_search_cache_key 等测试锁定。
    use std::fmt::Write as _;

    let mut key = String::with_capacity(256);
    let _ = write!(key, "q={}", query.trim().to_lowercase());
    key.push_str("|src=");
    append_search_source_signature(&mut key, sources);
    key.push_str("|w=");
    append_search_weight_signature(&mut key, weights);
    key.push_str("|everything=");
    append_everything_options_signature(&mut key, everything_options);
    key.push_str("|recent=");
    append_scores_signature(&mut key, recent_scores);
    key.push_str("|learned=");
    append_scores_signature(&mut key, query_selection_scores);
    key.push_str("|pinned=");
    append_scores_signature(&mut key, pinned_scores);
    key.push_str("|alias=");
    append_result_aliases_signature(&mut key, result_aliases);
    key.push_str("|cmd=");
    append_custom_commands_signature(&mut key, custom_commands);
    key.push_str("|phrase=");
    append_phrases_signature(&mut key, phrases);
    key.push_str("|web=");
    append_web_search_templates_signature(&mut key, web_search_templates);
    key.push_str("|exclude=");
    append_exclusion_rules_signature(&mut key, exclusion_rules);
    key
}

// 以下 append_* 直接写入 search_cache_key 的缓冲区，输出与旧 *_signature 实现
// （collect::<Vec<_>>() + join("|")）逐字节一致：用 `|` 作元素分隔符，即在除首个
// 之外的每个元素前写入一个分隔符。

fn append_search_source_signature(
    key: &mut String,
    sources: &std::collections::HashSet<SearchSource>,
) {
    use std::fmt::Write as _;
    let _ = write!(
        key,
        "{}{}{}{}{}{}{}{}",
        bool_digit(sources.contains(&SearchSource::Apps)),
        bool_digit(sources.contains(&SearchSource::Files)),
        bool_digit(sources.contains(&SearchSource::Calculator)),
        bool_digit(sources.contains(&SearchSource::System)),
        bool_digit(sources.contains(&SearchSource::Ai)),
        bool_digit(sources.contains(&SearchSource::Phrase)),
        bool_digit(sources.contains(&SearchSource::WebSearch)),
        bool_digit(sources.contains(&SearchSource::Tools))
    );
}

fn append_search_weight_signature(key: &mut String, settings: &SearchWeightSettings) {
    use std::fmt::Write as _;
    let _ = write!(
        key,
        "{:.2},{:.2},{:.2},{:.2},{:.2},{:.2},{:.2},{:.2}",
        settings.apps,
        settings.files,
        settings.calculator,
        settings.system,
        settings.ai,
        settings.phrase,
        settings.web_search,
        settings.tools
    );
}

fn append_everything_options_signature(key: &mut String, options: &EverythingSearchOptions) {
    use std::fmt::Write as _;
    let _ = write!(
        key,
        "path={},content={}",
        bool_digit(options.full_path),
        bool_digit(options.search_content)
    );
}

fn append_scores_signature(key: &mut String, scores: &HashMap<String, f32>) {
    use std::fmt::Write as _;
    let mut entries = scores
        .iter()
        .map(|(id, score)| format!("{id}:{score:.3}"))
        .collect::<Vec<_>>();
    entries.sort();
    for (index, entry) in entries.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(key, "{entry}");
    }
}

fn append_result_aliases_signature(key: &mut String, aliases: &[ResultAlias]) {
    use std::fmt::Write as _;
    for (index, alias) in aliases.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(
            key,
            "{}:{}:{}:{}",
            alias.normalized_alias, alias.result_id, alias.kind, alias.updated_at
        );
    }
}

fn append_custom_commands_signature(key: &mut String, commands: &[CustomCommand]) {
    use std::fmt::Write as _;
    for (index, command) in commands.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(key, "{}:{}", command.id, command.updated_at);
    }
}

fn append_phrases_signature(key: &mut String, phrases: &[Phrase]) {
    use std::fmt::Write as _;
    for (index, phrase) in phrases.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(
            key,
            "{}:{}:{}",
            phrase.id, phrase.updated_at, phrase.use_count
        );
    }
}

fn append_web_search_templates_signature(key: &mut String, templates: &[WebSearchTemplate]) {
    use std::fmt::Write as _;
    for (index, template) in templates.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(
            key,
            "{}:{}:{}:{}",
            template.id, template.keyword, template.updated_at, template.url_template
        );
    }
}

fn append_exclusion_rules_signature(key: &mut String, rules: &[ExclusionRule]) {
    use std::fmt::Write as _;
    for (index, rule) in rules.iter().enumerate() {
        if index > 0 {
            key.push('|');
        }
        let _ = write!(key, "{}:{}:{}", rule.id, rule.match_type, rule.updated_at);
    }
}

fn bool_digit(value: bool) -> &'static str {
    if value {
        "1"
    } else {
        "0"
    }
}

pub(crate) fn normalize_selection_query(query: &str) -> String {
    query
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn register_search_request(search_requests: &SearchRequestTracker, request_id: Option<u64>) -> u64 {
    let request_id = request_id.unwrap_or_default();
    if request_id > 0 {
        search_requests.fetch_max(request_id, Ordering::Relaxed);
    }

    request_id
}

fn is_current_search_request(search_requests: &SearchRequestTracker, request_id: u64) -> bool {
    request_id == 0 || search_requests.load(Ordering::Relaxed) == request_id
}

fn normalize_tool_menu_query(query: &str, _menu_alias: &str) -> String {
    query.to_string()
}

fn is_tool_query(query: &str) -> bool {
    matches!(
        query
            .split_whitespace()
            .next()
            .map(str::to_ascii_lowercase)
            .as_deref(),
        Some("enc" | "dec" | "pwd" | "time")
    )
}

fn should_prioritize_file_search(
    query: &str,
    route: &ActionKeywordRoute,
    enabled_sources: &std::collections::HashSet<SearchSource>,
) -> bool {
    if !enabled_sources.contains(&SearchSource::Files) {
        return false;
    }

    if route
        .sources
        .as_ref()
        .is_some_and(|sources| sources.len() == 1 && sources.contains(&SearchSource::Files))
    {
        return true;
    }

    if enabled_sources.len() == 1 {
        return true;
    }

    looks_like_file_query(query)
}

fn looks_like_file_query(query: &str) -> bool {
    let trimmed = query.trim();
    if trimmed.chars().count() < 2 {
        return false;
    }

    let path_like = trimmed.contains('\\')
        || trimmed.contains('/')
        || trimmed.starts_with('.')
        || trimmed.starts_with('~')
        || Path::new(trimmed).is_absolute();
    if path_like {
        return true;
    }

    let Some(last_token) = trimmed.split_whitespace().last() else {
        return false;
    };

    let Some((stem, extension)) = last_token.rsplit_once('.') else {
        return false;
    };

    !stem.is_empty()
        && extension.len() >= 2
        && extension.len() <= 8
        && extension
            .chars()
            .all(|character| character.is_ascii_alphanumeric())
}

#[cfg(test)]
mod tests {
    use crate::SearchSourceSettings;

    use super::*;

    #[test]
    fn file_intent_queries_prioritize_complete_search() {
        let all_sources = std::collections::HashSet::from([
            SearchSource::Apps,
            SearchSource::Files,
            SearchSource::System,
        ]);
        let file_route = parse_action_keyword_query("file notes");
        let app_route = parse_action_keyword_query("app notes");
        let plain_route = parse_action_keyword_query("notes");

        assert!(should_prioritize_file_search(
            &file_route.query,
            &file_route,
            &apply_action_keyword_route(&all_sources, &file_route)
        ));
        assert!(!should_prioritize_file_search(
            &app_route.query,
            &app_route,
            &apply_action_keyword_route(&all_sources, &app_route)
        ));
        assert!(!should_prioritize_file_search(
            &plain_route.query,
            &plain_route,
            &all_sources
        ));
        assert!(should_prioritize_file_search(
            r"C:\work\notes",
            &plain_route,
            &all_sources
        ));
        assert!(should_prioritize_file_search(
            "report.pdf",
            &plain_route,
            &all_sources
        ));
    }

    #[test]
    fn file_intent_requires_file_source_enabled() {
        let app_sources = std::collections::HashSet::from([SearchSource::Apps]);
        let file_route = parse_action_keyword_query("file notes");

        assert!(!should_prioritize_file_search(
            &file_route.query,
            &file_route,
            &app_sources
        ));
    }

    #[test]
    fn everything_options_change_search_cache_key() {
        let sources = default_enabled_sources();
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };
        let default_key = search_cache_key(
            "easy",
            &sources,
            &weights,
            &EverythingSearchOptions::default(),
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );
        let full_path_key = search_cache_key(
            "easy",
            &sources,
            &weights,
            &EverythingSearchOptions {
                full_path: true,
                search_content: false,
            },
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );

        assert_ne!(default_key, full_path_key);
    }

    #[test]
    fn search_request_tracker_keeps_newest_request_current() {
        let tracker = Arc::new(AtomicU64::new(0));

        let first = register_search_request(&tracker, Some(1));
        assert_eq!(first, 1);
        assert!(is_current_search_request(&tracker, first));

        let second = register_search_request(&tracker, Some(2));
        assert_eq!(second, 2);
        assert!(!is_current_search_request(&tracker, first));
        assert!(is_current_search_request(&tracker, second));

        let late_first = register_search_request(&tracker, Some(1));
        assert_eq!(late_first, 1);
        assert_eq!(tracker.load(Ordering::Relaxed), 2);
        assert!(!is_current_search_request(&tracker, late_first));
    }

    #[test]
    fn selection_query_normalization_collapses_case_and_spacing() {
        assert_eq!(normalize_selection_query("  Code   Editor "), "code editor");
    }

    #[test]
    fn search_cache_key_changes_when_local_search_inputs_change() {
        let source_settings = SearchSourceSettings {
            apps: true,
            files: true,
            calculator: true,
            system: true,
            ai: true,
            phrase: true,
            web_search: true,
            tools: true,
        };
        let sources = enabled_sources_from_settings(&source_settings);
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };
        let recent_scores = HashMap::from([("app:one".into(), 0.2)]);
        let changed_recent_scores = HashMap::from([("app:one".into(), 0.5)]);
        let query_selection_scores = HashMap::from([("app:two".into(), 0.35)]);

        let first = search_cache_key(
            "Code",
            &sources,
            &weights,
            &EverythingSearchOptions::default(),
            &recent_scores,
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );
        let second = search_cache_key(
            "Code",
            &sources,
            &weights,
            &EverythingSearchOptions::default(),
            &changed_recent_scores,
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );

        assert_ne!(first, second);
        assert_eq!(
            first,
            search_cache_key(
                " code ",
                &sources,
                &weights,
                &EverythingSearchOptions::default(),
                &recent_scores,
                &HashMap::new(),
                &HashMap::new(),
                &[],
                &[],
                &[],
                &[],
                &[]
            )
        );
        assert_ne!(
            first,
            search_cache_key(
                "Code",
                &sources,
                &weights,
                &EverythingSearchOptions::default(),
                &recent_scores,
                &query_selection_scores,
                &HashMap::new(),
                &[],
                &[],
                &[],
                &[],
                &[]
            )
        );
    }

    #[test]
    fn search_cache_key_changes_when_action_keyword_filters_sources() {
        let source_settings = SearchSourceSettings {
            apps: true,
            files: true,
            calculator: true,
            system: true,
            ai: true,
            phrase: true,
            web_search: true,
            tools: true,
        };
        let all_sources = enabled_sources_from_settings(&source_settings);
        let app_sources = std::collections::HashSet::from([SearchSource::Apps]);
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };

        let all_key = search_cache_key(
            "code",
            &all_sources,
            &weights,
            &EverythingSearchOptions::default(),
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );
        let app_key = search_cache_key(
            "code",
            &app_sources,
            &weights,
            &EverythingSearchOptions::default(),
            &HashMap::new(),
            &HashMap::new(),
            &HashMap::new(),
            &[],
            &[],
            &[],
            &[],
            &[],
        );

        assert_ne!(all_key, app_key);
    }

    // 锁定 0.2.4 验收标准：改自定义命令/短语/网页模板/隐藏规则/别名后，cache_key 必须变化，
    // 下一次搜索才会立即反映新配置而非返回 TTL 内旧结果。任何「简化 cache_key 输入集合」
    // 的回退都会让这些断言失败。
    #[test]
    fn search_cache_key_changes_when_config_lists_change() {
        let sources = default_enabled_sources();
        let weights = SearchWeightSettings {
            apps: 1.0,
            files: 1.0,
            calculator: 1.0,
            system: 1.0,
            ai: 1.0,
            phrase: 1.0,
            web_search: 1.0,
            tools: 1.0,
        };
        let options = EverythingSearchOptions::default();
        let empty = HashMap::new();

        let key = |aliases: &[ResultAlias],
                   commands: &[CustomCommand],
                   phrases: &[Phrase],
                   templates: &[WebSearchTemplate],
                   rules: &[ExclusionRule]| {
            search_cache_key(
                "code", &sources, &weights, &options, &empty, &empty, &empty, aliases, commands,
                phrases, templates, rules,
            )
        };

        let baseline = key(&[], &[], &[], &[], &[]);

        let alias = vec![ResultAlias {
            alias: "ide".into(),
            normalized_alias: "ide".into(),
            result_id: "app:vscode".into(),
            kind: "app".into(),
            title: "Visual Studio Code".into(),
            target: r"C:\Apps\Code.exe".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];
        let command = vec![CustomCommand {
            id: "custom-command:docs".into(),
            name: "Docs".into(),
            command_type: "url".into(),
            target: "https://example.com".into(),
            shell: None,
            keep_window: None,
            execution_policy: None,
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];
        let phrase = vec![Phrase {
            id: "phrase:greeting".into(),
            title: "Greeting".into(),
            text: "Hello".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
            use_count: 0,
        }];
        let template = vec![WebSearchTemplate {
            id: "web-search:rs".into(),
            keyword: "rs".into(),
            name: "Rust".into(),
            url_template: "https://example.com/?q={query}".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];
        let rule = vec![ExclusionRule {
            id: "exclusion-rule:id:appnotepad".into(),
            match_type: "id".into(),
            pattern: "app:notepad".into(),
            created_at: "2026-06-01T00:00:00.000Z".into(),
            updated_at: "2026-06-01T00:00:00.000Z".into(),
        }];

        assert_ne!(baseline, key(&alias, &[], &[], &[], &[]));
        assert_ne!(baseline, key(&[], &command, &[], &[], &[]));
        assert_ne!(baseline, key(&[], &[], &phrase, &[], &[]));
        assert_ne!(baseline, key(&[], &[], &[], &template, &[]));
        assert_ne!(baseline, key(&[], &[], &[], &[], &rule));

        // 同一条命令 updated_at 变化也要改 key（编辑 target 后立即反映）。
        let mut edited_command = command.clone();
        edited_command[0].updated_at = "2026-06-02T00:00:00.000Z".into();
        assert_ne!(
            key(&[], &command, &[], &[], &[]),
            key(&[], &edited_command, &[], &[], &[])
        );
    }
}
