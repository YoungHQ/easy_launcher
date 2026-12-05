use chrono::{DateTime, Duration as ChronoDuration, SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

mod ai;
mod commands;
mod error;
mod models;
mod phrases;
mod rows;
mod rules;
mod schema;
mod schema_helpers;
mod selection_marks;
mod settings;
mod templates;
#[cfg(test)]
mod tests;
mod todos;
mod validate;

pub use error::{StorageError, StorageStatus};
pub use models::*;
pub use schema_helpers::data_dir;
#[allow(unused_imports)]
pub use validate::{
    local_conversation_title, parse_selection_mark_limit, selection_conversation_title,
    validate_selection_mark_limit,
};

#[cfg(test)]
pub(crate) use schema_helpers::initialize_schema_for_tests;

pub type StorageState = Arc<Mutex<Storage>>;

const APP_DATA_DIR: &str = "EasyLauncher";
const WEB_SEARCH_QUERY_PLACEHOLDER: &str = "{query}";
const SELECTION_MARK_TEXT_MAX_CHARS: usize = 20_000;
pub const SELECTION_MARK_LIMIT_SETTING_KEY: &str = "selection.mark.limit";
pub const SELECTION_MARK_LIMIT_MIN: usize = 50;
pub const SELECTION_MARK_LIMIT_DEFAULT: usize = 500;
pub const SELECTION_MARK_LIMIT_MAX: usize = 5_000;
const TODO_TEXT_MAX_CHARS: usize = 20_000;
pub const DEFAULT_AI_MODEL_PROFILE_ID: &str = "default-openai-compatible";
pub const DEFAULT_AI_PROVIDER_ID: &str = "default-openai-compatible-provider";
pub const DEFAULT_AI_ASSISTANT_ID: &str = "default-assistant";
pub const TRANSLATION_AI_ASSISTANT_ID: &str = "translation-assistant";
pub const SUMMARY_AI_ASSISTANT_ID: &str = "summary-assistant";
pub const PROFESSIONAL_EXPLANATION_AI_ASSISTANT_ID: &str = "professional-explanation-assistant";
pub const POLISH_AI_ASSISTANT_ID: &str = "polish-assistant";
pub const KEY_POINTS_AI_ASSISTANT_ID: &str = "key-points-assistant";

pub struct Storage {
    database_path: PathBuf,
    connection: Connection,
}
