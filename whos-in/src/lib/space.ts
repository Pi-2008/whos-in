// Shared (client + server) definitions for the miniature digital room environment.
export const SPACE_THEMES = [
  { key: "cafe", label: "Cozy café", emoji: "☕", floor: "#6b4a36", tile: "#7a5640", wall: "#3a2a22" },
  { key: "garden", label: "Garden", emoji: "🌿", floor: "#2f6b45", tile: "#3a7d51", wall: "#1d4430" },
  { key: "lounge", label: "Night lounge", emoji: "🌙", floor: "#2a2a5c", tile: "#34346e", wall: "#15153a" },
  { key: "library", label: "Library", emoji: "📚", floor: "#5b4a2e", tile: "#6a5736", wall: "#33291a" },
] as const;

// Points of interest members wander to. x/y are % of the floor.
export const SPACE_ITEMS = [
  { key: "coffee", emoji: "☕", label: "Coffee bar", x: 12, y: 30, doing: "getting coffee" },
  { key: "sofa", emoji: "🛋️", label: "Sofa", x: 50, y: 28, doing: "relaxing on the sofa" },
  { key: "plant", emoji: "🪴", label: "Plants", x: 88, y: 30, doing: "watering the plants" },
  { key: "whiteboard", emoji: "📋", label: "Whiteboard", x: 28, y: 12, doing: "brainstorming" },
  { key: "bookshelf", emoji: "📚", label: "Bookshelf", x: 72, y: 12, doing: "browsing books" },
  { key: "music", emoji: "🎵", label: "Jukebox", x: 10, y: 74, doing: "picking a song" },
  { key: "game", emoji: "🎮", label: "Game corner", x: 90, y: 74, doing: "playing a game" },
] as const;

export const THEME_KEYS = SPACE_THEMES.map((t) => t.key) as unknown as [string, ...string[]];
export const ITEM_KEYS = SPACE_ITEMS.map((i) => i.key) as unknown as [string, ...string[]];
export const DEFAULT_THEME = "cafe";
export const DEFAULT_ITEMS: string[] = ["coffee", "sofa", "plant", "whiteboard"];
