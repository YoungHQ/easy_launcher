use super::*;
use std::cell::{Cell, RefCell};

const INSTALLED_COMMAND: &str = r#""E:\Easy Launcher\easy-launcher.exe""#;
const OLD_COMMAND: &str = r#""D:\workspace\target\debug\easy-launcher.exe""#;

#[derive(Default)]
struct TestRegistration {
    command: RefCell<Option<String>>,
    reads: Cell<usize>,
    writes: Cell<usize>,
    fail_read: bool,
    fail_write: bool,
}

impl TestRegistration {
    fn existing(command: &str) -> Self {
        Self {
            command: RefCell::new(Some(command.into())),
            ..Self::default()
        }
    }
}

impl StartupRegistration for TestRegistration {
    fn read_command(&self) -> Result<Option<String>, String> {
        self.reads.set(self.reads.get() + 1);
        if self.fail_read {
            return Err("registry read failed".into());
        }
        Ok(self.command.borrow().clone())
    }

    fn write_command(&self, command: Option<&str>) -> Result<(), String> {
        self.writes.set(self.writes.get() + 1);
        if self.fail_write {
            return Err("registry write failed".into());
        }
        *self.command.borrow_mut() = command.map(str::to_string);
        Ok(())
    }
}

fn storage(enabled: bool) -> Storage {
    let connection = rusqlite::Connection::open_in_memory().unwrap();
    crate::storage::initialize_schema_for_tests(&connection);
    let storage = Storage::from_connection_for_tests(connection);
    save_enabled(&storage, enabled).unwrap();
    storage
}

fn saved_enabled(storage: &Storage) -> String {
    storage.get_setting(STARTUP_SETTING_KEY).unwrap().unwrap()
}

#[test]
fn installed_app_repairs_old_debug_startup_path() {
    let storage = storage(true);
    let entry = TestRegistration::existing(OLD_COMMAND);
    reconcile_with_registration(&storage, &entry, false, INSTALLED_COMMAND).unwrap();
    assert_eq!(entry.command.borrow().as_deref(), Some(INSTALLED_COMMAND));
    assert_eq!(entry.writes.get(), 1);
    assert_eq!(saved_enabled(&storage), "true");
}

#[test]
fn reinstalled_app_repairs_path_even_when_saved_preference_is_stale() {
    let storage = storage(false);
    let entry = TestRegistration::existing(r#""C:\Old Install\easy-launcher.exe""#);
    reconcile_with_registration(&storage, &entry, false, INSTALLED_COMMAND).unwrap();
    assert_eq!(entry.command.borrow().as_deref(), Some(INSTALLED_COMMAND));
    assert_eq!(saved_enabled(&storage), "true");
}

#[test]
fn matching_registration_is_not_rewritten_including_path_case() {
    let storage = storage(false);
    let entry = TestRegistration::existing(&INSTALLED_COMMAND.to_lowercase());
    reconcile_with_registration(&storage, &entry, false, INSTALLED_COMMAND).unwrap();
    assert_eq!(entry.writes.get(), 0);
    assert_eq!(saved_enabled(&storage), "true");
}

#[test]
fn removed_startup_entry_is_not_recreated_from_stale_saved_preference() {
    let storage = storage(true);
    let entry = TestRegistration::default();
    reconcile_with_registration(&storage, &entry, false, INSTALLED_COMMAND).unwrap();
    assert_eq!(entry.command.borrow().as_deref(), None);
    assert_eq!(entry.writes.get(), 0);
    assert_eq!(saved_enabled(&storage), "false");
}

#[test]
fn first_install_does_not_enable_startup() {
    let storage = storage(false);
    let entry = TestRegistration::default();
    reconcile_with_registration(&storage, &entry, false, INSTALLED_COMMAND).unwrap();
    assert_eq!(entry.writes.get(), 0);
    assert_eq!(saved_enabled(&storage), "false");
}

#[test]
fn development_startup_does_not_touch_registration_or_shared_preference() {
    let storage = storage(false);
    let entry = TestRegistration::existing(INSTALLED_COMMAND);
    reconcile_with_registration(&storage, &entry, true, OLD_COMMAND).unwrap();
    assert_eq!(entry.reads.get(), 0);
    assert_eq!(entry.writes.get(), 0);
    assert_eq!(saved_enabled(&storage), "false");
}

#[test]
fn development_toggles_cannot_enable_or_disable_installed_startup() {
    let storage = storage(true);
    let entry = TestRegistration::existing(INSTALLED_COMMAND);
    for enabled in [true, false] {
        assert_eq!(
            apply_with_registration(&storage, &entry, true, enabled, OLD_COMMAND).unwrap_err(),
            DEVELOPMENT_STARTUP_ERROR,
        );
    }
    assert_eq!(entry.writes.get(), 0);
    assert_eq!(saved_enabled(&storage), "true");
}

#[test]
fn packaged_app_can_enable_and_disable_startup() {
    let storage = storage(false);
    let entry = TestRegistration::default();
    apply_with_registration(&storage, &entry, false, true, INSTALLED_COMMAND).unwrap();
    assert_eq!(entry.command.borrow().as_deref(), Some(INSTALLED_COMMAND));
    assert_eq!(saved_enabled(&storage), "true");
    apply_with_registration(&storage, &entry, false, false, INSTALLED_COMMAND).unwrap();
    assert_eq!(entry.command.borrow().as_deref(), None);
    assert_eq!(saved_enabled(&storage), "false");
}

#[test]
fn failed_toggle_does_not_persist_success() {
    let storage = storage(true);
    let entry = TestRegistration {
        fail_write: true,
        ..TestRegistration::existing(INSTALLED_COMMAND)
    };
    assert!(apply_with_registration(&storage, &entry, false, false, INSTALLED_COMMAND).is_err());
    assert_eq!(saved_enabled(&storage), "true");
    assert_eq!(entry.command.borrow().as_deref(), Some(INSTALLED_COMMAND));
}

#[test]
fn failed_registry_read_does_not_clear_saved_preference() {
    let storage = storage(true);
    let entry = TestRegistration {
        fail_read: true,
        ..TestRegistration::default()
    };
    assert!(reconcile_with_registration(&storage, &entry, false, INSTALLED_COMMAND).is_err());
    assert_eq!(entry.writes.get(), 0);
    assert_eq!(saved_enabled(&storage), "true");
}

#[test]
fn failed_path_repair_does_not_persist_success() {
    let storage = storage(false);
    let entry = TestRegistration {
        fail_write: true,
        ..TestRegistration::existing(OLD_COMMAND)
    };
    assert!(reconcile_with_registration(&storage, &entry, false, INSTALLED_COMMAND).is_err());
    assert_eq!(saved_enabled(&storage), "false");
    assert_eq!(entry.command.borrow().as_deref(), Some(OLD_COMMAND));
}
