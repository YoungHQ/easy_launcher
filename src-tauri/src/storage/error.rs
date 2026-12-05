use serde::Serialize;
use std::fmt;

#[derive(Debug)]
pub enum StorageError {
    AppDataDirUnavailable,
    Io(std::io::Error),
    Sqlite(rusqlite::Error),
    Validation(String),
}

impl fmt::Display for StorageError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            StorageError::AppDataDirUnavailable => {
                write!(formatter, "无法获取 LocalAppData 目录")
            }
            StorageError::Io(error) => write!(formatter, "文件系统错误：{error}"),
            StorageError::Sqlite(error) => write!(formatter, "SQLite 错误：{error}"),
            StorageError::Validation(message) => write!(formatter, "{message}"),
        }
    }
}

impl From<std::io::Error> for StorageError {
    fn from(error: std::io::Error) -> Self {
        StorageError::Io(error)
    }
}

impl From<rusqlite::Error> for StorageError {
    fn from(error: rusqlite::Error) -> Self {
        StorageError::Sqlite(error)
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageStatus {
    pub data_dir: String,
    pub database_path: String,
    pub initialized: bool,
}
