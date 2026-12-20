export const CATEGORIES = [
  { key: "academic_workplace", label: "Academic Institutions & Workplaces", icon: "🏫" },
  { key: "projects_challenges", label: "Projects & Challenges", icon: "🚀" },
  { key: "learning_development", label: "Learning & Development", icon: "🎓" },
  { key: "social_activities", label: "Social & Activities", icon: "🎉" },
] as const;
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as unknown as readonly [string, ...string[]];
export const categoryOf = (key?: string | null) => CATEGORIES.find((c) => c.key === key);
