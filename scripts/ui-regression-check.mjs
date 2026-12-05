import { readFile } from "node:fs/promises";

/**
 * UI Regression Check
 *
 * This script verifies that key UI patterns and functionality remain intact.
 * It supports checking code in multiple files (for refactored code).
 *
 * Each check can have:
 * - file: single file to check (legacy)
 * - files: array of files to check (new - checks if pattern exists in ANY of the files)
 * - patterns: array of strings that must exist
 * - absentPatterns: array of strings that must NOT exist
 */

const checks = [
  {
    file: "src/App.tsx",
    label: "main window keeps launcher, ai, and settings containers distinct",
    patterns: [
      '? "settingsPage"',
      '"launcherPage aiPage"',
      '"launcherPage contextMode"',
      ': "launcherPage"',
      'viewMode === "launcher"',
      'viewMode === "ai"',
    ],
  },
  {
    files: ["src/App.tsx", "src/constants/appConstants.ts"],
    label: "settings navigation exposes expected sections",
    patterns: [
      '{ id: "general"',
      '{ id: "search"',
      '{ id: "commands"',
      '{ id: "phrases"',
      '{ id: "webSearch"',
      '{ id: "exclusions"',
      '{ id: "backup"',
    ],
  },
  {
    files: ["src/App.tsx", "src/utils/resultContextDispatcher.ts", "src/hooks/useResultActions.ts"],
    label: "core result actions remain available through context menu",
    patterns: [
      "openResultContextMenu(result)",
      "contextActionsForResult(",
      "openResultParent(result)",
      "runResultAsAdmin(result)",
      "hideResultFromSearch(result)",
      "revealResultPath(result)",
      "deleteResultPath(result)",
      "openShortcutTargetParent(result)",
      "runResultAsUser(result)",
      "copyFileResult(result)",
      "openResultWithDialog(result)",
      "openTerminalAtResult(result)",
      "openResultWithConfiguredEditor(result)",
      "open_configured_editor",
      "addQuickAccess",
      "removeQuickAccess",
      "set_quick_access",
    ],
  },
  {
    files: ["src/App.tsx", "src/components/settings/ExclusionsSection.tsx", "src/components/settings/CommandsSection.tsx", "src/components/settings/PhrasesSection.tsx", "src/components/settings/BackupSection.tsx"],
    label: "settings guidance blocks remain mounted",
    patterns: ["everythingStatusGuide", "configGuide", "exclusionGuide", "settingsHint"],
  },
  {
    file: "src/App.tsx",
    label: "configured editor settings remain mounted",
    patterns: ["file.editor.path", "folder.editor.path", "文件编辑器", "用配置编辑器打开"],
  },
  {
    files: [
      "src/App.tsx",
      "src/components/selection/SelectionAssistantApp.tsx",
      "src/components/selection/SelectionPickerView.tsx",
      "src/components/selection/SelectionResultView.tsx",
      "src/components/selection/hooks/useSelectionAssistantChat.ts",
    ],
    label: "selection assistant stays in the dedicated window flow",
    patterns: [
      'if (label === "selection")',
      'if (label === "reminder")',
      "return <TodoReminderApp />",
      "selectionAssistantShell picker",
      "selectionAssistantShell result",
      "list_visible_ai_selection_actions",
      "send_ai_selection_message",
      "hide_selection_window",
    ],
  },
  {
    files: ["src/App.tsx", "src/utils/quickEntryUtils.ts", "src/hooks/useResultActions.ts"],
    label: "quick entry results keep enter behavior",
    patterns: [
      "isQuickEntryCategoryResult(result)",
      "isQuickEntryWebTemplateResult(result)",
      "quickEntryCategoryQuery(result, toolMenuAlias)",
      "webTemplateQueryFromResult(result, toolMenuAlias)",
      "quickEntryToolQueryFromResult(result, toolMenuAlias)",
      'return command ? `${entryAlias}tools ${command} ` : null',
      'result.id.startsWith("tool-entry:")',
      'return "进入"',
      "快捷入口 Alias",
    ],
  },
  {
    files: [
      "src/App.tsx",
      "src/components/todo/TodoDraftPanel.tsx",
      "src/hooks/useTodoActions.ts",
      "src/utils/navigationHandlers.ts",
    ],
    label: "todo quick draft keeps keyboard save and reminder preview flow",
    patterns: [
      "handleTodoDraftNavigation",
      "openTodoDraftFromQuery",
      "saveTodoDraft",
      "todoDraftPanel",
      "todoDraftReminderPreview",
      "parseTodoNewQuery",
    ],
  },
  {
    files: ["src/App.tsx", "src/types/common.ts", "src/utils/navigationHandlers.ts", "src/utils/slashBoardUtils.ts", "src/hooks/useSearchInputEffects.ts"],
    label: "slash board keeps two-column scoped preview flow",
    patterns: [
      "type SlashBoardScope",
      "type SlashBoardScopeSetting",
      "slashBoardActive",
      "visibleSlashBoardScopes.map",
      "slashBoardRail",
      "slashBoardPane",
      "invokeSlashBoardSearch",
      "slashBoardPreviewQueries",
      "slashBoardStaticResults",
      "settingsSearchResult",
      "mergeSlashBoardResultGroups",
      "nextSlashBoardScope",
      "slashBoardScopesFromSettings",
      'event.key === "ArrowRight"',
      'event.key === "ArrowLeft"',
      "!slashBoardActive && (contextSession || query.trim().length > 0)",
    ],
  },
  {
    files: ["src/App.tsx", "src/components/settings/SlashBoardSection.tsx", "src/hooks/useAppDataLoader.ts", "src/hooks/useToolSettingsActions.ts", "src/utils/equality.ts"],
    label: "slash board menu settings can hide and reorder scopes",
    patterns: [
      "slash.board.scopes",
      "Slash Board 菜单",
      "saveSlashBoardScopeSettings",
      "updateSlashBoardScopeVisibility",
      "useSortableList",
      "handleSlashBoardScopePointerDown",
      "handleSlashBoardScopePointerEnter",
      "slashBoardSettingsOrder",
      "slashBoardSettingsHandle",
      "onPointerEnter",
      "normalizeSlashBoardScopeSettings",
      "至少保留一个范围",
    ],
  },
  {
    file: "src/styles.css",
    label: "slash board keeps compact rail and dense results",
    patterns: [
      ".slashBoard",
      "grid-template-columns: 108px minmax(0, 1fr)",
      ".slashBoardRail",
      ".slashBoardScope",
      ".slashBoardPane",
      ".slashBoardResultItem",
      "min-height: 38px",
      ".slashBoardSettingsList",
      "grid-auto-flow: column",
    ],
  },
  {
    file: "src/styles.css",
    label: "result list keeps bottom radius clipping",
    patterns: [".launcherPage", "overflow: hidden", ".resultList", "border-radius: 0 0 9px 9px"],
  },
  {
    file: "src/styles.css",
    label: "settings layout keeps scrollable content and compact nav",
    patterns: [
      ".settingsPane",
      "grid-template-columns: 168px minmax(0, 1fr)",
      ".settingsNavQuick",
      ".settingsNavSearchResults",
      ".settingsContent",
      "overflow: auto",
    ],
  },
  {
    file: "src/styles.css",
    label: "button and guide styles use existing palette variables",
    patterns: [
      "var(--color-accent)",
      "var(--color-surface-subtle)",
      "var(--color-danger-soft)",
      ".configGuide",
    ],
  },
  {
    files: ["src/App.tsx", "src/utils/settingsUtils.ts", "src/hooks/useResultActions.ts", "src/hooks/useSettingsPanelNavigation.ts", "src/styles.css"],
    label: "settings shortcut plan H1 keeps direct settings navigation and return state",
    patterns: [
      "const settingsQuickTargets",
      'keywords: ["快捷键", "hotkey", "shortcut", "启动器", "launcher", "option shortcut"]',
      'focusId: "aiProviderName"',
      'focusId: "everythingOptions"',
      'focusId: "importPath"',
      "const hasSettingsSearchQuery = settingsSearchQuery.trim().length > 0;",
      'className="settingsNavQuick"',
      'className="settingsNavSearchResults"',
      "settingsLauncherResults(query",
      'const prefixes = ["option", "options", "设置", "配置"]',
      "settingsTargetFromResult(result,",
      "settingsReturnSnapshotRef",
      "setContextSession(snapshot.contextSession)",
      "setSlashBoardScope(snapshot.slashBoardScope)",
      'scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" })',
      "settingsFocusHighlight",
    ],
  },
  {
    files: ["src/App.tsx", "src/utils/contextActionUtils.ts", "src/utils/resultContextDispatcher.ts", "src/hooks/useActionNoticeActions.ts", "src/hooks/useResultActions.ts"],
    label: "settings shortcut plan H2 keeps context configuration actions and guarded undo",
    patterns: [
      "contextActionsForResult(",
      'title: "设为 Everything 程序"',
      'title: "设为文件编辑器"',
      'title: "保存为自定义命令"',
      'title: "保存为短语"',
      'title: "隐藏此目录下结果"',
      "hideResultFromSearch(result)",
      "saveResultAsCustomCommand(result)",
      "set_everything_exe_path",
      'key: "file.editor.path"',
      'await invoke<CustomCommand>("save_custom_command"',
      'await invoke<Phrase>("save_phrase"',
      'label: "查看设置"',
      'label: "撤销"',
      'setActionMessage("当前内容已变化，无法撤销")',
    ],
  },
  {
    files: ["src/App.tsx", "src/utils/shortcutUtils.ts", "src/components/settings/shared/ShortcutRecorder.tsx", "src/hooks/useActionNoticeActions.ts"],
    label: "settings shortcut plan H3 keeps shortcut recording UI, conflicts, and undo",
    patterns: [
      "ShortcutRecorder",
      'await invoke("begin_shortcut_recording", { target });',
      'await invoke("finish_shortcut_recording", { target });',
      'void invoke("finish_shortcut_recording", { target });',
      "shortcutConflictMessage",
      "主快捷键与 AI 快捷键冲突，请先修改 AI 快捷键",
      'id: "restoreShortcut"',
      'await applyShortcut(action.target, action.shortcut, "已撤销快捷键恢复默认");',
      'applyShortcut("launcher", shortcutInput, "主快捷键已更新")',
      'applyShortcut("ai", aiShortcutInput, "AI 快捷键已更新")',
      'event.key === " " || lowerKey === "spacebar"',
    ],
  },
  {
    files: ["src-tauri/src/lib.rs", "src-tauri/src/commands/shortcut_cmd.rs"],
    label: "settings shortcut plan H3 unregisters shortcuts while recording and restores registration",
    patterns: [
      "fn begin_shortcut_recording(",
      "fn finish_shortcut_recording(",
      "unregister_recording_shortcut",
      "restore_recording_shortcut",
      "apply_launcher_shortcut",
      "apply_ai_shortcut",
      "app.global_shortcut().register(new_shortcut)",
      "app.global_shortcut()",
      ".unregister(shortcut)",
      ".register(shortcut)",
      "disable_windows_system_menu(window)",
      "WS_SYSMENU",
      "install_windows_system_menu_guard(hwnd)",
      "windows_system_menu_guard_wndproc",
      "GWLP_WNDPROC",
      "WM_SYSCOMMAND",
      "SC_KEYMENU",
    ],
  },
  {
    file: "src-tauri/src/shortcut.rs",
    label: "settings shortcut plan H3 keeps shortcut normalization and single-key guardrails",
    patterns: [
      "pub fn normalize_shortcut_label",
      "快捷键不能为空，例如 Alt+1",
      "除 F1-F24、PrintScreen、Pause、Insert、ScrollLock 外，单键快捷键需要搭配 Ctrl、Alt、Shift 或 Win",
      'normalize_shortcut_label("Ctrl，Alt，K").unwrap()',
      'normalize_shortcut_label("f12").unwrap()',
      'normalize_shortcut_label("f25").is_err()',
    ],
  },
  {
    files: ["src/App.tsx", "src/components/settings/shared/OrderControls.tsx", "src/components/settings/AiAssistantSection.tsx", "src/components/settings/SlashBoardSection.tsx", "src/components/settings/SelectionSection.tsx", "src/utils/navigationUtils.ts", "src/utils/orderNoticeUtils.ts"],
    label: "settings shortcut plan H4 keeps drag, button, keyboard, and undoable ordering",
    patterns: [
      "function OrderControls",
      "function isSortModeToggleKey",
      'return key === " " || key === "Space" || key === "Spacebar";',
      "handleSlashBoardScopeSortKeyDown",
      "handleAiAssistantSortKeyDown",
      "handleSelectionActionSortKeyDown",
      "saveSlashBoardScopeSettings",
      "saveAiAssistantOrder",
      "saveSelectionActionOrder",
      "draggedSlashBoardScope === setting.id",
      "draggedAiAssistantId === assistant.id",
      "draggedSelectionActionId === action.assistantId",
      'moveAndClose("home")',
      'moveAndClose("end")',
      '"restoreAiAssistantOrder"',
      '"restoreSelectionActionOrder"',
    ],
  },
  {
    files: ["src/App.tsx", "src/components/settings/AiAssistantSection.tsx", "src/constants/appConstants.ts", "src/hooks/useAiAssistantActions.ts", "src/hooks/useActionNoticeActions.ts", "src/utils/aiTemplateUtils.ts"],
    label: "settings shortcut plan H5 keeps AI prompt template drafts, custom templates, and guarded undo",
    patterns: [
      "CUSTOM_AI_PROMPT_TEMPLATES_SETTING_KEY",
      "aiPromptTemplates",
      "applyAiPromptDraftWithUndo",
      'id: "restoreAiPromptDraft"',
      "saveCustomAiPromptTemplates",
      'id: "restoreCustomAiPromptTemplates"',
      "customAiPromptTemplatesEqual",
      "已保存自定义提示词模板",
      "已清空自定义提示词模板",
      'label: "清空自定义"',
      'data-settings-focus="aiPrompt"',
    ],
  },
  {
    files: ["src/App.tsx", "src/components/settings/shared/TemplatePickerActions.tsx", "src/constants/appConstants.ts"],
    label: "settings shortcut plan keeps local preferences in SQLite settings instead of browser storage",
    patterns: [
      "TEMPLATE_PICKER_RECENT_SETTING_PREFIX",
      "CUSTOM_AI_PROMPT_TEMPLATES_SETTING_KEY",
      'invoke<string | null>("get_setting"',
      'void invoke("set_setting"',
    ],
    absentPatterns: ["localStorage", "sessionStorage"],
  },
  {
    file: "src-tauri/src/lib.rs",
    label: "settings shortcut plan H5 exports and validates AI prompt templates without local secrets",
    patterns: [
      '"ai.prompt.custom_templates"',
      "fn validate_custom_ai_prompt_templates",
      "ai.prompt.custom_templates 必须是 JSON 数组",
      "ai.prompt.custom_templates 模板 id 不能重复",
      "ai.prompt.custom_templates 模板名称不能重复",
      "fn exportable_settings_include_templates_without_sensitive_or_machine_local_keys()",
      'assert!(!EXPORTABLE_SETTING_KEYS.contains(&"ai.api_key"));',
      "key.starts_with(\"ui.template_picker_recent.\")",
    ],
  },
  {
    files: ["src/App.tsx", "src/components/settings/WebSearchSection.tsx", "src/utils/conflictUtils.ts", "src/constants/appConstants.ts", "src/hooks/useWebSearchTemplateActions.ts", "src/hooks/useActionNoticeActions.ts", "src/utils/urlUtils.ts"],
    label: "settings shortcut plan H6 keeps web search template candidates, conflicts, and guarded undo",
    patterns: [
      "webSearchTemplatePresets",
      "createWebSearchTemplateFromClipboardUrl",
      "webSearchTemplateCandidatesFromUrl",
      "applyWebSearchUrlCandidate",
      "webSearchKeywordConflictSources",
      'id: "restoreWebSearchTemplateDraft"',
      'id: "undoWebSearchTemplateDelete"',
      "idConflict || keywordConflict",
      "关键词已被网页模板使用",
      'data-settings-focus="webSearchKeyword"',
      'aria-label="搜索 URL 参数候选"',
      'disabled: webSearchKeywordHasBlockingConflict',
    ],
  },
  {
    files: ["src-tauri/src/storage/templates.rs", "src-tauri/src/storage/tests.rs"],
    label: "settings shortcut plan H6 keeps web search keyword uniqueness enforced in storage",
    patterns: [
      "pub fn upsert_web_search_template",
      "SELECT id FROM web_search_templates WHERE lower(keyword) = lower(?1)",
      "网页搜索关键词已存在",
      "fn web_search_template_rejects_invalid_fields_and_duplicate_keywords()",
    ],
  },
  {
    files: ["src/App.tsx", "src/components/settings/BackupSection.tsx", "src/utils/exclusionUtils.ts", "src/utils/pathUtils.ts", "src/types/settings.ts", "src/hooks/useExclusionRuleActions.ts", "src/hooks/useActionNoticeActions.ts"],
    label: "settings shortcut plan H7 keeps exclusion migration UI and JSON import/export path handling",
    patterns: [
      'type StoredExclusionMatchType = ExclusionMatchType | "result_id" | "path_pattern";',
      "function normalizeExclusionMatchType",
      'return pattern.includes("*") || pattern.includes("?") ? "glob" : "prefix";',
      "function pathPatternWithWindowsWildcard",
      "function escapeGlobLiteral",
      'id: "undoExclusionRuleDelete"',
      'id: "restoreExclusionRuleDraft"',
      'focusId="importPath"',
      'accepts={["json"]}',
      "applyImportPathWithUndo",
      "lastExportPath",
      "droppable={false}",
      "copyLastExportPath",
      "openLastExportDir",
    ],
  },
  {
    files: ["src-tauri/src/storage/validate.rs", "src-tauri/src/storage/tests.rs"],
    label: "settings shortcut plan H7 keeps exclusion rule legacy type normalization",
    patterns: [
      "fn normalize_exclusion_match_type",
      "fn legacy_exclusion_match_type_for",
      '"result_id" => "id".into()',
      '"path_pattern" => {',
      '"prefix" | "glob" => "path_pattern"',
      "排除规则类型只能是 id、prefix 或 glob",
      "fn exclusion_rule_add_update_delete_roundtrip()",
    ],
  },
  {
    files: ["src-tauri/src/search/scoring.rs", "src-tauri/src/search/tests.rs"],
    label: "settings shortcut plan H7 keeps legacy exclusion matching and escaped glob behavior",
    patterns: [
      '"id" | "result_id" => rule.pattern.eq_ignore_ascii_case(&result.id)',
      '"path_pattern" => {',
      "fn legacy_path_pattern_is_mapped_to_prefix_or_glob()",
      "fn glob_exclusion_supports_escaped_literal_wildcards()",
    ],
  },
  {
    file: "src-tauri/src/lib.rs",
    label: "settings shortcut plan H7 keeps JSON path validation and secret-free config exports",
    patterns: [
      "fn validate_path_input_inner",
      "文件扩展名应为 .json",
      "fn config_export_includes_custom_commands_without_api_key()",
      "fn v2_regression_config_export_shape_includes_v2_collections_and_weights()",
      "fn config_import_contract_accepts_prompt_template_web_search_and_legacy_exclusions_sample()",
      "Manual H5",
      '"matchType": "result_id"',
      '"matchType": "path_pattern"',
      'assert!(!json.contains("ai.api_key"));',
      "fn exportable_settings_include_templates_without_sensitive_or_machine_local_keys()",
    ],
  },
  {
    files: ["src-tauri/src/lib.rs", "src-tauri/src/commands/system_cmd.rs", "src-tauri/src/startup.rs", "src-tauri/src/startup/tests.rs"],
    label: "startup settings read the registry and repair moved installs without overriding disabled or development state",
    patterns: [
      "startup::reconcile_startup_registration(&storage)",
      "crate::startup::is_startup_enabled()",
      "tauri::is_dev()",
      "fn installed_app_repairs_old_debug_startup_path()",
      "fn removed_startup_entry_is_not_recreated_from_stale_saved_preference()",
      "fn development_toggles_cannot_enable_or_disable_installed_startup()",
      "fn failed_toggle_does_not_persist_success()",
    ],
  },
];

