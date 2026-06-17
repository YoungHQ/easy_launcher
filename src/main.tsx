import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initializeI18n } from "./i18n/index";
import "./styles.css";

// 异步初始化 i18n，然后渲染应用
initializeI18n().then(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}).catch((error: unknown) => {
  console.error("Failed to initialize i18n:", error);
  // 即使 i18n 初始化失败，也渲染应用（使用旧的翻译机制）
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
