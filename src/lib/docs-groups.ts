/**
 * The documentation's groups, in reading order. Three of them are the main
 * path, in the sidebar on every page. The others are shelves: listed on /docs,
 * searchable, and in the sidebar only while the reader is on one of their
 * pages (src/features/docs/reader/nav.ts `readerGroups`).
 */
export const GROUPS = {
  start: "Start",
  agents: "Your agent",
  everyday: "Everyday",
  more: "Good to know",
  customize: "Make it yours",
  automate: "Scripts and automation",
  connect: "Machines and access",
  help: "Help",
  reference: "Reference",
  build: "Build on phux",
  internals: "Work on phux",
} as const;
export type Group = keyof typeof GROUPS;

/** The labels of the main path. */
export const MAIN_GROUPS: ReadonlyArray<string> = [GROUPS.start, GROUPS.agents, GROUPS.everyday];

/** The index of every page. It sits at the sidebar's foot, outside its group. */
export const ALL_DOCS = "/docs";
