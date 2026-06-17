import { BaseDirectory, exists, readTextFile, writeTextFile, mkdir } from '@tauri-apps/plugin-fs';

/**
 * 初始化 locale 文件到 AppData 目录
 * 用户可以编辑 AppData 中的文件来自定义翻译
 */
export async function initializeLocaleFiles() {
  const languages = ['zh-CN', 'en-US'];

  try {
    // 确保 locales 目录存在
    try {
      await mkdir('locales', { baseDir: BaseDirectory.AppData, recursive: true });
    } catch {
      // 目录可能已存在，忽略错误
    }

    for (const lang of languages) {
      const appDataPath = `locales/${lang}.json`;
      const resourcePath = `locales/${lang}.json`;

      // 检查 AppData 中是否已有文件
      const appDataExists = await exists(appDataPath, { baseDir: BaseDirectory.AppData });

      if (!appDataExists) {
        // 从 Resource 复制到 AppData
        try {
          const resourceExists = await exists(resourcePath, { baseDir: BaseDirectory.Resource });
          if (resourceExists) {
            const content = await readTextFile(resourcePath, { baseDir: BaseDirectory.Resource });
            await writeTextFile(appDataPath, content, { baseDir: BaseDirectory.AppData });
            console.log(`✓ Initialized locale file: ${lang}.json in AppData`);
          }
        } catch (error) {
          console.warn(`Could not copy ${lang}.json from Resource to AppData:`, error);
        }
      } else {
        console.log(`✓ Locale file already exists: ${lang}.json in AppData`);
      }
    }
  } catch (error) {
    console.error('Failed to initialize locale files:', error);
  }
}

/**
 * 获取 AppData locales 目录的路径（用于显示给用户）
 */
export async function getLocalesDirectory(): Promise<string> {
  try {
    const { appDataDir } = await import('@tauri-apps/api/path');
    const dataDir = await appDataDir();
    return `${dataDir}locales`;
  } catch (error) {
    console.error('Failed to get locales directory:', error);
    return '';
  }
}
