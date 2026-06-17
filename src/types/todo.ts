// 待办和划词相关类型定义

export type Todo = {
  id: string;
  text: string;
  sourceApp?: string | null;
  remindAt: string;
  status: "pending" | "done";
  lastNotifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TodoReminderPayload = {
  todo: Todo;
  overdue: boolean;
};

export type SelectionMark = {
  id: string;
  text: string;
  sourceApp?: string | null;
  createdAt: string;
  lastUsedAt: string;
  useCount: number;
};

export type TodoDraft = {
  text: string;
  preset: TodoTimePreset;
  customDate: string;
  customTime: string;
  notice: string | null;
  saving: boolean;
};

export type TodoNewDraft = Pick<TodoDraft, "text" | "preset" | "customDate" | "customTime"> & {
  hasReminderTime: boolean;
};

export type TodoTimePreset = "10m" | "30m" | "1h" | "tonight" | "tomorrowMorning" | "custom";

export type SelectionTriggerMode = "ctrl_mouse";

export type SelectionCaptureResult = {
  ok: boolean;
  text: string;
  message: string;
};

export type SelectionCaptureEvent = {
  result: SelectionCaptureResult;
  x?: number | null;
  y?: number | null;
};
