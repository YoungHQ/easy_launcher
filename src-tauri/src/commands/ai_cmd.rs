// AI-related Tauri commands
// Extracted from lib.rs to reduce file size and improve maintainability

use crate::storage::{
    AiAssistant, AiAssistantInput, AiConversation, AiMessage, AiModelProfile, AiModelProfileInput,
    AiProvider, AiProviderInput, AiProviderModel, AiProviderModelInput, AiSelectionAction,
    AiSelectionActionInput, StorageState,
};
use crate::{
    ai_config_from_translation_assistant, list_openai_compatible_models, storage,
    test_openai_compatible_profile, AiConfig,
};
use tauri::State;

// ============================================================================
// AI Config (Legacy Translation Assistant Compatibility)
// ============================================================================

#[tauri::command]
pub fn get_ai_config(storage: State<'_, StorageState>) -> Result<AiConfig, String> {
    let storage = storage.lock().map_err(|_| "无法读取 AI 配置".to_string())?;

    ai_config_from_translation_assistant(&storage)
}

#[tauri::command]
pub fn set_ai_config(config: AiConfig, storage: State<'_, StorageState>) -> Result<(), String> {
    let storage = storage.lock().map_err(|_| "无法写入 AI 配置".to_string())?;

    let profiles = storage
        .list_ai_model_profiles()
        .map_err(|error| error.to_string())?;
    let profile_index = profiles
        .iter()
        .position(|profile| profile.id == storage::DEFAULT_AI_MODEL_PROFILE_ID)
        .or(if profiles.is_empty() { None } else { Some(0) })
        .ok_or_else(|| "没有可写入的 AI 模型配置".to_string())?;
    let profile = &profiles[profile_index];
    storage
        .upsert_ai_model_profile(AiModelProfileInput {
            id: Some(profile.id.clone()),
            provider_type: profile.provider_type.clone(),
            name: profile.name.clone(),
            base_url: config.base_url.trim().into(),
            api_key: config.api_key.trim().into(),
            model_name: config.model.trim().into(),
            temperature: profile.temperature,
            top_p: profile.top_p,
            max_tokens: profile.max_tokens,
            presence_penalty: profile.presence_penalty,
            frequency_penalty: profile.frequency_penalty,
            stream: profile.stream,
            enabled: profile.enabled,
            sort_order: profile.sort_order,
        })
        .map_err(|error| error.to_string())?;

    Ok(())
}

// ============================================================================
// AI Model Profiles CRUD
// ============================================================================

