use super::*;

impl Storage {
    pub fn get_setting(&self, key: &str) -> Result<Option<String>, StorageError> {
        let mut statement = self
            .connection
            .prepare("SELECT value FROM settings WHERE key = ?1")?;
        let mut rows = statement.query(params![key])?;

        if let Some(row) = rows.next()? {
            Ok(Some(row.get(0)?))
        } else {
            Ok(None)
        }
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), StorageError> {
        self.connection.execute(
            "INSERT INTO settings (key, value, updated_at)
             VALUES (?1, ?2, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = excluded.updated_at",
            params![key, value],
        )?;

        Ok(())
    }

    pub fn export_settings(&self, keys: &[&str]) -> Result<HashMap<String, String>, StorageError> {
        let mut settings = HashMap::new();
        for key in keys {
            if let Some(value) = self.get_setting(key)? {
                settings.insert((*key).to_string(), value);
            }
        }

        Ok(settings)
    }
}
