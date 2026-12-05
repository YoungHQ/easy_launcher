use super::rows::*;
use super::validate::*;
use super::*;

impl Storage {
    pub fn record_recent_item(
        &self,
        id: &str,
        kind: &str,
        title: &str,
        target: &str,
    ) -> Result<(), StorageError> {
        self.connection.execute(
            "INSERT INTO recent_items (id, kind, title, target, use_count, last_used_at)
             VALUES (?1, ?2, ?3, ?4, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(id) DO UPDATE SET
                kind = excluded.kind,
                title = excluded.title,
                target = excluded.target,
                use_count = recent_items.use_count + 1,
                last_used_at = excluded.last_used_at",
            params![id, kind, title, target],
        )?;

        Ok(())
    }

    pub fn list_recent_items(&self, limit: usize) -> Result<Vec<RecentItem>, StorageError> {
        if limit == 0 {
            return Ok(Vec::new());
        }

        let bounded_limit = limit.min(100) as i64;
        let mut statement = self.connection.prepare(
            "SELECT id, kind, title, target, use_count, last_used_at
             FROM recent_items
             ORDER BY last_used_at DESC, use_count DESC, title COLLATE NOCASE ASC
             LIMIT ?1",
        )?;
        let rows = statement.query_map(params![bounded_limit], recent_item_from_row)?;

        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn recent_scores(&self) -> Result<HashMap<String, f32>, StorageError> {
        self.recent_scores_at("now")
    }

    pub(super) fn recent_scores_at(&self, now: &str) -> Result<HashMap<String, f32>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, use_count, COALESCE(julianday(?1) - julianday(last_used_at), 0)
                 FROM recent_items",
        )?;
        let rows = statement.query_map(params![now], |row| {
            let id: String = row.get(0)?;
            let use_count: i64 = row.get(1)?;
            let age_days: f64 = row.get(2)?;
            Ok((id, use_count as f32, age_days))
        })?;

        let mut scores = HashMap::new();
        for row in rows {
            let (id, use_count, age_days) = row?;
            scores.insert(
                id,
                use_count.min(20.0) / 20.0 * recent_score_decay(age_days),
            );
        }

        Ok(scores)
    }

