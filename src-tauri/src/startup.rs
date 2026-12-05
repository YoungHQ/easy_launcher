//! Keep the current user's startup registration in sync with the installed app.

use crate::storage::Storage;
use tauri::AppHandle;

#[cfg(windows)]
mod registry;
#[cfg(test)]
mod tests;

const STARTUP_SETTING_KEY: &str = "startup.enabled";
const DEVELOPMENT_STARTUP_ERROR: &str = "开发模式不能修改开机自启动，请在安装版中设置";

trait StartupRegistration {
    fn read_command(&self) -> Result<Option<String>, String>;
    fn write_command(&self, command: Option<&str>) -> Result<(), String>;
}

fn save_enabled(storage: &Storage, enabled: bool) -> Result<(), String> {
    let value = if enabled { "true" } else { "false" };
    if storage
        .get_setting(STARTUP_SETTING_KEY)
        .map_err(|error| error.to_string())?
        .as_deref()
        != Some(value)
    {
        storage
            .set_setting(STARTUP_SETTING_KEY, value)
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn apply_with_registration(
    storage: &Storage,
    registration: &impl StartupRegistration,
    is_development: bool,
    enabled: bool,
    command: &str,
) -> Result<(), String> {
    if is_development {
        return Err(DEVELOPMENT_STARTUP_ERROR.into());
    }
    registration.write_command(enabled.then_some(command))?;
    save_enabled(storage, enabled)
}

fn reconcile_with_registration(
    storage: &Storage,
    registration: &impl StartupRegistration,
    is_development: bool,
    command: &str,
) -> Result<(), String> {
    if is_development {
        return Ok(());
    }

    let registered_command = registration.read_command()?;
    if let Some(registered) = registered_command.as_deref() {
        if !registered.eq_ignore_ascii_case(command) {
            registration.write_command(Some(command))?;
        }
    }
    // An absent Run entry means startup was disabled, even if the database is
    // stale. Never recreate it merely because a saved preference is still true.
    // Updating only our Run value also leaves Windows StartupApproved untouched.
    save_enabled(storage, registered_command.is_some())
}

#[cfg(windows)]
fn current_startup_command() -> Result<String, String> {
    let executable =
        std::env::current_exe().map_err(|error| format!("无法获取当前程序路径：{error}"))?;
    let path = executable.to_str().ok_or("程序路径包含无效字符")?;
    Ok(format!("\"{path}\""))
}

pub fn reconcile_startup_registration(storage: &Storage) -> Result<(), String> {
    #[cfg(windows)]
    {
        // Packaged debug builds embed their frontend and are valid standalone
        // apps. Check Tauri's actual mode, not debug_assertions or a folder name.
        if tauri::is_dev() {
            return Ok(());
        }
        reconcile_with_registration(
            storage,
            &registry::STARTUP_ENTRY,
            false,
            &current_startup_command()?,
        )
    }
    #[cfg(not(windows))]
    {
        let _ = storage;
        Ok(())
    }
}

pub fn is_startup_enabled() -> Result<bool, String> {
    #[cfg(windows)]
    {
        Ok(registry::STARTUP_ENTRY.read_command()?.is_some())
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}

pub fn apply_startup_enabled(
    app: &AppHandle,
    storage: &Storage,
    enabled: bool,
) -> Result<(), String> {
    let _ = app;
    #[cfg(windows)]
    {
        apply_with_registration(
            storage,
            &registry::STARTUP_ENTRY,
            tauri::is_dev(),
            enabled,
            &current_startup_command()?,
        )
    }
    #[cfg(not(windows))]
    {
        let _ = (storage, enabled);
        Err("当前平台暂不支持开机自启动设置".into())
    }
}