let failed = false;

for (const check of checks) {
  // Support both legacy 'file' and new 'files' array
  const filesToCheck = check.files || [check.file];

  // Read all files and merge their content
  const contents = await Promise.all(
    filesToCheck.map(file => readFile(file, "utf8").catch(() => ""))
  );
  const mergedContent = contents.join("\n");

  const missing = check.patterns.filter((pattern) => !mergedContent.includes(pattern));
  const forbidden = (check.absentPatterns ?? []).filter((pattern) => mergedContent.includes(pattern));

  if (missing.length > 0 || forbidden.length > 0) {
    failed = true;
    console.error(`UI regression check failed: ${check.label}`);
    for (const pattern of missing) {
      const fileList = filesToCheck.length > 1 ? ` in any of [${filesToCheck.join(", ")}]` : ` in ${filesToCheck[0]}`;
      console.error(`  missing ${JSON.stringify(pattern)}${fileList}`);
    }
    for (const pattern of forbidden) {
      const fileList = filesToCheck.length > 1 ? ` in [${filesToCheck.join(", ")}]` : ` in ${filesToCheck[0]}`;
      console.error(`  forbidden ${JSON.stringify(pattern)}${fileList}`);
    }
  } else {
    console.log(`ok: ${check.label}`);
  }
}

if (failed) {
  process.exitCode = 1;
}
