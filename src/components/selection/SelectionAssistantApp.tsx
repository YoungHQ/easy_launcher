import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  normalizeLanguagePreference,
  resolveDisplayLanguage,
} from "../../i18n/language";
import { useDisplayTranslations } from "../../i18n/runtimeTranslations";
import { errorMessage } from "../../utils/errorMessage";
import {
  parseModelBindingValue,
  profileIdToModelBindingValue,
} from "../../utils/aiUtils";
import {
  localDateInputValue,
  localTimeInputValue,
  formatTodoReminderTime,
} from "../../utils/dateTimeUtils";
import {
  focusNextMenuButton,
} from "../../utils/aiTemplateUtils";
import {
  defaultTodoCustomDate,
  todoReminderDate,
} from "../../utils/todoUtils";
import {
  SELECTION_PICKER_PRIMARY_ACTION_LIMIT,
  SELECTION_RESULT_PRIMARY_ACTION_LIMIT,
} from "../../constants/ui";
import type {
  AiChatDeltaEvent,
  AiChatDoneEvent,
  AiChatErrorEvent,
  AiMessage,
  AiProvider,
  AiProviderModel,
  AiSelectionAction,
  LanguageOption,
  SearchResult,
  SelectionCaptureEvent,
  SelectionViewMode,
  Todo,
  TodoTimePreset,
  WebSearchTemplate,
} from "../../types";
import { SelectionPickerView } from "./SelectionPickerView";
import { SelectionTodoTimeView } from "./SelectionTodoTimeView";
import { SelectionResultView } from "./SelectionResultView";
import { useSelectionAssistantEvents } from "./hooks/useSelectionAssistantEvents";
import { useSelectionAssistantWindow } from "./hooks/useSelectionAssistantWindow";
import { useSelectionAssistantChat } from "./hooks/useSelectionAssistantChat";

