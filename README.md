# Easy Launcher

Easy Launcher 是一个 Windows-first 桌面启动器。按下快捷键后，可以在一个紧凑输入框里搜索应用、文件、系统命令、网页搜索、快捷短语、计算结果和 AI 文本动作。

更完整的产品说明见：[产品文档](https://younghq.github.io/easy_launcher/)。

## 截图

![主搜索界面](assets/screenshots/launcher-search.png)

![划词 AI](assets/screenshots/selection-ai.png)

![Slash Board](assets/screenshots/slash-board.png)

## 核心功能

- 双击 `Alt` 或按 `Alt+1` 呼出/隐藏主启动器。
- 搜索并启动开始菜单、桌面、常见安装目录和 PATH 中的应用。
- 集成 Everything 文件搜索，支持打开文件、打开所在目录和复制路径。
- 支持计算器、系统命令、网页搜索、自定义命令和快捷短语。
- 输入快捷入口 Alias `/` 打开 Slash Board，可聚合命令、短语、划词记录、待办、网页模板、工具和最近打开。
- 按 `Alt+3` 打开 AI 面板；启用划词后可通过 `Ctrl + 鼠标划词` 呼出划词 AI 小对话框。
- 划词动作支持翻译、总结、专业解释、润色和提取要点，也可一键记录原文或加入带提醒时间的待办。
- 输入 `/mark` 查看划词记录；输入 `/todo` 管理待办、稍后提醒、完成、修改和删除。
- AI 使用 OpenAI 兼容 Chat Completions 接口，支持流式输出和取消。
- 支持搜索源开关、快捷键设置、AI 配置、开机自启动、配置导入导出和手动检查更新。

## 系统要求

- Windows 10 或 Windows 11。
- 可选：Everything，用于更快的文件搜索。
- 可选：OpenAI 兼容 API 服务，用于 AI 翻译、总结和解释。

从源码开发或构建还需要：

- Node.js 18 或更新版本。
- Rust stable toolchain。
- Microsoft C++ Build Tools 2022，包含 MSVC 和 Windows SDK。

## 开发运行

```powershell
npm install
npm run tauri -- dev
```

只启动 Web UI：

```powershell
npm run dev
```

构建前端：

```powershell
npm run build
```

运行 Rust 测试：

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
```

构建 Windows 桌面安装包：

```powershell
npm run tauri -- build
```

如果 Rust 不在系统 `PATH` 中，可以使用 `npm run tauri -- ...`，它会通过 `scripts/tauri-with-rust-env.mjs` 读取当前 shell 或 `.env.local` 中的 `CARGO_HOME`、`RUSTUP_HOME`。

## GitHub Actions 打包

推送到 `main` 后，GitHub Actions 会自动运行 `Windows Build` workflow，在 Windows runner 上完成前端构建、Rust 测试和 Tauri 打包。构建完成后，可以在对应 workflow run 的 Artifacts 中下载 `easy-launcher-windows`，其中包含生成的 Windows 安装包。

发布版本时，推送 `v*` 标签或发布 GitHub Release 后，同一个 workflow 会尝试把生成的安装包上传到该 Release，并附带 `SHA256SUMS.txt` 供下载后核对。

## 安装包签名

当前公开 MSI/NSIS 安装包仍未签名。SignPath Foundation 路径对新项目预计不可作为当前签名方案；在接入其他可信代码签名方案前，Release 页面和 workflow artifact 中的 Windows 安装包可能显示未知发布者或 SmartScreen 安全提示。

未签名阶段会随 Release 上传 `SHA256SUMS.txt`，用于核对下载文件是否与 GitHub Actions 产物一致。后续接入签名后，Release 产物会保留签名验证说明；普通代码签名用于确认发布者身份和产物完整性，但不保证立即消除 SmartScreen 提示，信誉仍需要随下载量积累。

## 本地数据和安全

运行时数据目录：

```text
%LocalAppData%\EasyLauncher\
```

当前版本没有接入 Windows Credential Manager。AI API Key 会明文保存在本机 SQLite 数据库中：

```text
%LocalAppData%\EasyLauncher\data.db
```

配置导出默认不包含 `ai.api_key`、最近使用记录和应用索引。不要在 issue、PR、截图、日志或导出配置中公开 API Key、Authorization header、真实 token、本机数据库、敏感文件路径或用户隐私文本。

## 已知限制

- 当前只支持 Windows 10/11。
- UWP / Microsoft Store 应用扫描暂不支持。
- Everything HTTP Server 需要用户手动在 Everything 中开启。
- AI 功能需要用户自行配置可用的 OpenAI 兼容服务。
- 划词取词通过模拟 `Ctrl+C` 实现，部分应用可能禁止复制或无法读取选中文本。
- MSI/NSIS 安装包暂未签名；Windows 可能显示未知发布者、SmartScreen 或安全提示。Release 会附带 `SHA256SUMS.txt` 供核对下载文件。

## 致谢

- 感谢LINUXDO提供的帮助：[Linux.do](https://linux.do)

## 许可证

本项目使用 MIT License，见 `LICENSE`。
