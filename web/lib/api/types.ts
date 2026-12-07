export type Status = "fresh" | "soon" | "spoiled";
export type Brand = "garden" | "berry" | "ocean";
export type Theme = "light" | "dark";
export type TextSize = "normal" | "large";

export interface Settings {
  brand: Brand;
  theme: Theme;
  text_size: TextSize;
  language: string;
  notifications: boolean;
  daily_reminder: boolean;
  daily_time: string;
  warn_before: boolean;
  medicine_alerts: boolean;
  warn_after_scan: boolean;
}

export interface User {
  id: number;
  name: string;
  email: string;
  plan: string;
  settings: Settings;
}

export interface Advice {
  kind: "storage" | "expiry" | "recipe" | "nutrition";
  label: string;
  title: string;
  text: string;
  href?: string;
}

export interface ScanItem {
  index: number;
  food: string | null;
  name: string;
  label: string;
  tracked: boolean;
  status: Status;
  confidence: number;
  /** x0, y0, x1, y1 as fractions of the photo */
  box: [number, number, number, number] | null;
  model_agrees: boolean | null;
  outcome: "" | "saved" | "composted";
  image: string | null;
  advice?: Advice[];
}

export interface Scan {
  id: number;
  food: string | null;
  name: string | null;
  status: Status;
  status_word?: string;
  confidence: number;
  image: string | null;
  heatmap: string | null;
  provider: string;
  outcome: string;
  created_at: string;
  items: ScanItem[];
  note: string | null;
  advice?: Advice[];
  medicine_count?: number;
  warn_after_scan?: boolean;
}

export interface FoodEvent {
  id: number;
  text: string;
  status: Status;
  date: string;
}

export interface FoodItem {
  id: number;
  food: string;
  name: string;
  quantity: number;
  status: Status;
  days_left: number;
  use_by: string;
  image: string | null;
  confidence: number;
  added_at: string;
  state: "active" | "eaten" | "thrown";
  place?: string;
  storage?: { title: string; text: string };
  history?: FoodEvent[];
}

export interface Medicine {
  id: number;
  name: string;
  dose: string;
  schedule: string;
  photo: string | null;
}

export interface InteractionResult {
  state: "interaction" | "none" | "unknown";
  food: string;
  medicine: string;
  effect?: string;
  caution?: string;
  source?: string;
}

export interface Reminder {
  id: number;
  item_id: number | null;
  kind: "soon" | "spoiled" | "info";
  text: string;
  state: string;
  created_at: string;
}

export interface Recipe {
  id: string;
  title: string;
  image: string | null;
  minutes: number;
  level: string;
  needs: string[];
  steps: string[];
  tags?: string[];
  badge?: string | null;
  you_have?: string[];
  ai?: boolean;
}

export interface NutritionFood {
  food: string;
  name: string;
  image: string;
  value: number;
  unit: string;
  level: string;
  have: boolean;
  percent: number;
}

export interface NutritionData {
  nutrient: { key: string; label: string; unit: string; why: string };
  nutrients: { key: string; label: string }[];
  foods: NutritionFood[];
  note: string;
}

export interface HomeData {
  stats: { fresh: number; soon: number; saved: number };
  eat_soon: FoodItem[];
  recent_scans: Scan[];
  medicines: number;
  alerts: number;
}

export interface ReportData {
  period: "week" | "month";
  saved: number;
  kg: number;
  bars: { label: string; saved: number; wasted: number }[];
  eaten: number;
  thrown: number;
  best_streak: number;
}

export interface Health {
  ok: boolean;
  providers: {
    active: string;
    huggingface: boolean;
    gemini: boolean;
    local_model: boolean;
    freshness_model?: boolean;
    secondary_ai?: boolean;
    paused?: string[];
  };
  google_client_id: string | null;
}