    pub fn record_query_selection(
        &self,
        normalized_query: &str,
        result_id: &str,
    ) -> Result<bool, StorageError> {
        let normalized_query = normalized_query.trim();
        let result_id = result_id.trim();
        if normalized_query.is_empty() || result_id.is_empty() {
            return Ok(false);
        }

        self.connection.execute(
            "INSERT INTO query_selection_stats (normalized_query, result_id, use_count, last_used_at)
             VALUES (?1, ?2, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(normalized_query, result_id) DO UPDATE SET
                use_count = query_selection_stats.use_count + 1,
                last_used_at = excluded.last_used_at",
            params![normalized_query, result_id],
        )?;

        Ok(true)
    }

    pub fn query_selection_scores(
        &self,
        normalized_query: &str,
    ) -> Result<HashMap<String, f32>, StorageError> {
        let normalized_query = normalized_query.trim();
        if normalized_query.is_empty() {
            return Ok(HashMap::new());
        }

        let mut statement = self.connection.prepare(
            "SELECT result_id, use_count
             FROM query_selection_stats
             WHERE normalized_query = ?1",
        )?;
        let rows = statement.query_map(params![normalized_query], |row| {
            let result_id: String = row.get(0)?;
            let use_count: i64 = row.get(1)?;
            Ok((result_id, use_count as f32))
        })?;

        let mut scores = HashMap::new();
        for row in rows {
            let (result_id, use_count) = row?;
            scores.insert(result_id, use_count.min(10.0) / 10.0 * 0.35);
        }

        Ok(scores)
    }

    pub fn clear_recent_items(&self) -> Result<usize, StorageError> {
        self.connection
            .execute("DELETE FROM recent_items", [])
            .map_err(StorageError::from)
    }

    pub fn clear_query_selection_stats(&self) -> Result<usize, StorageError> {
        self.connection
            .execute("DELETE FROM query_selection_stats", [])
            .map_err(StorageError::from)
    }

    pub fn clear_ranking_learning(&self) -> Result<usize, StorageError> {
        let recent_count = self.clear_recent_items()?;
        let query_count = self.clear_query_selection_stats()?;
        Ok(recent_count + query_count)
    }

    pub fn list_pinned_results(&self) -> Result<Vec<PinnedResult>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT result_id, kind, title, target, created_at, updated_at
             FROM pinned_results
             ORDER BY updated_at DESC, title COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], pinned_result_from_row)?;

        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn pinned_result_scores(&self) -> Result<HashMap<String, f32>, StorageError> {
        let mut scores = HashMap::new();
        for (index, result) in self.list_pinned_results()?.into_iter().enumerate() {
            scores.insert(result.result_id, 0.65 - (index.min(1000) as f32 * 0.00001));
        }
        Ok(scores)
    }

    pub fn set_result_pinned(
        &self,
        input: PinnedResultInput,
        pinned: bool,
    ) -> Result<Option<PinnedResult>, StorageError> {
        let result_id = input.result_id.trim();
        if result_id.is_empty() {
            return Err(StorageError::Validation("结果 ID 不能为空".into()));
        }

        if !pinned {
            self.delete_pinned_result(result_id)?;
            return Ok(None);
        }

        let kind = input.kind.trim();
        let title = input.title.trim();
        let target = input.target.trim();
        if kind.is_empty() || title.is_empty() {
            return Err(StorageError::Validation("固定结果缺少类型或标题".into()));
        }

        self.connection.execute(
            "INSERT INTO pinned_results (result_id, kind, title, target, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(result_id) DO UPDATE SET
                kind = excluded.kind,
                title = excluded.title,
                target = excluded.target,
                updated_at = excluded.updated_at",
            params![result_id, kind, title, target],
        )?;

        self.get_pinned_result(result_id)
    }

    pub fn delete_pinned_result(&self, result_id: &str) -> Result<bool, StorageError> {
        let affected = self.connection.execute(
            "DELETE FROM pinned_results WHERE result_id = ?1",
            params![result_id],
        )?;
        Ok(affected > 0)
    }

    pub fn get_pinned_result(&self, result_id: &str) -> Result<Option<PinnedResult>, StorageError> {
        self.connection
            .query_row(
                "SELECT result_id, kind, title, target, created_at, updated_at
                 FROM pinned_results
                 WHERE result_id = ?1",
                params![result_id],
                pinned_result_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn list_result_aliases(&self) -> Result<Vec<ResultAlias>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT alias, normalized_alias, result_id, kind, title, target, created_at, updated_at
             FROM result_aliases
             ORDER BY alias COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], result_alias_from_row)?;

        rows.collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::from)
    }

    pub fn upsert_result_alias(
        &self,
        input: ResultAliasInput,
    ) -> Result<ResultAlias, StorageError> {
        let alias = input.alias.trim();
        let normalized_alias = normalize_result_alias(alias)?;
        let result_id = input.result_id.trim();
        let kind = input.kind.trim();
        let title = input.title.trim();
        let target = input.target.trim();
        if result_id.is_empty() || kind.is_empty() || title.is_empty() {
            return Err(StorageError::Validation("Alias 目标结果不完整".into()));
        }

        let tool_menu_alias_conflict = self
            .get_setting("tools.menu.alias")?
            .map(|value| value.trim().eq_ignore_ascii_case(&normalized_alias))
            .unwrap_or(false);
        if tool_menu_alias_conflict {
            return Err(StorageError::Validation("Alias 与快捷入口冲突".into()));
        }

        let web_keyword_conflict = self
            .connection
            .query_row(
                "SELECT 1 FROM web_search_templates WHERE lower(keyword) = lower(?1)",
                params![normalized_alias],
                |_| Ok(()),
            )
            .optional()?
            .is_some();
        if web_keyword_conflict {
            return Err(StorageError::Validation(
                "Alias 与网页搜索关键词冲突".into(),
            ));
        }

        let existing_result_id = self
            .connection
            .query_row(
                "SELECT result_id FROM result_aliases WHERE normalized_alias = ?1",
                params![normalized_alias],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        if existing_result_id
            .as_deref()
            .is_some_and(|existing| existing != result_id)
        {
            return Err(StorageError::Validation("Alias 已被其他结果使用".into()));
        }

        self.connection.execute(
            "INSERT INTO result_aliases (
                alias, normalized_alias, result_id, kind, title, target, created_at, updated_at
             )
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(normalized_alias) DO UPDATE SET
                alias = excluded.alias,
                result_id = excluded.result_id,
                kind = excluded.kind,
                title = excluded.title,
                target = excluded.target,
                updated_at = excluded.updated_at",
            params![alias, normalized_alias, result_id, kind, title, target],
        )?;

        self.get_result_alias(&normalized_alias)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_result_alias(&self, normalized_alias: &str) -> Result<bool, StorageError> {
        let normalized_alias = normalize_result_alias(normalized_alias)?;
        let affected = self.connection.execute(
            "DELETE FROM result_aliases WHERE normalized_alias = ?1",
            params![normalized_alias],
        )?;
        Ok(affected > 0)
    }

    pub fn get_result_alias(
        &self,
        normalized_alias: &str,
    ) -> Result<Option<ResultAlias>, StorageError> {
        self.connection
            .query_row(
                "SELECT alias, normalized_alias, result_id, kind, title, target, created_at, updated_at
                 FROM result_aliases
                 WHERE normalized_alias = ?1",
                params![normalized_alias],
                result_alias_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn list_exclusion_rules(&self) -> Result<Vec<ExclusionRule>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, match_type, pattern, created_at, updated_at
             FROM exclusion_rules
             ORDER BY updated_at DESC, rowid DESC",
        )?;
        let rows = statement.query_map([], exclusion_rule_from_row)?;

        let mut rules = Vec::new();
        for row in rows {
            rules.push(row?);
        }

        Ok(rules)
    }

    pub fn upsert_exclusion_rule(
        &self,
        input: ExclusionRuleInput,
    ) -> Result<ExclusionRule, StorageError> {
        let match_type = normalize_exclusion_match_type(input.match_type.trim(), &input.pattern);
        let pattern = input.pattern.trim();
        validate_exclusion_rule_fields(&match_type, pattern).map_err(StorageError::Validation)?;
        let legacy_match_type = legacy_exclusion_match_type_for(&match_type);

        let existing_id = self
            .connection
            .query_row(
                "SELECT id FROM exclusion_rules
                 WHERE (lower(match_type) = lower(?1) OR lower(match_type) = lower(?3))
                    AND lower(pattern) = lower(?2)",
                params![match_type, pattern, legacy_match_type],
                |row| row.get::<_, String>(0),
            )
            .optional()?;

        if let (Some(existing_id), Some(input_id)) = (existing_id.as_deref(), input.id.as_deref()) {
            if existing_id != input_id {
                return Err(StorageError::Validation("排除规则已存在".into()));
            }
        } else if existing_id.is_some() && input.id.is_none() {
            return Err(StorageError::Validation("排除规则已存在".into()));
        }

        let id = input
            .id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| {
                format!(
                    "exclusion-rule:{}:{}",
                    match_type,
                    stable_command_slug(&format!("{match_type}:{pattern}"))
                )
            });

        self.connection.execute(
            "INSERT INTO exclusion_rules (id, match_type, pattern, created_at, updated_at)
             VALUES (?1, ?2, ?3, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(id) DO UPDATE SET
                match_type = excluded.match_type,
                pattern = excluded.pattern,
                updated_at = excluded.updated_at",
            params![id, match_type, pattern],
        )?;

        self.get_exclusion_rule(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_exclusion_rule(&self, id: &str) -> Result<bool, StorageError> {
        let affected = self
            .connection
            .execute("DELETE FROM exclusion_rules WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn get_exclusion_rule(&self, id: &str) -> Result<Option<ExclusionRule>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, match_type, pattern, created_at, updated_at
                 FROM exclusion_rules
                 WHERE id = ?1",
                params![id],
                exclusion_rule_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }
}
