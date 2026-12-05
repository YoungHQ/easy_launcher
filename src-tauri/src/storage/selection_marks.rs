use super::rows::*;
use super::validate::*;
use super::*;

impl Storage {
    pub fn list_selection_marks(&self) -> Result<Vec<SelectionMark>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, text, source_app, created_at, last_used_at, use_count
             FROM selection_marks
             ORDER BY created_at DESC, id DESC",
        )?;
        let rows = statement.query_map([], selection_mark_from_row)?;

        let mut marks = Vec::new();
        for row in rows {
            marks.push(row?);
        }

        Ok(marks)
    }

    pub fn save_selection_mark(
        &self,
        input: SelectionMarkInput,
    ) -> Result<SelectionMark, StorageError> {
        let limit = self.selection_mark_limit()?;
        self.save_selection_mark_with_limit(input, limit)
    }

    pub(crate) fn save_selection_mark_with_limit(
        &self,
        input: SelectionMarkInput,
        limit: usize,
    ) -> Result<SelectionMark, StorageError> {
        let text = input.text.trim();
        validate_selection_mark_text(text).map_err(StorageError::Validation)?;
        let source_app = normalize_optional_text(input.source_app);
        let id = generated_record_id("mark");

        self.connection.execute(
            "INSERT INTO selection_marks (id, text, source_app, created_at, last_used_at, use_count)
             VALUES (
                ?1,
                ?2,
                ?3,
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                0
             )",
            params![id, text, source_app],
        )?;
        self.prune_selection_marks(limit)?;

        self.get_selection_mark(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_selection_mark(&self, id: &str) -> Result<bool, StorageError> {
        let affected = self
            .connection
            .execute("DELETE FROM selection_marks WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn update_selection_mark(
        &self,
        input: SelectionMarkUpdateInput,
    ) -> Result<SelectionMark, StorageError> {
        let id = input.id;
        let text = input.text.trim();
        validate_selection_mark_text(text).map_err(StorageError::Validation)?;

        let affected = self.connection.execute(
            "UPDATE selection_marks
             SET text = ?2
             WHERE id = ?1",
            params![id, text],
        )?;

        if affected == 0 {
            return Err(StorageError::Validation("划词记录不存在".into()));
        }

        self.get_selection_mark(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn clear_selection_marks(&self) -> Result<usize, StorageError> {
        let affected = self.connection.execute("DELETE FROM selection_marks", [])?;
        Ok(affected)
    }

    pub fn mark_selection_mark_used(&self, id: &str) -> Result<(), StorageError> {
        self.connection.execute(
            "UPDATE selection_marks
             SET use_count = use_count + 1,
                 last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id],
        )?;

        Ok(())
    }

    pub fn get_selection_mark(&self, id: &str) -> Result<Option<SelectionMark>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, text, source_app, created_at, last_used_at, use_count
                 FROM selection_marks
                 WHERE id = ?1",
                params![id],
                selection_mark_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn selection_mark_limit(&self) -> Result<usize, StorageError> {
        let value = self.get_setting(SELECTION_MARK_LIMIT_SETTING_KEY)?;
        Ok(parse_selection_mark_limit(value.as_deref()).unwrap_or(SELECTION_MARK_LIMIT_DEFAULT))
    }

    pub fn set_selection_mark_limit(&self, limit: usize) -> Result<usize, StorageError> {
        validate_selection_mark_limit(limit).map_err(StorageError::Validation)?;
        self.set_setting(SELECTION_MARK_LIMIT_SETTING_KEY, &limit.to_string())?;
        self.prune_selection_marks(limit)
    }

    pub fn prune_selection_marks(&self, limit: usize) -> Result<usize, StorageError> {
        if limit == 0 {
            return self
                .connection
                .execute("DELETE FROM selection_marks", [])
                .map_err(StorageError::from);
        }

        let count =
            self.connection
                .query_row("SELECT COUNT(*) FROM selection_marks", [], |row| {
                    row.get::<_, i64>(0)
                })?;
        let overflow = count - limit as i64;
        if overflow <= 0 {
            return Ok(0);
        }

        let affected = self.connection.execute(
            "DELETE FROM selection_marks
             WHERE id IN (
                SELECT id
                FROM selection_marks
                ORDER BY last_used_at ASC, created_at ASC, rowid ASC
                LIMIT ?1
             )",
            params![overflow],
        )?;
        Ok(affected)
    }
}
