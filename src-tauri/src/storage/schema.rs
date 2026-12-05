use super::schema_helpers::*;
use super::*;

impl Storage {
    pub fn initialize() -> Result<Self, StorageError> {
        let data_dir = data_dir()?;
        fs::create_dir_all(data_dir.join("exports"))?;
        fs::create_dir_all(data_dir.join("logs"))?;

        let database_path = data_dir.join("data.db");
        let connection = Connection::open(&database_path)?;
        configure_connection(&connection)?;
        initialize_schema(&connection)?;
        seed_defaults(&connection)?;

        Ok(Self {
            database_path,
            connection,
        })
    }

    pub fn status(&self) -> StorageStatus {
        let data_dir = self
            .database_path
            .parent()
            .map(|path| path.display().to_string())
            .unwrap_or_default();

        StorageStatus {
            data_dir,
            database_path: self.database_path.display().to_string(),
            initialized: true,
        }
    }

    #[cfg(test)]
    pub(crate) fn from_connection_for_tests(connection: Connection) -> Self {
        Self {
            database_path: PathBuf::from("memory"),
            connection,
        }
    }
}
