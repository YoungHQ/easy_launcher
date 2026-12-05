use super::rows::*;
use super::validate::*;
use super::*;

impl Storage {
    pub fn list_phrases(&self) -> Result<Vec<Phrase>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, title, text, created_at, updated_at, use_count
             FROM phrases
             ORDER BY title COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], phrase_from_row)?;

        let mut phrases = Vec::new();
        for row in rows {
            phrases.push(row?);
        }

        Ok(phrases)
    }

    pub fn upsert_phrase(&self, input: PhraseInput) -> Result<Phrase, StorageError> {
        let title = input.title.trim();
        let text = input.text.trim();
        validate_phrase_fields(title, text).map_err(StorageError::Validation)?;

        let existing_id = self
            .connection
            .query_row(
                "SELECT id FROM phrases WHERE lower(title) = lower(?1)",
                params![title],
                |row| row.get::<_, String>(0),
            )
            .optional()?;

        if let (Some(existing_id), Some(input_id)) = (existing_id.as_deref(), input.id.as_deref()) {
            if existing_id != input_id {
                return Err(StorageError::Validation("快捷短语标题已存在".into()));
            }
        } else if existing_id.is_some() && input.id.is_none() {
            return Err(StorageError::Validation("快捷短语标题已存在".into()));
        }

        let id = input
            .id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| format!("phrase:{}", stable_command_slug(title)));

        self.connection.execute(
            "INSERT INTO phrases (id, title, text, created_at, updated_at, use_count)
             VALUES (?1, ?2, ?3, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 0)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                text = excluded.text,
                updated_at = excluded.updated_at",
            params![id, title, text],
        )?;

        self.get_phrase(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_phrase(&self, id: &str) -> Result<bool, StorageError> {
        let affected = self
            .connection
            .execute("DELETE FROM phrases WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn get_phrase(&self, id: &str) -> Result<Option<Phrase>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, title, text, created_at, updated_at, use_count
                 FROM phrases
                 WHERE id = ?1",
                params![id],
                phrase_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }

    pub fn mark_phrase_used(&self, id: &str) -> Result<(), StorageError> {
        self.connection.execute(
            "UPDATE phrases
             SET use_count = use_count + 1,
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id],
        )?;

        Ok(())
    }
}