export function SelectionAssistantApp() {
  const [capture, setCapture] = useState<SelectionCaptureEvent | null>(null);
  const [actions, setActions] = useState<AiSelectionAction[]>([]);
  const [providers, setProviders] = useState<AiProvider[]>([]);
  const [models, setModels] = useState<AiProviderModel[]>([]);
  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [selectedModelName, setSelectedModelName] = useState("");
  const [viewMode, setViewMode] = useState<SelectionViewMode>("picker");
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);
  const [isSavingMark, setIsSavingMark] = useState(false);
  const [todoTimePreset, setTodoTimePreset] = useState<TodoTimePreset>("1h");
  const [todoCustomDate, setTodoCustomDate] = useState("");
  const [todoCustomTime, setTodoCustomTime] = useState("");
  const [todoNotice, setTodoNotice] = useState<string | null>(null);
  const [isSavingTodo, setIsSavingTodo] = useState(false);
  const [status, setStatus] = useState("等待选择动作");
  const [languageOption, setLanguageOption] = useState<LanguageOption>("system");
  const [webSearchTemplates, setWebSearchTemplates] = useState<WebSearchTemplate[]>([]);
  const moreActionsRef = useRef<HTMLDivElement | null>(null);
  const moreActionsButtonRef = useRef<HTMLButtonElement | null>(null);
  const moreActionsMenuRef = useRef<HTMLDivElement | null>(null);
  const showMoreActionsRef = useRef(false);
  const displayLanguage = resolveDisplayLanguage(languageOption);
  useDisplayTranslations(displayLanguage);

  const enabledModels = models.filter((model) => model.enabled);
  const providerOptions = providers.filter((provider) =>
    enabledModels.some((model) => model.providerId === provider.id),
  );
  const currentAction = actions.find((action) => action.assistantId === selectedActionId) ?? null;
  const selectedProviderModels = enabledModels.filter(
    (model) => model.providerId === selectedProviderId,
  );
  const pickerPrimarySelectionActions = actions.slice(0, SELECTION_PICKER_PRIMARY_ACTION_LIMIT);
  const pickerOverflowSelectionActions = actions.slice(SELECTION_PICKER_PRIMARY_ACTION_LIMIT);
  const primarySelectionActions = actions.slice(0, SELECTION_RESULT_PRIMARY_ACTION_LIMIT);
  const overflowSelectionActions = actions.slice(SELECTION_RESULT_PRIMARY_ACTION_LIMIT);
  const sourceText = capture?.result.ok ? capture.result.text : "";
  const {
    sessions,
    currentSession,
    activeRequest,
    activeRequestRef,
    setActiveRequest,
    clearSessions,
    resetInitialRequestKeys,
    updateSelectionMessage,
    startSelectionRequest,
    sendFollowup,
    cancelSelectionRequest,
    cancelActiveSelectionRequestSilently,
    copyAiReply,
    saveSelectionAiReplyAsPhrase,
    setCurrentSessionInput,
  } = useSelectionAssistantChat({
    currentAction,
    sourceText,
    selectedProviderId,
    selectedModelName,
    setStatus,
  });

  useSelectionAssistantEvents({
    activeRequestRef,
    showMoreActionsRef,
    moreActionsButtonRef,
    applySelectionCapture,
    updateSelectionMessage,
    setActiveRequest,
    setShowMoreActions,
    setStatus,
    closeSelectionWindow,
  });
  const { startWindowDrag, startWindowResize } = useSelectionAssistantWindow({
    viewMode,
    actionCount: actions.length,
    showMoreActions,
    overflowActionCount: pickerOverflowSelectionActions.length,
    moreActionsRef,
    moreActionsMenuRef,
    showMoreActionsRef,
    setShowMoreActions,
  });

  useEffect(() => {
    invoke<string | null>("get_setting", {
      key: "ui.language",
    })
      .then((value) => setLanguageOption(normalizeLanguagePreference(value)))
      .catch(() => {
        setLanguageOption("system");
      });

    loadSelectionAssistantData().catch((error) => {
      setStatus(errorMessage(error, "划词助手数据读取失败"));
    });

    invoke<SelectionCaptureEvent | null>("get_pending_selection_capture")
      .then((event) => {
        if (event) {
          applySelectionCapture(event);
        }
      })
      .catch(() => {
        // Browser preview has no backend pending selection.
      });
  }, []);

  async function loadSelectionAssistantData() {
    const [loadedActions, loadedProviders, loadedModels, loadedWebSearchTemplates] = await Promise.all([
      invoke<AiSelectionAction[]>("list_visible_ai_selection_actions"),
      invoke<AiProvider[]>("list_ai_providers"),
      invoke<AiProviderModel[]>("list_enabled_ai_provider_models"),
      invoke<WebSearchTemplate[]>("list_web_search_templates"),
    ]);
    setActions(loadedActions);
    setProviders(loadedProviders);
    setModels(loadedModels);
    setWebSearchTemplates(loadedWebSearchTemplates);
    const firstAction = loadedActions[0] ?? null;
    if (firstAction) {
      restoreActionModel(firstAction, loadedModels);
    }
  }

  function applySelectionCapture(event: SelectionCaptureEvent) {
    cancelActiveSelectionRequestSilently();
    loadSelectionAssistantData().catch((error) => {
      setStatus(errorMessage(error, "划词助手数据读取失败"));
    });
    setCapture(event);
    clearSessions();
    setSelectedActionId(null);
    setShowMoreActions(false);
    setPickerNotice(null);
    setIsSavingMark(false);
    setTodoTimePreset("1h");
    setTodoNotice(null);
    setIsSavingTodo(false);
    const defaultCustomDate = defaultTodoCustomDate();
    setTodoCustomDate(localDateInputValue(defaultCustomDate));
    setTodoCustomTime(localTimeInputValue(defaultCustomDate));
    setViewMode("picker");
    resetInitialRequestKeys();
    setStatus(event.result.message);
  }

  function modelForAction(action: AiSelectionAction, modelList = enabledModels) {
    if (action.lastProviderId && action.lastModelName) {
      const lastModel = modelList.find(
        (model) =>
          model.providerId === action.lastProviderId && model.modelName === action.lastModelName,
      );
      if (lastModel) {
        return lastModel;
      }
    }

    const inheritedBinding = profileIdToModelBindingValue(
      action.assistantModelProfileId,
      [],
      providers,
      modelList,
    );
    const inherited = parseModelBindingValue(inheritedBinding);
    if (inherited) {
      return (
        modelList.find(
          (model) =>
            model.providerId === inherited.providerId && model.modelName === inherited.modelName,
        ) ?? null
      );
    }

    return modelList[0] ?? null;
  }

  function restoreActionModel(action: AiSelectionAction, modelList = enabledModels) {
    const target = modelForAction(action, modelList);
    setSelectedProviderId(target?.providerId ?? "");
    setSelectedModelName(target?.modelName ?? "");
  }

  async function updateActionModelSelection(
    action: AiSelectionAction,
    providerId: string,
    modelName: string,
  ) {
    if (!providerId || !modelName) {
      return;
    }
    try {
      const updatedAction = await invoke<AiSelectionAction>("set_ai_selection_action_model", {
        assistantId: action.assistantId,
        providerId,
        modelName,
      });
      setActions((current) =>
        current.map((item) =>
          item.assistantId === action.assistantId
            ? { ...item, ...updatedAction }
            : item,
        ),
      );
    } catch (error) {
      setStatus(errorMessage(error, "划词模型保存失败"));
    }
  }

  async function updateCurrentActionModelSelection(providerId: string, modelName: string) {
    if (!currentAction) {
      return;
    }
    await updateActionModelSelection(currentAction, providerId, modelName);
  }

  function handleProviderChange(providerId: string) {
    const nextModel = enabledModels.find((model) => model.providerId === providerId);
    setSelectedProviderId(providerId);
    setSelectedModelName(nextModel?.modelName ?? "");
    if (nextModel) {
      void updateCurrentActionModelSelection(providerId, nextModel.modelName);
    }
  }

  function handleModelChange(modelName: string) {
    setSelectedModelName(modelName);
    void updateCurrentActionModelSelection(selectedProviderId, modelName);
  }

  async function saveSelectionMark() {
    if (!sourceText.trim()) {
      setPickerNotice("没有读取到选中文本");
      setStatus("没有读取到选中文本");
      return;
    }
    if (isSavingMark) {
      return;
    }

    setIsSavingMark(true);
    setPickerNotice(null);
    setStatus("正在记录");
    try {
      await invoke("save_selection_mark", {
        input: {
          text: sourceText,
          sourceApp: null,
        },
      });
      setPickerNotice("已记录");
      setStatus("已记录");
      window.setTimeout(closeSelectionWindow, 450);
    } catch (error) {
      const message = errorMessage(error, "划词记录保存失败");
      setPickerNotice(message);
      setStatus(message);
    } finally {
      setIsSavingMark(false);
    }
  }

  async function searchSelectionText() {
    if (!sourceText.trim()) {
      setPickerNotice("没有读取到选中文本");
      setStatus("没有读取到选中文本");
      return;
    }

    const template = webSearchTemplates[0];
    if (!template) {
      setPickerNotice("没有可用的搜索模板");
      setStatus("没有可用的搜索模板");
      return;
    }

    setPickerNotice(null);
    setStatus("正在打开搜索");
    try {
      const searchUrl = template.urlTemplate.replace(/\{query\}/gi, encodeURIComponent(sourceText.trim()));
      const result: SearchResult = {
        id: `web-search:${template.id}`,
        title: `${template.name}: ${sourceText.trim()}`,
        subtitle: searchUrl,
        kind: "webSearch",
        action: "openUrl",
        source: "web",
        score: 0,
      };
      await invoke("execute_result", { result, query: sourceText.trim() });
      setPickerNotice("已打开搜索");
      setStatus("已打开搜索");
      window.setTimeout(closeSelectionWindow, 450);
    } catch (error) {
      const message = errorMessage(error, "搜索打开失败");
      setPickerNotice(message);
      setStatus(message);
    }
  }

  function openTodoTimePicker() {
    if (!sourceText.trim()) {
      setPickerNotice("没有读取到选中文本");
      return;
    }
    const defaultCustomDate = defaultTodoCustomDate();
    setTodoTimePreset("1h");
    setTodoCustomDate(localDateInputValue(defaultCustomDate));
    setTodoCustomTime(localTimeInputValue(defaultCustomDate));
    setTodoNotice(null);
    setShowMoreActions(false);
    setViewMode("todoTime");
    setStatus("选择提醒时间");
  }

  async function saveSelectionTodo() {
    if (!sourceText.trim() || isSavingTodo) {
      return;
    }
    const remindAt = todoReminderDate(todoTimePreset, todoCustomDate, todoCustomTime);
    if (!remindAt || remindAt.getTime() <= Date.now() + 60_000) {
      setTodoNotice("提醒时间必须晚于当前时间");
      return;
    }

    setIsSavingTodo(true);
    setTodoNotice(null);
    try {
      await invoke<Todo>("save_todo", {
        input: {
          text: sourceText,
          sourceApp: null,
          remindAt: remindAt.toISOString(),
        },
      });
      const message = `已加入待办，将于 ${formatTodoReminderTime(remindAt)} 提醒`;
      setTodoNotice(message);
      setStatus(message);
      window.setTimeout(closeSelectionWindow, 500);
    } catch (error) {
      const message = errorMessage(error, "待办保存失败");
      setTodoNotice(message);
      setStatus(message);
    } finally {
      setIsSavingTodo(false);
    }
  }

  async function selectAction(action: AiSelectionAction) {
    if (activeRequest) {
      await cancelSelectionRequest();
    }
    setViewMode("result");
    setShowMoreActions(false);
    setSelectedActionId(action.assistantId);
    const targetModel = modelForAction(action);
    setSelectedProviderId(targetModel?.providerId ?? "");
    setSelectedModelName(targetModel?.modelName ?? "");
    const existingSession = sessions[action.assistantId];
    if (!existingSession && sourceText.trim()) {
      window.setTimeout(() => {
        startSelectionRequest(action, undefined, targetModel?.providerId, targetModel?.modelName, true);
      }, 0);
    }
  }

  function handleSelectionMoreMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusNextMenuButton(moreActionsMenuRef.current, 1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      focusNextMenuButton(moreActionsMenuRef.current, -1);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setShowMoreActions(false);
      window.setTimeout(() => moreActionsButtonRef.current?.focus(), 0);
    }
  }

  async function openAiSettings() {
    try {
      await invoke("show_ai_settings_window");
    } catch (error) {
      setStatus(errorMessage(error, "打开设置失败"));
    }
  }

  function closeSelectionWindow() {
    cancelActiveSelectionRequestSilently();
    invoke("hide_selection_window")
      .catch(() => {
        // Browser preview has no desktop selection window to hide.
      });
  }

  if (viewMode === "picker") {
    const pickerMessage =
      capture && !capture.result.ok
        ? capture.result.message
        : pickerNotice ?? (actions.length === 0 ? "没有可用划词助手" : status);

    return (
      <SelectionPickerView
        pickerMessage={pickerMessage}
        showPickerActions={Boolean(capture?.result.ok && !pickerNotice)}
        canUseCapture={Boolean(capture?.result.ok)}
        isSavingMark={isSavingMark}
        isSavingTodo={isSavingTodo}
        webSearchTemplateCount={webSearchTemplates.length}
        primaryActions={pickerPrimarySelectionActions}
        overflowActions={pickerOverflowSelectionActions}
        showMoreActions={showMoreActions}
        moreActionsRef={moreActionsRef}
        moreActionsButtonRef={moreActionsButtonRef}
        moreActionsMenuRef={moreActionsMenuRef}
        onShellMouseDown={startWindowDrag}
        onSaveSelectionMark={saveSelectionMark}
        onSearchSelectionText={searchSelectionText}
        onOpenTodoTimePicker={openTodoTimePicker}
        onSelectAction={selectAction}
        onToggleMoreActions={() => setShowMoreActions((shown) => !shown)}
        onMoreMenuKeyDown={handleSelectionMoreMenuKeyDown}
        onClose={closeSelectionWindow}
      />
    );
  }

  if (viewMode === "todoTime") {
    return (
      <SelectionTodoTimeView
        sourceText={sourceText}
        todoTimePreset={todoTimePreset}
        todoCustomDate={todoCustomDate}
        todoCustomTime={todoCustomTime}
        todoNotice={todoNotice}
        isSavingTodo={isSavingTodo}
        onShellMouseDown={startWindowDrag}
        onPresetChange={setTodoTimePreset}
        onCustomDateChange={setTodoCustomDate}
        onCustomTimeChange={setTodoCustomTime}
        onCancel={() => setViewMode("picker")}
        onSave={saveSelectionTodo}
      />
    );
  }

  return (
    <SelectionResultView
      currentAction={currentAction}
      status={status}
      actions={primarySelectionActions}
      overflowActions={overflowSelectionActions}
      selectedActionId={selectedActionId}
      enabledModelCount={enabledModels.length}
      providerOptions={providerOptions}
      selectedProviderId={selectedProviderId}
      selectedModelName={selectedModelName}
      selectedProviderModels={selectedProviderModels}
      currentSession={currentSession}
      activeRequest={activeRequest}
      onShellMouseDown={startWindowDrag}
      onSelectAction={selectAction}
      onProviderChange={handleProviderChange}
      onModelChange={handleModelChange}
      onInputChange={setCurrentSessionInput}
      onSendFollowup={sendFollowup}
      onCancelRequest={cancelSelectionRequest}
      onCopyReply={copyAiReply}
      onSaveReplyAsPhrase={saveSelectionAiReplyAsPhrase}
      onOpenAiSettings={openAiSettings}
      onClose={closeSelectionWindow}
      onResizeMouseDown={startWindowResize}
    />
  );
}
