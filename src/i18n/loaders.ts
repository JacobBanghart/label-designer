/** One lazily loaded chunk per translation catalog (see index.ts). */
export const loaders = import.meta.glob<Record<string, string>>("./locales/*.json", {
  import: "default",
});
