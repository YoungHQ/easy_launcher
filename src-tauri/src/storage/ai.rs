use super::rows::*;
use super::validate::*;
use super::*;

impl Storage {
    pub fn list_ai_providers(&self) -> Result<Vec<AiProvider>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, name, provider_type, base_url, api_key, enabled, sort_order, created_at, updated_at
             FROM ai_providers
             ORDER BY sort_order ASC, name COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], ai_provider_from_row)?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn get_ai_provider(&self, id: &str) -> Result<Option<AiProvider>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, name, provider_type, base_url, api_key, enabled, sort_order, created_at, updated_at
                 FROM ai_providers
                 WHERE id = ?1",
                params![id],
                ai_provider_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn upsert_ai_provider(&self, input: AiProviderInput) -> Result<AiProvider, StorageError> {
        let provider_type = input.provider_type.trim();
        validate_ai_provider_fields(provider_type).map_err(StorageError::Validation)?;

        let base_url = input.base_url.trim();
        let api_key = input.api_key.trim();
        let inferred_name = infer_provider_name_from_base_url(base_url);
        let name = if input.name.trim().is_empty() {
            if inferred_name.is_empty() {
                "OpenAI 兼容接口"
            } else {
                inferred_name.as_str()
            }
        } else {
            input.name.trim()
        };
        let id = match input.id.filter(|id| !id.trim().is_empty()) {
            Some(id) => id,
            None => self
                .reusable_empty_default_ai_provider_id()?
                .unwrap_or_else(|| format!("ai-provider:{}", stable_command_slug(name))),
        };

        self.connection.execute(
            "INSERT INTO ai_providers (
                id, name, provider_type, base_url, api_key, enabled, sort_order, created_at, updated_at
             )
             VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7,
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             )
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                provider_type = excluded.provider_type,
                base_url = excluded.base_url,
                api_key = excluded.api_key,
                enabled = excluded.enabled,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at",
            params![
                id,
                name,
                provider_type,
                base_url,
                api_key,
                bool_to_i64(input.enabled),
                input.sort_order,
            ],
        )?;

        self.get_ai_provider(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    fn reusable_empty_default_ai_provider_id(&self) -> Result<Option<String>, StorageError> {
        let provider_count: i64 =
            self.connection
                .query_row("SELECT COUNT(*) FROM ai_providers", [], |row| row.get(0))?;
        if provider_count != 1 {
            return Ok(None);
        }

        self.connection
            .query_row(
                "SELECT id
                 FROM ai_providers
                 WHERE id = ?1
                   AND trim(base_url) = ''
                   AND trim(api_key) = ''
                   AND NOT EXISTS (
                        SELECT 1
                        FROM ai_provider_models
                        WHERE provider_id = ai_providers.id
                   )",
                params![DEFAULT_AI_PROVIDER_ID],
                |row| row.get(0),
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn delete_ai_provider(&self, id: &str) -> Result<bool, StorageError> {
        self.connection.execute(
            "DELETE FROM ai_provider_models WHERE provider_id = ?1",
            params![id],
        )?;
        self.connection.execute(
            "UPDATE ai_selection_actions
             SET last_provider_id = NULL, last_model_name = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE last_provider_id = ?1",
            params![id],
        )?;
        let affected = self
            .connection
            .execute("DELETE FROM ai_providers WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn list_ai_provider_models(
        &self,
        provider_id: Option<&str>,
    ) -> Result<Vec<AiProviderModel>, StorageError> {
        let sql = if provider_id.is_some() {
            "SELECT id, provider_id, model_name, enabled, sort_order, last_used_at, created_at, updated_at
             FROM ai_provider_models
             WHERE provider_id = ?1
             ORDER BY enabled DESC, sort_order ASC, model_name COLLATE NOCASE ASC"
        } else {
            "SELECT id, provider_id, model_name, enabled, sort_order, last_used_at, created_at, updated_at
             FROM ai_provider_models
             ORDER BY provider_id ASC, enabled DESC, sort_order ASC, model_name COLLATE NOCASE ASC"
        };
        let mut statement = self.connection.prepare(sql)?;
        let rows = if let Some(provider_id) = provider_id {
            statement.query_map(params![provider_id], ai_provider_model_from_row)?
        } else {
            statement.query_map([], ai_provider_model_from_row)?
        };
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn list_enabled_ai_provider_models(&self) -> Result<Vec<AiProviderModel>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT model.id, model.provider_id, model.model_name, model.enabled,
                    model.sort_order, model.last_used_at, model.created_at, model.updated_at
             FROM ai_provider_models model
             JOIN ai_providers provider ON provider.id = model.provider_id
             WHERE provider.enabled = 1 AND model.enabled = 1
             ORDER BY provider.sort_order ASC, model.sort_order ASC, model.model_name COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], ai_provider_model_from_row)?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn get_ai_provider_model(
        &self,
        provider_id: &str,
        model_name: &str,
    ) -> Result<Option<AiProviderModel>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, provider_id, model_name, enabled, sort_order, last_used_at, created_at, updated_at
                 FROM ai_provider_models
                 WHERE provider_id = ?1 AND model_name = ?2",
                params![provider_id, model_name.trim()],
                ai_provider_model_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn delete_ai_provider_model(
        &self,
        provider_id: &str,
        model_name: &str,
    ) -> Result<bool, StorageError> {
        let provider_id = provider_id.trim();
        let model_name = model_name.trim();
        validate_ai_provider_model_fields(provider_id, model_name)
            .map_err(StorageError::Validation)?;
        self.connection.execute(
            "UPDATE ai_selection_actions
             SET last_provider_id = NULL, last_model_name = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE last_provider_id = ?1 AND last_model_name = ?2",
            params![provider_id, model_name],
        )?;
        let affected = self.connection.execute(
            "DELETE FROM ai_provider_models WHERE provider_id = ?1 AND model_name = ?2",
            params![provider_id, model_name],
        )?;
        Ok(affected > 0)
    }

    pub fn upsert_ai_provider_model(
        &self,
        input: AiProviderModelInput,
    ) -> Result<AiProviderModel, StorageError> {
        let provider_id = input.provider_id.trim();
        let model_name = input.model_name.trim();
        validate_ai_provider_model_fields(provider_id, model_name)
            .map_err(StorageError::Validation)?;
        if self.get_ai_provider(provider_id)?.is_none() {
            return Err(StorageError::Validation("供应商不存在".into()));
        }

        let id = input
            .id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| {
                format!(
                    "ai-provider-model:{}",
                    stable_command_slug(&format!("{provider_id}:{model_name}"))
                )
            });

        self.connection.execute(
            "INSERT INTO ai_provider_models (
                id, provider_id, model_name, enabled, sort_order, created_at, updated_at
             )
             VALUES (
                ?1, ?2, ?3, ?4, ?5,
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             )
             ON CONFLICT(provider_id, model_name) DO UPDATE SET
                enabled = excluded.enabled,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at",
            params![
                id,
                provider_id,
                model_name,
                bool_to_i64(input.enabled),
                input.sort_order,
            ],
        )?;

        self.get_ai_provider_model(provider_id, model_name)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn mark_ai_provider_model_used(
        &self,
        provider_id: &str,
        model_name: &str,
    ) -> Result<(), StorageError> {
        self.connection.execute(
            "UPDATE ai_provider_models
             SET last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE provider_id = ?1 AND model_name = ?2",
            params![provider_id, model_name],
        )?;
        Ok(())
    }

    pub fn list_ai_model_profiles(&self) -> Result<Vec<AiModelProfile>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, provider_type, name, base_url, api_key, model_name,
                    temperature, top_p, max_tokens, presence_penalty, frequency_penalty,
                    stream, enabled, sort_order, last_used_at, created_at, updated_at
             FROM ai_model_profiles
             ORDER BY sort_order ASC, name COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], ai_model_profile_from_row)?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn get_ai_model_profile(&self, id: &str) -> Result<Option<AiModelProfile>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, provider_type, name, base_url, api_key, model_name,
                        temperature, top_p, max_tokens, presence_penalty, frequency_penalty,
                        stream, enabled, sort_order, last_used_at, created_at, updated_at
                 FROM ai_model_profiles
                 WHERE id = ?1",
                params![id],
                ai_model_profile_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn upsert_ai_model_profile(
        &self,
        input: AiModelProfileInput,
    ) -> Result<AiModelProfile, StorageError> {
        let provider_type = input.provider_type.trim();
        let name = input.name.trim();
        let base_url = input.base_url.trim();
        let api_key = input.api_key.trim();
        let model_name = input.model_name.trim();
        validate_ai_model_profile_fields(provider_type, name, input.max_tokens)
            .map_err(StorageError::Validation)?;

        let id = input
            .id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| format!("ai-model-profile:{}", stable_command_slug(name)));

        self.connection.execute(
            "INSERT INTO ai_model_profiles (
                id, provider_type, name, base_url, api_key, model_name,
                temperature, top_p, max_tokens, presence_penalty, frequency_penalty,
                stream, enabled, sort_order, created_at, updated_at
             )
             VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11,
                ?12, ?13, ?14, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             )
             ON CONFLICT(id) DO UPDATE SET
                provider_type = excluded.provider_type,
                name = excluded.name,
                base_url = excluded.base_url,
                api_key = excluded.api_key,
                model_name = excluded.model_name,
                temperature = excluded.temperature,
                top_p = excluded.top_p,
                max_tokens = excluded.max_tokens,
                presence_penalty = excluded.presence_penalty,
                frequency_penalty = excluded.frequency_penalty,
                stream = excluded.stream,
                enabled = excluded.enabled,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at",
            params![
                id,
                provider_type,
                name,
                base_url,
                api_key,
                model_name,
                input.temperature,
                input.top_p,
                input.max_tokens,
                input.presence_penalty,
                input.frequency_penalty,
                bool_to_i64(input.stream),
                bool_to_i64(input.enabled),
                input.sort_order,
            ],
        )?;

        self.get_ai_model_profile(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_ai_model_profile(&self, id: &str) -> Result<bool, StorageError> {
        let assistant_count: i64 = self.connection.query_row(
            "SELECT COUNT(*) FROM ai_assistants WHERE model_profile_id = ?1",
            params![id],
            |row| row.get(0),
        )?;
        if assistant_count > 0 {
            return Err(StorageError::Validation(
                "模型配置仍被助手使用，不能删除".into(),
            ));
        }

        let affected = self
            .connection
            .execute("DELETE FROM ai_model_profiles WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn list_ai_assistants(&self) -> Result<Vec<AiAssistant>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, name, icon, description, model_profile_id, system_prompt,
                    temperature, top_p, max_tokens, presence_penalty, frequency_penalty,
                    stream, enabled, sort_order, last_used_at, created_at, updated_at
             FROM ai_assistants
             ORDER BY last_used_at IS NULL ASC, last_used_at DESC, sort_order ASC, name COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], ai_assistant_from_row)?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn get_ai_assistant(&self, id: &str) -> Result<Option<AiAssistant>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, name, icon, description, model_profile_id, system_prompt,
                        temperature, top_p, max_tokens, presence_penalty, frequency_penalty,
                        stream, enabled, sort_order, last_used_at, created_at, updated_at
                 FROM ai_assistants
                 WHERE id = ?1",
                params![id],
                ai_assistant_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn upsert_ai_assistant(
        &self,
        input: AiAssistantInput,
    ) -> Result<AiAssistant, StorageError> {
        let name = input.name.trim();
        let icon = normalize_ai_assistant_icon(input.icon.trim());
        let description = input.description.trim();
        let model_profile_id = input.model_profile_id.trim();
        let system_prompt = input.system_prompt.trim();
        validate_ai_assistant_fields(name, &icon, model_profile_id)
            .map_err(StorageError::Validation)?;

        if self.get_ai_model_profile(model_profile_id)?.is_none() {
            return Err(StorageError::Validation("绑定的模型配置不存在".into()));
        }

        let id = input
            .id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| format!("ai-assistant:{}", stable_command_slug(name)));

        self.connection.execute(
            "INSERT INTO ai_assistants (
                id, name, icon, description, model_profile_id, system_prompt,
                enabled, sort_order, created_at, updated_at
             )
             VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8,
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             )
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                icon = excluded.icon,
                description = excluded.description,
                model_profile_id = excluded.model_profile_id,
                system_prompt = excluded.system_prompt,
                enabled = excluded.enabled,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at",
            params![
                id,
                name,
                icon,
                description,
                model_profile_id,
                system_prompt,
                bool_to_i64(input.enabled),
                input.sort_order,
            ],
        )?;

        self.get_ai_assistant(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_ai_assistant(&self, id: &str) -> Result<bool, StorageError> {
        if is_builtin_selection_assistant(id) {
            return Err(StorageError::Validation("内置划词助手不能删除".into()));
        }

        let affected = self
            .connection
            .execute("DELETE FROM ai_assistants WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn mark_ai_assistant_used(&self, id: &str) -> Result<(), StorageError> {
        self.connection.execute(
            "UPDATE ai_assistants
             SET last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id],
        )?;
        Ok(())
    }

    pub fn list_ai_selection_actions(&self) -> Result<Vec<AiSelectionAction>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT action.assistant_id, assistant.name, assistant.icon, assistant.description,
                    assistant.model_profile_id, assistant.system_prompt, assistant.enabled, action.show_in_selection,
                    action.selection_label, action.sort_order, action.last_provider_id,
                    action.last_model_name
             FROM ai_selection_actions action
             JOIN ai_assistants assistant ON assistant.id = action.assistant_id
             ORDER BY action.sort_order ASC, action.selection_label COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], ai_selection_action_from_row)?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn list_visible_ai_selection_actions(
        &self,
    ) -> Result<Vec<AiSelectionAction>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT action.assistant_id, assistant.name, assistant.icon, assistant.description,
                    assistant.model_profile_id, assistant.system_prompt, assistant.enabled, action.show_in_selection,
                    action.selection_label, action.sort_order, action.last_provider_id,
                    action.last_model_name
             FROM ai_selection_actions action
             JOIN ai_assistants assistant ON assistant.id = action.assistant_id
             WHERE action.show_in_selection = 1 AND assistant.enabled = 1
             ORDER BY action.sort_order ASC, action.selection_label COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], ai_selection_action_from_row)?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn get_ai_selection_action(
        &self,
        assistant_id: &str,
    ) -> Result<Option<AiSelectionAction>, StorageError> {
        self.connection
            .query_row(
                "SELECT action.assistant_id, assistant.name, assistant.icon, assistant.description,
                        assistant.model_profile_id, assistant.system_prompt, assistant.enabled, action.show_in_selection,
                        action.selection_label, action.sort_order, action.last_provider_id,
                        action.last_model_name
                 FROM ai_selection_actions action
                 JOIN ai_assistants assistant ON assistant.id = action.assistant_id
                 WHERE action.assistant_id = ?1",
                params![assistant_id],
                ai_selection_action_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn upsert_ai_selection_action(
        &self,
        input: AiSelectionActionInput,
    ) -> Result<AiSelectionAction, StorageError> {
        let assistant_id = input.assistant_id.trim();
        let selection_label = input.selection_label.trim();
        validate_ai_selection_action_fields(assistant_id, selection_label)
            .map_err(StorageError::Validation)?;
        if self.get_ai_assistant(assistant_id)?.is_none() {
            return Err(StorageError::Validation("划词助手不存在".into()));
        }

        self.connection.execute(
            "INSERT INTO ai_selection_actions (
                assistant_id, show_in_selection, selection_label, sort_order,
                last_provider_id, last_model_name, created_at, updated_at
             )
             VALUES (
                ?1, ?2, ?3, ?4, NULL, NULL,
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             )
             ON CONFLICT(assistant_id) DO UPDATE SET
                show_in_selection = excluded.show_in_selection,
                selection_label = excluded.selection_label,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at",
            params![
                assistant_id,
                bool_to_i64(input.show_in_selection),
                selection_label,
                input.sort_order,
            ],
        )?;

        self.get_ai_selection_action(assistant_id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn set_ai_selection_action_model(
        &self,
        assistant_id: &str,
        provider_id: &str,
        model_name: &str,
    ) -> Result<AiSelectionAction, StorageError> {
        let assistant_id = assistant_id.trim();
        let provider_id = provider_id.trim();
        let model_name = model_name.trim();
        validate_ai_selection_action_fields(assistant_id, "model")
            .map_err(StorageError::Validation)?;
        if provider_id.is_empty() || model_name.is_empty() {
            return Err(StorageError::Validation("划词模型不能为空".into()));
        }
        if self.get_ai_selection_action(assistant_id)?.is_none() {
            return Err(StorageError::Validation("划词助手设置不存在".into()));
        }
        if self.get_ai_provider(provider_id)?.is_none() {
            return Err(StorageError::Validation("供应商不存在".into()));
        }
        if self
            .get_ai_provider_model(provider_id, model_name)?
            .is_none()
        {
            return Err(StorageError::Validation("模型不存在".into()));
        }

        self.connection.execute(
            "UPDATE ai_selection_actions
             SET last_provider_id = ?2,
                 last_model_name = ?3,
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE assistant_id = ?1",
            params![assistant_id, provider_id, model_name],
        )?;

        self.get_ai_selection_action(assistant_id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn list_ai_conversations(
        &self,
        assistant_id: Option<&str>,
    ) -> Result<Vec<AiConversation>, StorageError> {
        let sql = if assistant_id.is_some() {
            "SELECT id, assistant_id, title, created_at, updated_at, last_message_at
             FROM ai_conversations
             WHERE assistant_id = ?1
             ORDER BY COALESCE(last_message_at, updated_at) DESC, created_at DESC"
        } else {
            "SELECT id, assistant_id, title, created_at, updated_at, last_message_at
             FROM ai_conversations
             ORDER BY COALESCE(last_message_at, updated_at) DESC, created_at DESC"
        };
        let mut statement = self.connection.prepare(sql)?;
        let rows = if let Some(assistant_id) = assistant_id {
            statement.query_map(params![assistant_id], ai_conversation_from_row)?
        } else {
            statement.query_map([], ai_conversation_from_row)?
        };
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn create_ai_conversation(
        &self,
        assistant_id: &str,
        title: &str,
    ) -> Result<AiConversation, StorageError> {
        if self.get_ai_assistant(assistant_id)?.is_none() {
            return Err(StorageError::Validation("助手不存在".into()));
        }
        let id = format!("ai-conversation:{}", random_hex_id(&self.connection)?);
        self.connection.execute(
            "INSERT INTO ai_conversations (id, assistant_id, title, created_at, updated_at)
             VALUES (?1, ?2, ?3, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
            params![id, assistant_id, title.trim()],
        )?;
        self.get_ai_conversation(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn get_ai_conversation(&self, id: &str) -> Result<Option<AiConversation>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, assistant_id, title, created_at, updated_at, last_message_at
                 FROM ai_conversations
                 WHERE id = ?1",
                params![id],
                ai_conversation_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn rename_ai_conversation(&self, id: &str, title: &str) -> Result<(), StorageError> {
        self.connection.execute(
            "UPDATE ai_conversations
             SET title = ?2,
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id, title.trim()],
        )?;
        Ok(())
    }

    pub fn delete_ai_conversation(&self, id: &str) -> Result<bool, StorageError> {
        self.connection.execute(
            "DELETE FROM ai_messages WHERE conversation_id = ?1",
            params![id],
        )?;
        let affected = self
            .connection
            .execute("DELETE FROM ai_conversations WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn list_ai_messages(&self, conversation_id: &str) -> Result<Vec<AiMessage>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, conversation_id, role, content, status, error, created_at
             FROM ai_messages
             WHERE conversation_id = ?1
             ORDER BY created_at ASC, rowid ASC",
        )?;
        let rows = statement.query_map(params![conversation_id], ai_message_from_row)?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn insert_ai_message(
        &self,
        conversation_id: &str,
        role: &str,
        content: &str,
        status: &str,
        error: Option<&str>,
    ) -> Result<AiMessage, StorageError> {
        validate_ai_message_fields(role, status).map_err(StorageError::Validation)?;
        let id = format!("ai-message:{}", random_hex_id(&self.connection)?);
        self.connection.execute(
            "INSERT INTO ai_messages (id, conversation_id, role, content, status, error, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
            params![id, conversation_id, role, content, status, error],
        )?;
        self.touch_ai_conversation_after_message(conversation_id, content)?;
        self.get_ai_message(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn update_ai_message_status(
        &self,
        id: &str,
        content: &str,
        status: &str,
        error: Option<&str>,
    ) -> Result<(), StorageError> {
        validate_ai_message_fields("assistant", status).map_err(StorageError::Validation)?;
        self.connection.execute(
            "UPDATE ai_messages
             SET content = ?2, status = ?3, error = ?4
             WHERE id = ?1",
            params![id, content, status, error],
        )?;
        Ok(())
    }

    pub fn get_ai_message(&self, id: &str) -> Result<Option<AiMessage>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, conversation_id, role, content, status, error, created_at
                 FROM ai_messages
                 WHERE id = ?1",
                params![id],
                ai_message_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn delete_ai_message(&self, id: &str) -> Result<bool, StorageError> {
        let affected = self
            .connection
            .execute("DELETE FROM ai_messages WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    fn touch_ai_conversation_after_message(
        &self,
        conversation_id: &str,
        user_content: &str,
    ) -> Result<(), StorageError> {
        let title = local_conversation_title(user_content);
        self.connection.execute(
            "UPDATE ai_conversations
             SET title = CASE WHEN title = '' THEN ?2 ELSE title END,
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                 last_message_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![conversation_id, title],
        )?;
        Ok(())
    }
}
