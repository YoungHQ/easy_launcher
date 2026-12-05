use super::rows::*;
use super::validate::*;
use super::*;

impl Storage {
    pub fn list_custom_commands(&self) -> Result<Vec<CustomCommand>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, name, command_type, target, shell, keep_window, execution_policy, created_at, updated_at
             FROM custom_commands
             ORDER BY name COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], custom_command_from_row)?;

        let mut commands = Vec::new();
        for row in rows {
            commands.push(row?);
        }

        Ok(commands)
    }

    pub fn upsert_custom_command(
        &self,
        input: CustomCommandInput,
    ) -> Result<CustomCommand, StorageError> {
        let name = input.name.trim();
        let command_type = input.command_type.trim();
        let target = input.target.trim();
        validate_custom_command_fields(name, command_type, target)
            .map_err(StorageError::Validation)?;
        let (shell, keep_window, execution_policy) = normalize_custom_command_options(
            command_type,
            input.shell.as_deref(),
            input.keep_window,
            input.execution_policy.as_deref(),
        )
        .map_err(StorageError::Validation)?;
        let keep_window_value = keep_window.map(|value| if value { 1_i64 } else { 0_i64 });

        let existing_command = self
            .connection
            .query_row(
                "SELECT id, command_type, target FROM custom_commands WHERE lower(name) = lower(?1)",
                params![name],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                    ))
                },
            )
            .optional()?;

        if let (Some((existing_id, existing_type, existing_target)), Some(input_id)) =
            (existing_command.as_ref(), input.id.as_deref())
        {
            if existing_id != input_id {
                return Err(StorageError::Validation(custom_command_duplicate_message(
                    name,
                    existing_type,
                    existing_target,
                )));
            }
        } else if let Some((_, existing_type, existing_target)) = existing_command.as_ref() {
            return Err(StorageError::Validation(custom_command_duplicate_message(
                name,
                existing_type,
                existing_target,
            )));
        }

        let id = input
            .id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| format!("custom-command:{}", stable_command_slug(name)));

        self.connection.execute(
            "INSERT INTO custom_commands (
                id, name, command_type, target, shell, keep_window, execution_policy, created_at, updated_at
             )
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                command_type = excluded.command_type,
                target = excluded.target,
                shell = excluded.shell,
                keep_window = excluded.keep_window,
                execution_policy = excluded.execution_policy,
                updated_at = excluded.updated_at",
            params![
                id,
                name,
                command_type,
                target,
                shell,
                keep_window_value,
                execution_policy
            ],
        )?;

        self.get_custom_command(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_custom_command(&self, id: &str) -> Result<bool, StorageError> {
        let affected = self
            .connection
            .execute("DELETE FROM custom_commands WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn get_custom_command(&self, id: &str) -> Result<Option<CustomCommand>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, name, command_type, target, shell, keep_window, execution_policy, created_at, updated_at
                 FROM custom_commands
                 WHERE id = ?1",
                params![id],
                custom_command_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }
}
