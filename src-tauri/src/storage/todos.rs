use super::rows::*;
use super::validate::*;
use super::*;

impl Storage {
    pub fn list_todos(
        &self,
        status: Option<&str>,
        query: Option<&str>,
    ) -> Result<Vec<Todo>, StorageError> {
        let status = normalize_todo_list_status(status).map_err(StorageError::Validation)?;
        let query = query.unwrap_or_default().trim().to_lowercase();
        let query_pattern = format!("%{}%", escape_like_query(&query));
        let mut statement = self.connection.prepare(
            "SELECT id, text, source_app, remind_at, status, last_notified_at, created_at, updated_at
             FROM todos
             WHERE (?1 = 'all' OR status = ?1)
               AND (?2 = '' OR lower(text) LIKE ?3 ESCAPE '\\')
             ORDER BY
               CASE WHEN status = 'pending' AND remind_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now') THEN 0 ELSE 1 END ASC,
               remind_at ASC,
               created_at DESC",
        )?;
        let rows = statement.query_map(params![status, query, query_pattern], todo_from_row)?;

        let mut todos = Vec::new();
        for row in rows {
            todos.push(row?);
        }

        Ok(todos)
    }

    pub fn save_todo(&self, input: TodoInput) -> Result<Todo, StorageError> {
        let text = input.text.trim();
        validate_todo_text(text).map_err(StorageError::Validation)?;
        let remind_at =
            parse_future_utc_time(&input.remind_at).map_err(StorageError::Validation)?;
        let source_app = normalize_optional_text(input.source_app);
        let id = generated_record_id("todo");

        self.connection.execute(
            "INSERT INTO todos (id, text, source_app, remind_at, status, last_notified_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, 'pending', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
            params![id, text, source_app, remind_at],
        )?;

        self.get_todo(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn update_todo(&self, input: TodoUpdateInput) -> Result<Todo, StorageError> {
        let id = input.id;
        let existing = self
            .get_todo(&id)?
            .ok_or_else(|| StorageError::Validation("待办不存在".into()))?;
        let text = input
            .text
            .as_deref()
            .map(str::trim)
            .unwrap_or(existing.text.as_str());
        validate_todo_text(text).map_err(StorageError::Validation)?;
        let remind_at = match input.remind_at.as_deref() {
            Some(value) => parse_future_utc_time(value).map_err(StorageError::Validation)?,
            None => existing.remind_at,
        };

        self.connection.execute(
            "UPDATE todos
             SET text = ?2,
                 remind_at = ?3,
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id, text, remind_at],
        )?;

        self.get_todo(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn complete_todo(&self, id: &str) -> Result<Todo, StorageError> {
        self.connection.execute(
            "UPDATE todos
             SET status = 'done',
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id],
        )?;

        self.get_todo(id)?
            .ok_or_else(|| StorageError::Validation("待办不存在".into()))
    }

    pub fn snooze_todo(&self, id: &str, minutes: i64) -> Result<Todo, StorageError> {
        if !(1..=1440).contains(&minutes) {
            return Err(StorageError::Validation(
                "稍后提醒时间必须在 1 到 1440 分钟之间".into(),
            ));
        }
        let remind_at = utc_time_string(Utc::now() + ChronoDuration::minutes(minutes));
        self.connection.execute(
            "UPDATE todos
             SET remind_at = ?2,
                 status = 'pending',
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id, remind_at],
        )?;

        self.get_todo(id)?
            .ok_or_else(|| StorageError::Validation("待办不存在".into()))
    }

    pub fn delete_todo(&self, id: &str) -> Result<bool, StorageError> {
        let affected = self
            .connection
            .execute("DELETE FROM todos WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn clear_completed_todos(&self) -> Result<usize, StorageError> {
        let affected = self
            .connection
            .execute("DELETE FROM todos WHERE status = 'done'", [])?;
        Ok(affected)
    }

    pub fn due_todos(&self, now: DateTime<Utc>) -> Result<Vec<Todo>, StorageError> {
        let now = utc_time_string(now);
        let mut statement = self.connection.prepare(
            "SELECT id, text, source_app, remind_at, status, last_notified_at, created_at, updated_at
             FROM todos
             WHERE status = 'pending' AND remind_at <= ?1
             ORDER BY remind_at ASC, created_at ASC",
        )?;
        let rows = statement.query_map(params![now], todo_from_row)?;

        let mut todos = Vec::new();
        for row in rows {
            todos.push(row?);
        }

        Ok(todos)
    }

    pub fn mark_todo_notified(&self, id: &str) -> Result<(), StorageError> {
        self.connection.execute(
            "UPDATE todos
             SET last_notified_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?1",
            params![id],
        )?;

        Ok(())
    }

    pub fn get_todo(&self, id: &str) -> Result<Option<Todo>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, text, source_app, remind_at, status, last_notified_at, created_at, updated_at
                 FROM todos
                 WHERE id = ?1",
                params![id],
                todo_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }
}
