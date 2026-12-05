use super::validate::{normalize_ai_assistant_icon, normalize_exclusion_match_type};
use super::*;

pub(super) fn custom_command_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<CustomCommand> {
    let keep_window: Option<i64> = row.get(5)?;
    Ok(CustomCommand {
        id: row.get(0)?,
        name: row.get(1)?,
        command_type: row.get(2)?,
        target: row.get(3)?,
        shell: row.get(4)?,
        keep_window: keep_window.map(|value| value != 0),
        execution_policy: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

pub(super) fn phrase_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Phrase> {
    Ok(Phrase {
        id: row.get(0)?,
        title: row.get(1)?,
        text: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
        use_count: row.get(5)?,
    })
}

pub(super) fn selection_mark_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<SelectionMark> {
    Ok(SelectionMark {
        id: row.get(0)?,
        text: row.get(1)?,
        source_app: row.get(2)?,
        created_at: row.get(3)?,
        last_used_at: row.get(4)?,
        use_count: row.get(5)?,
    })
}

pub(super) fn todo_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Todo> {
    Ok(Todo {
        id: row.get(0)?,
        text: row.get(1)?,
        source_app: row.get(2)?,
        remind_at: row.get(3)?,
        status: row.get(4)?,
        last_notified_at: row.get(5)?,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

pub(super) fn web_search_template_from_row(
    row: &rusqlite::Row<'_>,
) -> rusqlite::Result<WebSearchTemplate> {
    Ok(WebSearchTemplate {
        id: row.get(0)?,
        keyword: row.get(1)?,
        name: row.get(2)?,
        url_template: row.get(3)?,
        created_at: row.get(4)?,
        updated_at: row.get(5)?,
    })
}

pub(super) fn recent_item_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<RecentItem> {
    Ok(RecentItem {
        id: row.get(0)?,
        kind: row.get(1)?,
        title: row.get(2)?,
        target: row.get(3)?,
        use_count: row.get(4)?,
        last_used_at: row.get(5)?,
    })
}

pub(super) fn exclusion_rule_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ExclusionRule> {
    let match_type = row.get::<_, String>(1)?;
    let pattern = row.get::<_, String>(2)?;
    Ok(ExclusionRule {
        id: row.get(0)?,
        match_type: normalize_exclusion_match_type(&match_type, &pattern),
        pattern,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
    })
}

pub(super) fn pinned_result_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<PinnedResult> {
    Ok(PinnedResult {
        result_id: row.get(0)?,
        kind: row.get(1)?,
        title: row.get(2)?,
        target: row.get(3)?,
        created_at: row.get(4)?,
        updated_at: row.get(5)?,
    })
}

pub(super) fn result_alias_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ResultAlias> {
    Ok(ResultAlias {
        alias: row.get(0)?,
        normalized_alias: row.get(1)?,
        result_id: row.get(2)?,
        kind: row.get(3)?,
        title: row.get(4)?,
        target: row.get(5)?,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

pub(super) fn ai_provider_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<AiProvider> {
    Ok(AiProvider {
        id: row.get(0)?,
        name: row.get(1)?,
        provider_type: row.get(2)?,
        base_url: row.get(3)?,
        api_key: row.get(4)?,
        enabled: row.get::<_, i64>(5)? != 0,
        sort_order: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

pub(super) fn ai_provider_model_from_row(
    row: &rusqlite::Row<'_>,
) -> rusqlite::Result<AiProviderModel> {
    Ok(AiProviderModel {
        id: row.get(0)?,
        provider_id: row.get(1)?,
        model_name: row.get(2)?,
        enabled: row.get::<_, i64>(3)? != 0,
        sort_order: row.get(4)?,
        last_used_at: row.get(5)?,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

pub(super) fn ai_model_profile_from_row(
    row: &rusqlite::Row<'_>,
) -> rusqlite::Result<AiModelProfile> {
    Ok(AiModelProfile {
        id: row.get(0)?,
        provider_type: row.get(1)?,
        name: row.get(2)?,
        base_url: row.get(3)?,
        api_key: row.get(4)?,
        model_name: row.get(5)?,
        temperature: row.get(6)?,
        top_p: row.get(7)?,
        max_tokens: row.get(8)?,
        presence_penalty: row.get(9)?,
        frequency_penalty: row.get(10)?,
        stream: row.get::<_, i64>(11)? != 0,
        enabled: row.get::<_, i64>(12)? != 0,
        sort_order: row.get(13)?,
        last_used_at: row.get(14)?,
        created_at: row.get(15)?,
        updated_at: row.get(16)?,
    })
}

pub(super) fn ai_assistant_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<AiAssistant> {
    let stream: Option<i64> = row.get(11)?;
    let icon = row.get::<_, String>(2)?;
    Ok(AiAssistant {
        id: row.get(0)?,
        name: row.get(1)?,
        icon: normalize_ai_assistant_icon(&icon),
        description: row.get(3)?,
        model_profile_id: row.get(4)?,
        system_prompt: row.get(5)?,
        temperature: row.get(6)?,
        top_p: row.get(7)?,
        max_tokens: row.get(8)?,
        presence_penalty: row.get(9)?,
        frequency_penalty: row.get(10)?,
        stream: stream.map(|value| value != 0),
        enabled: row.get::<_, i64>(12)? != 0,
        sort_order: row.get(13)?,
        last_used_at: row.get(14)?,
        created_at: row.get(15)?,
        updated_at: row.get(16)?,
    })
}

pub(super) fn ai_selection_action_from_row(
    row: &rusqlite::Row<'_>,
) -> rusqlite::Result<AiSelectionAction> {
    let assistant_icon = row.get::<_, String>(2)?;
    Ok(AiSelectionAction {
        assistant_id: row.get(0)?,
        assistant_name: row.get(1)?,
        assistant_icon: normalize_ai_assistant_icon(&assistant_icon),
        assistant_description: row.get(3)?,
        assistant_model_profile_id: row.get(4)?,
        system_prompt: row.get(5)?,
        assistant_enabled: row.get::<_, i64>(6)? != 0,
        show_in_selection: row.get::<_, i64>(7)? != 0,
        selection_label: row.get(8)?,
        sort_order: row.get(9)?,
        last_provider_id: row.get(10)?,
        last_model_name: row.get(11)?,
    })
}

pub(super) fn ai_conversation_from_row(
    row: &rusqlite::Row<'_>,
) -> rusqlite::Result<AiConversation> {
    Ok(AiConversation {
        id: row.get(0)?,
        assistant_id: row.get(1)?,
        title: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
        last_message_at: row.get(5)?,
    })
}

pub(super) fn ai_message_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<AiMessage> {
    Ok(AiMessage {
        id: row.get(0)?,
        conversation_id: row.get(1)?,
        role: row.get(2)?,
        content: row.get(3)?,
        status: row.get(4)?,
        error: row.get(5)?,
        created_at: row.get(6)?,
    })
}
