//! Native registry access avoids spawning reg.exe and decoding localized output.

use super::StartupRegistration;
use std::ptr::null_mut;
use windows_sys::Win32::Foundation::{
    ERROR_FILE_NOT_FOUND, ERROR_MORE_DATA, ERROR_PATH_NOT_FOUND, ERROR_SUCCESS,
};
use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegCreateKeyW, RegDeleteKeyValueW, RegGetValueW, RegSetValueExW,
    HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_SZ,
};

pub(super) const STARTUP_ENTRY: RegistryEntry<'static> = RegistryEntry {
    subkey: r"Software\Microsoft\Windows\CurrentVersion\Run",
    value_name: "EasyLauncher",
};

pub(super) struct RegistryEntry<'a> {
    pub(super) subkey: &'a str,
    pub(super) value_name: &'a str,
}

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(Some(0)).collect()
}

fn registry_error(action: &str, code: u32) -> String {
    format!(
        "{action}开机自启动失败：{}",
        std::io::Error::from_raw_os_error(code as i32)
    )
}

impl StartupRegistration for RegistryEntry<'_> {
    fn read_command(&self) -> Result<Option<String>, String> {
        let subkey = wide(self.subkey);
        let name = wide(self.value_name);
        // Retry if another process grows the value between the size and data
        // reads. An unavailable or malformed value is an error, not 'disabled'.
        for _ in 0..3 {
            let mut bytes = 0;
            let status = unsafe {
                RegGetValueW(
                    HKEY_CURRENT_USER,
                    subkey.as_ptr(),
                    name.as_ptr(),
                    RRF_RT_REG_SZ,
                    null_mut(),
                    null_mut(),
                    &mut bytes,
                )
            };
            match status {
                ERROR_FILE_NOT_FOUND | ERROR_PATH_NOT_FOUND => return Ok(None),
                ERROR_SUCCESS => {}
                code => return Err(registry_error("读取", code)),
            }
            let mut data = vec![0u16; bytes as usize / 2 + 1];
            bytes = (data.len() * 2) as u32;
            let status = unsafe {
                RegGetValueW(
                    HKEY_CURRENT_USER,
                    subkey.as_ptr(),
                    name.as_ptr(),
                    RRF_RT_REG_SZ,
                    null_mut(),
                    data.as_mut_ptr().cast(),
                    &mut bytes,
                )
            };
            match status {
                ERROR_FILE_NOT_FOUND | ERROR_PATH_NOT_FOUND => return Ok(None),
                ERROR_MORE_DATA => continue,
                ERROR_SUCCESS => {}
                code => return Err(registry_error("读取", code)),
            }
            if bytes % 2 != 0 {
                return Err("开机自启动注册项格式无效".into());
            }
            data.truncate(bytes as usize / 2);
            while data.last() == Some(&0) {
                data.pop();
            }
            return String::from_utf16(&data)
                .map(Some)
                .map_err(|_| "开机自启动注册项包含无效字符".into());
        }
        Err("开机自启动注册项正在变化，请重试".into())
    }

    fn write_command(&self, command: Option<&str>) -> Result<(), String> {
        let subkey = wide(self.subkey);
        let name = wide(self.value_name);
        let status = if let Some(command) = command {
            let data = wide(command);
            let mut key = null_mut();
            let status = unsafe { RegCreateKeyW(HKEY_CURRENT_USER, subkey.as_ptr(), &mut key) };
            if status != ERROR_SUCCESS {
                return Err(registry_error("更新", status));
            }
            let status = unsafe {
                RegSetValueExW(
                    key,
                    name.as_ptr(),
                    0,
                    REG_SZ,
                    data.as_ptr().cast(),
                    (data.len() * 2) as u32,
                )
            };
            unsafe { RegCloseKey(key) };
            status
        } else {
            unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, subkey.as_ptr(), name.as_ptr()) }
        };
        match status {
            ERROR_SUCCESS => Ok(()),
            ERROR_FILE_NOT_FOUND | ERROR_PATH_NOT_FOUND if command.is_none() => Ok(()),
            code => Err(registry_error("更新", code)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};
    use windows_sys::Win32::System::Registry::RegDeleteTreeW;

    #[test]
    fn native_registry_round_trips_unicode_and_deletes_only_our_value() {
        struct TestKey(String);
        impl Drop for TestKey {
            fn drop(&mut self) {
                unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, wide(&self.0).as_ptr()) };
            }
        }
        let key = TestKey(format!(
            "Software\\EasyLauncherStartupTest-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos(),
        ));
        let entry = RegistryEntry {
            subkey: &key.0,
            value_name: "EasyLauncher",
        };
        let other = RegistryEntry {
            subkey: &key.0,
            value_name: "OtherApp",
        };
        let command = r#""E:\中文 & Tools\Easy Launcher\easy-launcher.exe""#;
        assert_eq!(entry.read_command().unwrap(), None);
        entry.write_command(Some(command)).unwrap();
        other.write_command(Some("keep")).unwrap();
        assert_eq!(entry.read_command().unwrap().as_deref(), Some(command));
        entry.write_command(None).unwrap();
        entry.write_command(None).unwrap();
        assert_eq!(entry.read_command().unwrap(), None);
        assert_eq!(other.read_command().unwrap().as_deref(), Some("keep"));
    }
}