#[tauri::command]
pub fn list_ai_model_profiles(
    storage: State<'_, StorageState>,
) -> Result<Vec<AiModelProfile>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取 AI 模型配置".to_string())?
        .list_ai_model_profiles()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_ai_model_profile(
    input: AiModelProfileInput,
    storage: State<'_, StorageState>,
) -> Result<AiModelProfile, String> {
    storage
        .lock()
        .map_err(|_| "无法保存 AI 模型配置".to_string())?
        .upsert_ai_model_profile(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_ai_model_profile(
    id: String,
    storage: State<'_, StorageState>,
) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除 AI 模型配置".to_string())?
        .delete_ai_model_profile(&id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn test_ai_model_profile(
    id: String,
    storage: State<'_, StorageState>,
) -> Result<String, String> {
    let profile = {
        let storage = storage
            .lock()
            .map_err(|_| "无法读取 AI 模型配置".to_string())?;
        storage
            .get_ai_model_profile(&id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "模型配置不存在".to_string())?
    };
    test_openai_compatible_profile(profile).await
}

#[tauri::command]
pub async fn list_ai_models(base_url: String, api_key: String) -> Result<Vec<String>, String> {
    list_openai_compatible_models(&base_url, &api_key).await
}

// ============================================================================
// AI Providers CRUD
// ============================================================================

#[tauri::command]
pub fn list_ai_providers(storage: State<'_, StorageState>) -> Result<Vec<AiProvider>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取 AI 供应商".to_string())?
        .list_ai_providers()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_ai_provider(
    input: AiProviderInput,
    storage: State<'_, StorageState>,
) -> Result<AiProvider, String> {
    storage
        .lock()
        .map_err(|_| "无法保存 AI 供应商".to_string())?
        .upsert_ai_provider(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_ai_provider(id: String, storage: State<'_, StorageState>) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除 AI 供应商".to_string())?
        .delete_ai_provider(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// AI Provider Models CRUD
// ============================================================================

#[tauri::command]
pub fn list_ai_provider_models(
    provider_id: Option<String>,
    storage: State<'_, StorageState>,
) -> Result<Vec<AiProviderModel>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取 AI 模型".to_string())?
        .list_ai_provider_models(provider_id.as_deref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn list_enabled_ai_provider_models(
    storage: State<'_, StorageState>,
) -> Result<Vec<AiProviderModel>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取已启用 AI 模型".to_string())?
        .list_enabled_ai_provider_models()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_ai_provider_model(
    input: AiProviderModelInput,
    storage: State<'_, StorageState>,
) -> Result<AiProviderModel, String> {
    storage
        .lock()
        .map_err(|_| "无法保存 AI 模型".to_string())?
        .upsert_ai_provider_model(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_ai_provider_model(
    provider_id: String,
    model_name: String,
    storage: State<'_, StorageState>,
) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除 AI 模型".to_string())?
        .delete_ai_provider_model(&provider_id, &model_name)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_ai_provider_model_enabled(
    provider_id: String,
    model_name: String,
    enabled: bool,
    storage: State<'_, StorageState>,
) -> Result<AiProviderModel, String> {
    let storage = storage.lock().map_err(|_| "无法更新 AI 模型".to_string())?;
    let existing = storage
        .get_ai_provider_model(&provider_id, &model_name)
        .map_err(|error| error.to_string())?;
    storage
        .upsert_ai_provider_model(AiProviderModelInput {
            id: existing.as_ref().map(|model| model.id.clone()),
            provider_id,
            model_name,
            enabled,
            sort_order: existing.map(|model| model.sort_order).unwrap_or(0),
        })
        .map_err(|error| error.to_string())
}

// ============================================================================
// AI Assistants CRUD
// ============================================================================

#[tauri::command]
pub fn list_ai_assistants(storage: State<'_, StorageState>) -> Result<Vec<AiAssistant>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取 AI 助手".to_string())?
        .list_ai_assistants()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_ai_assistant(
    input: AiAssistantInput,
    storage: State<'_, StorageState>,
) -> Result<AiAssistant, String> {
    storage
        .lock()
        .map_err(|_| "无法保存 AI 助手".to_string())?
        .upsert_ai_assistant(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_ai_assistant_model(
    assistant_id: String,
    provider_id: String,
    model_name: String,
    storage: State<'_, StorageState>,
) -> Result<AiAssistant, String> {
    let storage = storage
        .lock()
        .map_err(|_| "无法更新 AI 助手模型".to_string())?;
    let assistant = storage
        .get_ai_assistant(&assistant_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "助手不存在".to_string())?;
    let provider = storage
        .get_ai_provider(&provider_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "供应商不存在".to_string())?;
    let model = storage
        .get_ai_provider_model(&provider.id, &model_name)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "模型不存在".to_string())?;
    if !provider.enabled || !model.enabled {
        return Err("请先在 AI / 供应商模型 中启用这个模型".into());
    }
    let existing_profile = storage
        .list_ai_model_profiles()
        .map_err(|error| error.to_string())?
        .into_iter()
        .find(|profile| {
            profile.base_url.trim() == provider.base_url.trim()
                && profile.model_name == model.model_name
        });
    let profile = storage
        .upsert_ai_model_profile(AiModelProfileInput {
            id: Some(
                existing_profile
                    .as_ref()
                    .map(|profile| profile.id.clone())
                    .unwrap_or_else(|| {
                        format!(
                            "ai-model-profile:{}:{}",
                            provider.id,
                            urlencoding::encode(&model.model_name)
                        )
                    }),
            ),
            provider_type: provider.provider_type.clone(),
            name: format!("{} / {}", provider.name, model.model_name),
            base_url: provider.base_url.clone(),
            api_key: provider.api_key.clone(),
            model_name: model.model_name.clone(),
            temperature: existing_profile
                .as_ref()
                .and_then(|profile| profile.temperature),
            top_p: existing_profile.as_ref().and_then(|profile| profile.top_p),
            max_tokens: existing_profile
                .as_ref()
                .and_then(|profile| profile.max_tokens),
            presence_penalty: existing_profile
                .as_ref()
                .and_then(|profile| profile.presence_penalty),
            frequency_penalty: existing_profile
                .as_ref()
                .and_then(|profile| profile.frequency_penalty),
            stream: existing_profile
                .as_ref()
                .map(|profile| profile.stream)
                .unwrap_or(true),
            enabled: true,
            sort_order: model.sort_order,
        })
        .map_err(|error| error.to_string())?;

    storage
        .upsert_ai_assistant(AiAssistantInput {
            id: Some(assistant.id.clone()),
            name: assistant.name,
            icon: assistant.icon,
            description: assistant.description,
            model_profile_id: profile.id,
            system_prompt: assistant.system_prompt,
            enabled: assistant.enabled,
            sort_order: assistant.sort_order,
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_ai_assistant(id: String, storage: State<'_, StorageState>) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除 AI 助手".to_string())?
        .delete_ai_assistant(&id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn mark_ai_assistant_used(id: String, storage: State<'_, StorageState>) -> Result<(), String> {
    storage
        .lock()
        .map_err(|_| "无法更新助手使用记录".to_string())?
        .mark_ai_assistant_used(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// AI Selection Actions CRUD
// ============================================================================

#[tauri::command]
pub fn list_ai_selection_actions(
    storage: State<'_, StorageState>,
) -> Result<Vec<AiSelectionAction>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取划词动作".to_string())?
        .list_ai_selection_actions()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn list_visible_ai_selection_actions(
    storage: State<'_, StorageState>,
) -> Result<Vec<AiSelectionAction>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取可见划词动作".to_string())?
        .list_visible_ai_selection_actions()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_ai_selection_action(
    input: AiSelectionActionInput,
    storage: State<'_, StorageState>,
) -> Result<AiSelectionAction, String> {
    storage
        .lock()
        .map_err(|_| "无法保存划词动作".to_string())?
        .upsert_ai_selection_action(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_ai_selection_action_model(
    assistant_id: String,
    provider_id: String,
    model_name: String,
    storage: State<'_, StorageState>,
) -> Result<AiSelectionAction, String> {
    storage
        .lock()
        .map_err(|_| "无法保存划词模型".to_string())?
        .set_ai_selection_action_model(&assistant_id, &provider_id, &model_name)
        .map_err(|error| error.to_string())
}

// ============================================================================
// AI Conversations CRUD
// ============================================================================

#[tauri::command]
pub fn list_ai_conversations(
    assistant_id: Option<String>,
    storage: State<'_, StorageState>,
) -> Result<Vec<AiConversation>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取 AI 会话".to_string())?
        .list_ai_conversations(assistant_id.as_deref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn create_ai_conversation(
    assistant_id: String,
    title: Option<String>,
    storage: State<'_, StorageState>,
) -> Result<AiConversation, String> {
    storage
        .lock()
        .map_err(|_| "无法创建 AI 会话".to_string())?
        .create_ai_conversation(&assistant_id, title.as_deref().unwrap_or(""))
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn rename_ai_conversation(
    id: String,
    title: String,
    storage: State<'_, StorageState>,
) -> Result<(), String> {
    storage
        .lock()
        .map_err(|_| "无法重命名 AI 会话".to_string())?
        .rename_ai_conversation(&id, &title)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_ai_conversation(
    id: String,
    storage: State<'_, StorageState>,
) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除 AI 会话".to_string())?
        .delete_ai_conversation(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// AI Messages CRUD
// ============================================================================

#[tauri::command]
pub fn list_ai_messages(
    conversation_id: String,
    storage: State<'_, StorageState>,
) -> Result<Vec<AiMessage>, String> {
    storage
        .lock()
        .map_err(|_| "无法读取消息列表".to_string())?
        .list_ai_messages(&conversation_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_ai_message(id: String, storage: State<'_, StorageState>) -> Result<bool, String> {
    storage
        .lock()
        .map_err(|_| "无法删除消息".to_string())?
        .delete_ai_message(&id)
        .map_err(|error| error.to_string())
}

// ============================================================================
// Streaming Commands
// Note: These remain in lib.rs due to complex dependencies:
// - send_ai_chat_message: event emission, streaming, cancel handling
// - send_ai_selection_message: similar streaming complexity
// - cancel_ai_chat_message: cancel token management
// - run_ai_action / run_ai_action_stream: complex action execution
// - cancel_ai_action: action-specific cancel handling
// ============================================================================
