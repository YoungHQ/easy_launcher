//! 启动链路：用参数化的原生调用执行目标，避免经 `cmd /C start` 让 shell
//! 对外部来源字符串做二次解释（`%var%` 展开、`&`/`|`/`<`/`>` 等）。
//!
//! 对外提供两个入口：
//! - [`open_path_or_url`]：app / 文件 / 目录 / URL，整串作为 `lpFile` 交给系统默认动作打开。
//! - [`open_program`]：自定义命令 program 类型，先解析成「可执行路径 + 参数」，
//!   再分别作为 `lpFile` / `lpParameters` 传入，参数不被当作路径的一部分。

/// 剥离完整包裹的一对外层引号。
///
/// UI 自定义命令是自由输入框，用户常对带空格路径加引号（如
/// `"C:\Program Files\App\app.exe"`）。`ShellExecuteW` 的 `lpFile` 不需要也不接受
/// 外层引号，这里把完整包裹的成对引号归一化掉，使老的 quoted path 在新启动方式下
/// 继续可运行。仅当首尾都是引号、且中间没有其它引号时才剥离，避免误伤
/// `"a" "b"` 这类非单一包裹的写法。
pub fn strip_wrapping_quotes(value: &str) -> &str {
    let trimmed = value.trim();
    if trimmed.len() >= 2
        && trimmed.starts_with('"')
        && trimmed.ends_with('"')
        && !trimmed[1..trimmed.len() - 1].contains('"')
    {
        &trimmed[1..trimmed.len() - 1]
    } else {
        trimmed
    }
}

/// 把 program target 拆成 `(executable, arguments)`。
///
/// `ShellExecuteW` 区分 `lpFile`（可执行路径）和 `lpParameters`（参数），不能把
/// `"C:\App\app.exe" --flag` 整串当成单个 `lpFile`，因此 program 执行前必须先解析。
///
/// 规则：
/// - 外层引号包裹的路径：取到闭合引号为止作为可执行路径，引号外剩余部分作为参数。
///   正确处理「路径含空格且被引号包裹 + 后接参数」的常见写法。
/// - 无引号：在首个空白处切开，前段为可执行路径、后段为参数（无引号带空格路径
///   本身有歧义，约定按首个空白切分，与 shell 习惯一致）。
/// - 无参数时 `arguments` 为 `None`。
pub fn parse_program_target(target: &str) -> (String, Option<String>) {
    let trimmed = target.trim();

    if let Some(rest) = trimmed.strip_prefix('"') {
        return match rest.find('"') {
            Some(end) => {
                let executable = rest[..end].to_string();
                let arguments = non_empty(rest[end + 1..].trim());
                (executable, arguments)
            }
            // 缺少闭合引号：把剩余部分整体当作可执行路径。
            None => (rest.to_string(), None),
        };
    }

    match trimmed.split_once(char::is_whitespace) {
        Some((executable, arguments)) => (executable.to_string(), non_empty(arguments.trim())),
        None => (trimmed.to_string(), None),
    }
}

fn non_empty(value: &str) -> Option<String> {
    if value.is_empty() {
        None
    } else {
        Some(value.to_string())
    }
}

/// 打开 app / 文件 / 目录 / URL：整串（剥离外层引号后）作为 `lpFile` 交给系统默认动作。
pub fn open_path_or_url(target: &str) -> Result<(), String> {
    let file = strip_wrapping_quotes(target);
    launch_via_shell(file, None)
}

/// 执行 program 类型自定义命令：解析为可执行路径 + 参数后分别传入。
pub fn open_program(target: &str) -> Result<(), String> {
    let (executable, arguments) = parse_program_target(target);
    launch_via_shell(&executable, arguments.as_deref())
}

#[cfg(windows)]
fn launch_via_shell(file: &str, parameters: Option<&str>) -> Result<(), String> {
    use std::ptr;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;

    const SW_SHOWNORMAL: i32 = 1;

    let file_wide = wide_null(file);
    let params_wide = parameters.map(wide_null);
    let params_ptr = params_wide
        .as_ref()
        .map(|value| value.as_ptr())
        .unwrap_or(ptr::null());

    // SAFETY: file_wide / params_wide 都是以 NUL 结尾的 UTF-16 缓冲区，生命周期覆盖
    // 整个调用；其余指针传 null 表示默认动作（open）/默认工作目录。ShellExecuteW
    // 不获取这些缓冲区的所有权，调用返回后即可释放。
    let result = unsafe {
        ShellExecuteW(
            ptr::null_mut(),
            ptr::null(),
            file_wide.as_ptr(),
            params_ptr,
            ptr::null(),
            SW_SHOWNORMAL,
        )
    };

    if result as isize <= 32 {
        return Err(format!("启动失败，ShellExecute 返回 {result:?}"));
    }

    Ok(())
}

#[cfg(not(windows))]
fn launch_via_shell(_file: &str, _parameters: Option<&str>) -> Result<(), String> {
    Err("启动目标仅支持 Windows".into())
}

#[cfg(windows)]
fn wide_null(value: &str) -> Vec<u16> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    OsStr::new(value).encode_wide().chain(Some(0)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_program_target_plain_path() {
        assert_eq!(
            parse_program_target(r"C:\App\app.exe"),
            (r"C:\App\app.exe".to_string(), None)
        );
    }

    #[test]
    fn parse_program_target_quoted_path_without_args() {
        assert_eq!(
            parse_program_target(r#""C:\Program Files\App\app.exe""#),
            (r"C:\Program Files\App\app.exe".to_string(), None)
        );
    }

    #[test]
    fn parse_program_target_quoted_path_with_args() {
        assert_eq!(
            parse_program_target(r#""C:\Program Files\App\app.exe" --flag value"#),
            (
                r"C:\Program Files\App\app.exe".to_string(),
                Some("--flag value".to_string())
            )
        );
    }

    #[test]
    fn parse_program_target_unquoted_path_with_args() {
        assert_eq!(
            parse_program_target(r"C:\App\app.exe --flag"),
            (r"C:\App\app.exe".to_string(), Some("--flag".to_string()))
        );
    }

    #[test]
    fn parse_program_target_quoted_path_missing_closing_quote() {
        assert_eq!(
            parse_program_target(r#""C:\App\app.exe"#),
            (r"C:\App\app.exe".to_string(), None)
        );
    }

    #[test]
    fn strip_wrapping_quotes_removes_outer_pair() {
        assert_eq!(
            strip_wrapping_quotes(r#""C:\My Docs\file.txt""#),
            r"C:\My Docs\file.txt"
        );
    }

    #[test]
    fn strip_wrapping_quotes_keeps_unwrapped_value() {
        assert_eq!(strip_wrapping_quotes(r"C:\App\app.exe"), r"C:\App\app.exe");
    }

    #[test]
    fn strip_wrapping_quotes_keeps_non_single_wrap() {
        // 非单一包裹（中间含引号）不做剥离，避免破坏语义。
        assert_eq!(strip_wrapping_quotes(r#""a" "b""#), r#""a" "b""#);
    }
}
