/** Preset room banners. Shared by server validation and UI. */
export const BANNERS = [
  { key: "sunrise", label: "Sunrise", emoji: "🌅", from: "#f97316", to: "#ec4899" },
  { key: "ocean", label: "Ocean", emoji: "🌊", from: "#0ea5e9", to: "#6366f1" },
  { key: "forest", label: "Forest", emoji: "🌲", from: "#22c55e", to: "#0f766e" },
  { key: "galaxy", label: "Galaxy", emoji: "🪐", from: "#7c3aed", to: "#1e1b4b" },
  { key: "code", label: "Code", emoji: "💻", from: "#06b6d4", to: "#1d4ed8" },
  { key: "book", label: "Study", emoji: "📚", from: "#f59e0b", to: "#b45309" },
  { key: "game", label: "Game", emoji: "🎮", from: "#e11d48", to: "#7c3aed" },
  { key: "coffee", label: "Coffee", emoji: "☕", from: "#a16207", to: "#451a03" },
] as const;

export const BANNER_KEYS = BANNERS.map((b) => b.key) as unknown as readonly [string, ...string[]];
export const DEFAULT_BANNER = "sunrise";
export const bannerOf = (key?: string | null) => BANNERS.find((b) => b.key === key) ?? BANNERS[0];
