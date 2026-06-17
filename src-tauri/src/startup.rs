//! 开机自启动：通过写入 `HKCU\...\Run` 注册表项控制。集中放在这里，使
//! `lib.rs` 不必再夹带这组 Windows 注册表细节。

use crate::process::hidden_command;
use crate::storage::Storage;
use tauri::AppHandle;

const STARTUP_RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const STARTUP_VALUE_NAME: &str = "EasyLauncher";

pub fn apply_startup_enabled(
    app: &AppHandle,
    storage: &Storage,
    enabled: bool,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        let exe_path =
            std::env::current_exe().map_err(|error| format!("无法获取当前程序路径：{error}"))?;
        if enabled {
            run_startup_registry_command(&startup_registry_args(
                true,
                exe_path.to_string_lossy().as_ref(),
            ))?;
        } else {
            let _ = run_startup_registry_command(&startup_registry_args(false, ""));
        }

        storage
            .set_setting("startup.enabled", if enabled { "true" } else { "false" })
            .map_err(|error| error.to_string())?;
        let _ = app;
        Ok(())
    }

    #[cfg(not(windows))]
    {
        let _ = app;
        let _ = storage;
        let _ = enabled;
        Err("当前平台暂不支持开机自启动设置".into())
    }
}

fn startup_registry_args(enabled: bool, exe_path: &str) -> Vec<String> {
    if enabled {
        vec![
            "add".into(),
            STARTUP_RUN_KEY.into(),
            "/v".into(),
            STARTUP_VALUE_NAME.into(),
            "/t".into(),
            "REG_SZ".into(),
            "/d".into(),
            format!("\"{exe_path}\""),
            "/f".into(),
        ]
    } else {
        vec![
            "delete".into(),
            STARTUP_RUN_KEY.into(),
            "/v".into(),
            STARTUP_VALUE_NAME.into(),
            "/f".into(),
        ]
    }
}

#[cfg(windows)]
fn run_startup_registry_command(args: &[String]) -> Result<(), String> {
    let output = hidden_command("reg")
        .args(args)
        .output()
        .map_err(|error| format!("执行注册表命令失败：{error}"))?;

    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let message = if stderr.is_empty() { stdout } else { stderr };
        Err(format!("更新开机自启动失败：{message}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn startup_registry_add_args_quote_executable_path() {
        let args = startup_registry_args(true, r"C:\Program Files\Easy Launcher\easy.exe");

        assert_eq!(args[0], "add");
        assert!(args.contains(&STARTUP_RUN_KEY.to_string()));
        assert!(args.contains(&STARTUP_VALUE_NAME.to_string()));
        assert!(args.contains(&r#""C:\Program Files\Easy Launcher\easy.exe""#.to_string()));
        assert!(args.contains(&"/f".to_string()));
    }

    #[test]
    fn startup_registry_delete_args_remove_run_value() {
        let args = startup_registry_args(false, "");

        assert_eq!(args[0], "delete");
        assert!(args.contains(&STARTUP_RUN_KEY.to_string()));
        assert!(args.contains(&STARTUP_VALUE_NAME.to_string()));
        assert!(args.contains(&"/f".to_string()));
    }
}
