import React from "react";
import type {
  ConflictSource,
  ConflictBadgeItem
} from "../../types/common";
import type { PasswordOptions } from "../../types/settings";
import { ToggleButton } from "../common/ToggleButton";
import { NumericStepper } from "../common/NumericStepper";

type ConflictBadgeProps = {
  items: ConflictBadgeItem[];
};

type ToolsSectionProps = {
  // Components from App.tsx
  ConflictBadge: React.ComponentType<ConflictBadgeProps>;

  // Password options
  passwordOptions: PasswordOptions;
  savedPasswordOptions: PasswordOptions;
  setPasswordOptions: React.Dispatch<React.SetStateAction<PasswordOptions>>;
  passwordLengthDraftChanged: boolean;
  passwordLengthDraftStatus: string | null;
  updatePasswordOptions: (options: PasswordOptions) => void;
  updatePasswordCharset: (key: keyof Omit<PasswordOptions, "length">, enabled: boolean) => void;
  setActionMessage: (message: string) => void;
};

export function ToolsSection({
  ConflictBadge,
  passwordOptions,
  savedPasswordOptions,
  setPasswordOptions,
  passwordLengthDraftChanged,
  passwordLengthDraftStatus,
  updatePasswordOptions,
  updatePasswordCharset,
  setActionMessage,
}: ToolsSectionProps) {
  return (
    <>
      <div className="settingsHeader">
        <strong>工具设置</strong>
        <small>输入 enc、dec、pwd 或 time 进入单个工具</small>
      </div>
      <div className="configGuide">
        <span>
          <strong>转换</strong>
          <code>enc 内容</code> 返回编码和摘要；<code>dec 内容</code> 返回解码、HTML
          实体和 URL 参数 JSON 解析。
        </span>
        <span>
          <strong>其他</strong>
          <code>pwd</code> 按下方默认策略生成密码；<code>time 1717555200</code>{" "}
          自动识别时间戳或日期时间。
        </span>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>随机密码默认值</strong>
          <small>可在搜索框输入 pwd 20 临时覆盖长度</small>
        </div>
        <div className="settingRow shortcutRow">
          <span className="settingLabel">长度</span>
          <NumericStepper
            focusId="passwordLength"
            label="随机密码默认长度"
            value={passwordOptions.length}
            min={4}
            max={128}
            step={1}
            bigStep={8}
            presets={[
              { label: "12", value: 12 },
              { label: "16", value: 16 },
              { label: "20", value: 20 },
              { label: "32", value: 32 },
            ]}
            onChange={(length) =>
              setPasswordOptions((current) => ({
                ...current,
                length,
              }))
            }
            onCancel={() => {
              setPasswordOptions((current) => ({
                ...current,
                length: savedPasswordOptions.length,
              }));
              setActionMessage("已放弃随机密码长度修改");
            }}
          />
          <button
            type="button"
            disabled={!passwordLengthDraftChanged}
            onClick={() =>
              updatePasswordOptions({
                ...savedPasswordOptions,
                length: passwordOptions.length,
              })
            }
          >
            应用
          </button>
        </div>
        {passwordLengthDraftStatus ? (
          <small className="settingsHint draftStatus dirty">
            {passwordLengthDraftStatus}
          </small>
        ) : null}
        <div className="sourceToggles" aria-label="随机密码字符集">
          <ToggleButton
            active={savedPasswordOptions.uppercase}
            label="大写 U"
            onClick={() =>
              updatePasswordCharset("uppercase", !savedPasswordOptions.uppercase)
            }
          />
          <ToggleButton
            active={savedPasswordOptions.lowercase}
            label="小写 W"
            onClick={() =>
              updatePasswordCharset("lowercase", !savedPasswordOptions.lowercase)
            }
          />
          <ToggleButton
            active={savedPasswordOptions.digits}
            label="数字 D"
            onClick={() =>
              updatePasswordCharset("digits", !savedPasswordOptions.digits)
            }
          />
          <ToggleButton
            active={savedPasswordOptions.hyphen}
            label="减号 -"
            onClick={() =>
              updatePasswordCharset("hyphen", !savedPasswordOptions.hyphen)
            }
          />
          <ToggleButton
            active={savedPasswordOptions.underscore}
            label="下划线 W"
            onClick={() =>
              updatePasswordCharset("underscore", !savedPasswordOptions.underscore)
            }
          />
          <ToggleButton
            active={savedPasswordOptions.special}
            label="特殊 E"
            onClick={() =>
              updatePasswordCharset("special", !savedPasswordOptions.special)
            }
          />
          <ToggleButton
            active={savedPasswordOptions.brackets}
            label="括号 B"
            onClick={() =>
              updatePasswordCharset("brackets", !savedPasswordOptions.brackets)
            }
          />
        </div>
        <small className="settingsHint">
          后端会把长度限制在 4-128；如果关闭全部字符集，会自动恢复大写、小写和数字。
        </small>
      </div>
    </>
  );
}
