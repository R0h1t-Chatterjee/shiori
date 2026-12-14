export const glassPresets = {
  clear: { strength: 18, chroma: 0.08, blur: 8, bezel: 18, radius: 32 },
  smoked: { strength: 12, chroma: 0.04, blur: 16, bezel: 22, radius: 28 },
  frosted: { strength: 0, chroma: 0, blur: 24, bezel: 18, radius: 28 },
  refractive: { strength: 34, chroma: 0.16, blur: 1.5, bezel: 26, radius: 42 },
} as const;
export type GlassMaterial = keyof typeof glassPresets;
