import { clearCache, del, get, patch, post } from "./client";
import type {
  FoodItem,
  Health,
  HomeData,
  InteractionResult,
  Medicine,
  MedicineInfo,
  NutritionData,
  Recipe,
  Reminder,
  ReportData,
  Scan,
  Settings,
  User,
} from "./types";

export * from "./types";
export { ApiError } from "./client";

export const api = {
  health: () => get<Health>("/health"),

  auth: {
    me: () => get<{ user: User }>("/auth/me"),
    login: (email: string, password: string) => post<{ user: User }>("/auth/login", { email, password }),
    signup: (form: FormData) => post<{ user: User }>("/auth/signup", form),
    google: (credential: string) => post<{ user: User; created: boolean }>("/auth/google", { credential }),
    logout: async () => {
      clearCache();
      return post<{ ok: true }>("/auth/logout");
    },
  },

  profile: {
    update: (body: { name?: string; settings?: Partial<Settings> }) => patch<{ user: User }>("/profile", body),
  },

  home: () => get<HomeData>("/home"),

  scans: {
    create: (photo: Blob, filename = "photo.jpg") => {
      const fd = new FormData();
      fd.append("photo", photo, filename);
      return post<{ scan: Scan }>("/scans", fd);
    },
    get: (id: number | string) => get<{ scan: Scan }>(`/scans/${id}`),
    list: () => get<{ scans: Scan[] }>("/scans"),
    save: (id: number, item = 0, quantity = 1) => post<{ item: FoodItem }>(`/scans/${id}/save`, { item, quantity }),
    saveAll: (id: number) => post<{ items: FoodItem[]; count: number }>(`/scans/${id}/save`, { all: true }),
    compost: (id: number, item = 0) => post<{ ok: true; count: number }>(`/scans/${id}/compost`, { item }),
    compostAll: (id: number) => post<{ ok: true; count: number }>(`/scans/${id}/compost`, { all: true }),
  },

  foods: {
    list: (params: { status?: string; q?: string } = {}) => {
      const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
      return get<{ items: FoodItem[]; total: number }>(`/foods${qs.size ? `?${qs}` : ""}`);
    },
    get: (id: number | string) => get<{ item: FoodItem }>(`/foods/${id}`),
    add: (food: string, quantity = 1) => post<{ item: FoodItem }>("/foods", { food, quantity }),
    catalog: () => get<{ foods: { key: string; name: string; image: string }[] }>("/foods/catalog"),
    eaten: (id: number) => post<{ item: FoodItem }>(`/foods/${id}/eaten`),
    thrown: (id: number) => post<{ item: FoodItem }>(`/foods/${id}/thrown`),
  },

  medicines: {
    list: () => get<{ medicines: Medicine[]; disclaimer: string }>("/medicines"),
    add: (body: { name: string; dose?: string; schedule?: string; info?: MedicineInfo }) => post<{ medicine: Medicine }>("/medicines", body),
    analyse: (input: { photo?: Blob; name?: string }) => {
      if (input.photo) {
        const fd = new FormData();
        fd.append("photo", input.photo, "medicine.jpg");
        if (input.name) fd.append("name", input.name);
        return post<{ analysis: MedicineInfo; disclaimer: string }>("/medicines/analyse", fd);
      }
      return post<{ analysis: MedicineInfo; disclaimer: string }>("/medicines/analyse", { name: input.name ?? "" });
    },
    info: (id: number | string) => get<{ medicine: Medicine; disclaimer: string }>(`/medicines/${id}/info`),
    addPhoto: (photo: Blob, name = "") => {
      const fd = new FormData();
      fd.append("photo", photo, "medicine.jpg");
      if (name) fd.append("name", name);
      return post<{ medicine: Medicine; read_by_ai: boolean; needs_name: boolean }>("/medicines", fd);
    },
    update: (id: number, body: Partial<Pick<Medicine, "name" | "dose" | "schedule">>) =>
      patch<{ medicine: Medicine }>(`/medicines/${id}`, body),
    remove: (id: number) => del<{ ok: true }>(`/medicines/${id}`),
    suggest: (q: string) => get<{ suggestions: string[] }>(`/medicines/suggest?q=${encodeURIComponent(q)}`),
  },

  interactions: {
    check: (body: { food?: string; scan_id?: number; medicine: string }) =>
      post<{ result: InteractionResult; disclaimer: string }>("/interactions/check", body),
  },

  recipes: {
    list: (filter: string) => get<{ recipes: Recipe[] }>(`/recipes?filter=${filter}`),
    ai: () => post<{ recipes: Recipe[]; source: "gemini" | "fallback"; message?: string }>("/recipes/ai"),
  },

  nutrition: (nutrient: string) => get<NutritionData>(`/nutrition?n=${nutrient}`),

  reminders: {
    list: () => get<{ today: Reminder[]; earlier: Reminder[] }>("/reminders"),
    act: (id: number, action: "eaten" | "thrown" | "snooze" | "dismiss") =>
      post<{ reminder: Reminder }>(`/reminders/${id}/${action}`),
  },

  reports: (period: "week" | "month") => get<ReportData>(`/reports?period=${period}`),
};
