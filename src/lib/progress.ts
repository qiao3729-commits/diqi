import type { Category, Tone } from "@/data/scenarios";

export type Filter = "全部" | Category;

export type Checks = {
  clear: boolean;
  spare: boolean;
  line: boolean;
};

export type Attempt = {
  id: string;
  scenarioId: string;
  answer: string;
  revealed: boolean;
  checks: Checks | null;
  tone: Tone | null;
  at: number;
};

export type Progress = {
  attempts: Attempt[];
  days: string[];
  category: Filter;
  roundSize: 3 | 5;
};

const KEY = "diqi.progress.v1";

export const EMPTY_PROGRESS: Progress = {
  attempts: [],
  days: [],
  category: "全部",
  roundSize: 5,
};

const FILTERS: Filter[] = ["全部", "职场", "家人", "朋友", "亲密", "场面"];

function isFilter(value: unknown): value is Filter {
  return typeof value === "string" && FILTERS.includes(value as Filter);
}

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function prevDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  date.setDate(date.getDate() - 1);
  return todayKey(date);
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY_PROGRESS;
    const data = JSON.parse(raw) as Partial<Progress>;
    return {
      attempts: Array.isArray(data.attempts) ? data.attempts.slice(0, 100) : [],
      days: Array.isArray(data.days) ? data.days.filter((d) => typeof d === "string") : [],
      category: isFilter(data.category) ? data.category : "全部",
      roundSize: data.roundSize === 3 ? 3 : 5,
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function saveProgress(progress: Progress) {
  localStorage.setItem(KEY, JSON.stringify(progress));
}

export function upsertAttempt(progress: Progress, attempt: Attempt): Progress {
  const attempts = [attempt, ...progress.attempts.filter((item) => item.id !== attempt.id)].slice(0, 100);
  const today = todayKey();
  const days = progress.days.includes(today) ? progress.days : [...progress.days, today];
  return { ...progress, attempts, days };
}

export function removeAttempt(progress: Progress, id: string): Progress {
  return { ...progress, attempts: progress.attempts.filter((item) => item.id !== id) };
}

export function streakOf(days: string[], today = todayKey()) {
  const set = new Set(days);
  let cursor = today;
  if (!set.has(cursor)) {
    cursor = prevDay(today);
    if (!set.has(cursor)) return 0;
  }
  let count = 0;
  while (set.has(cursor)) {
    count += 1;
    cursor = prevDay(cursor);
  }
  return count;
}

export function formatWhen(at: number) {
  const date = new Date(at);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hh}:${mm}`;
}
