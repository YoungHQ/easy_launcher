use super::rows::*;
use super::validate::*;
use super::*;

impl Storage {
    pub fn list_web_search_templates(&self) -> Result<Vec<WebSearchTemplate>, StorageError> {
        let mut statement = self.connection.prepare(
            "SELECT id, keyword, name, url_template, created_at, updated_at
             FROM web_search_templates
             ORDER BY keyword COLLATE NOCASE ASC",
        )?;
        let rows = statement.query_map([], web_search_template_from_row)?;

        let mut templates = Vec::new();
        for row in rows {
            templates.push(row?);
        }

        Ok(templates)
    }

    pub fn upsert_web_search_template(
        &self,
        input: WebSearchTemplateInput,
    ) -> Result<WebSearchTemplate, StorageError> {
        let keyword = input.keyword.trim().to_lowercase();
        let name = input.name.trim();
        let url_template = input.url_template.trim();
        validate_web_search_template_fields(&keyword, name, url_template)
            .map_err(StorageError::Validation)?;

        let existing_id = self
            .connection
            .query_row(
                "SELECT id FROM web_search_templates WHERE lower(keyword) = lower(?1)",
                params![keyword],
                |row| row.get::<_, String>(0),
            )
            .optional()?;

        if let (Some(existing_id), Some(input_id)) = (existing_id.as_deref(), input.id.as_deref()) {
            if existing_id != input_id {
                return Err(StorageError::Validation("网页搜索关键词已存在".into()));
            }
        } else if existing_id.is_some() && input.id.is_none() {
            return Err(StorageError::Validation("网页搜索关键词已存在".into()));
        }

        let id = input
            .id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| format!("web-search:{}", stable_command_slug(&keyword)));

        self.connection.execute(
            "INSERT INTO web_search_templates (id, keyword, name, url_template, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(id) DO UPDATE SET
                keyword = excluded.keyword,
                name = excluded.name,
                url_template = excluded.url_template,
                updated_at = excluded.updated_at",
            params![id, keyword, name, url_template],
        )?;

        self.get_web_search_template(&id)?
            .ok_or_else(|| StorageError::Sqlite(rusqlite::Error::QueryReturnedNoRows))
    }

    pub fn delete_web_search_template(&self, id: &str) -> Result<bool, StorageError> {
        let affected = self.connection.execute(
            "DELETE FROM web_search_templates WHERE id = ?1",
            params![id],
        )?;
        Ok(affected > 0)
    }

    pub fn get_web_search_template(
        &self,
        id: &str,
    ) -> Result<Option<WebSearchTemplate>, StorageError> {
        self.connection
            .query_row(
                "SELECT id, keyword, name, url_template, created_at, updated_at
                 FROM web_search_templates
                 WHERE id = ?1",
                params![id],
                web_search_template_from_row,
            )
            .optional()
            .map_err(StorageError::from)
    }
}
