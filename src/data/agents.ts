/**
 * The agent integrations as phux.sh presents them. Each entry says only what
 * someone saw happen on a released phux with that agent (public/product/README.md
 * tells how); its page (`href`) carries the detail. Order is the order of the
 * tabs.
 */
export interface AgentIntegration {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  /** What changes for someone who runs this agent. */
  readonly headline: string;
  readonly gains: ReadonlyArray<{ readonly title: string; readonly text: string }>;
  /** Commands to run, one per line. */
  readonly install: ReadonlyArray<string>;
  /** Said under the commands when they need a word more. */
  readonly installNote?: string;
  /** What to do next, and what phux really prints when it worked. */
  readonly check: string;
  readonly checkOutput?: string;
  readonly picture?: { readonly desktop: string; readonly phone?: string; readonly alt: string; readonly caption: string };
}

/** The capture every agent shares: one session busy, another stopped or finished. */
const picture = (id: string, name: string, web: "asking" | "done") => ({
  desktop: `/product/agents/${id}.webp`,
  alt: `The phux desktop app with two ${name} sessions. The one in api is working; the one in web ${web === "asking" ? "is marked needs you" : "has a green check: it is done"}.`,
  caption: web === "asking" ? `${name} in api is busy. In web it has stopped to ask.` : `${name} in api is busy. In web it has finished.`,
});

const WAITING = "$ phux ls\nSESSION  STATUS\nweb      needs you (1 agent waiting)\napi      1 running";

export const AGENTS: ReadonlyArray<AgentIntegration> = [
  {
    id: "claude-code",
    name: "Claude Code",
    href: "/claude-code",
    headline: "Know the moment Claude stops and asks.",
    gains: [
      { title: "See who’s waiting", text: "Every Claude shows as working, done or “needs you”, in the sidebar and in phux ls." },
      { title: "Answer from where you are", text: "Open the same session on your desktop, your phone or another machine, and pick an option." },
      { title: "Pass notes between agents", text: "Another agent can leave Claude a message. It reads it at its next step." },
      { title: "Give Claude terminals", text: "It can start your dev server in a pane of its own and read what it prints." },
    ],
    install: ["claude plugin marketplace add no-phux/phux", "claude plugin install phux@phux"],
    check: "Start two, give each some work, then look:",
    checkOutput: WAITING,
    picture: {
      desktop: "/product/agents/claude-code.webp",
      phone: "/product/agents/claude-code-phone.webp",
      alt: "The phux desktop app with two Claude Code sessions. The one in api is working; web is marked needs you. On a phone, the web session shows Claude asking whether to run git push.",
      caption: "Claude in api is busy. Claude in web wants to push a branch, and the phone has the question.",
    },
  },
  {
    id: "codex",
    name: "Codex",
    href: "/codex",
    headline: "Walk away from Codex. Come when it calls.",
    gains: [
      { title: "See who’s waiting", text: "phux reads Codex’s screen and marks it “needs you” when it asks to run something." },
      { title: "Answer from where you are", text: "Open the same session on your desktop, your phone or another machine." },
      { title: "Give Codex terminals", text: "It can start a server in a pane of its own and come back to it later." },
      { title: "Pass notes between agents", text: "Say “check your phux mail” and Codex reads what the others left." },
    ],
    install: ["codex plugin marketplace add no-phux/phux", "codex plugin add phux@phux"],
    check: "Start two, give each some work, then look:",
    checkOutput: WAITING,
    picture: picture("codex", "Codex", "asking"),
  },
  {
    id: "opencode",
    name: "OpenCode",
    href: "/opencode",
    headline: "OpenCode in company.",
    gains: [
      { title: "See who’s waiting", text: "OpenCode tells phux when it works and when it wants permission." },
      { title: "Pass notes between agents", text: "A message from another agent gets an idle OpenCode going by itself." },
      { title: "Give OpenCode terminals", text: "It can drive a debugger or a dev server while you watch." },
      { title: "Keep a shell", text: "In OpenCode Desktop, /phux opens a terminal tab you can close and pick up elsewhere." },
    ],
    install: ["opencode plugin add @phux/opencode"],
    installNote: "For OpenCode 2.2 or newer.",
    check: "Start two, give each some work, then look:",
    checkOutput: WAITING,
    picture: picture("opencode", "OpenCode", "asking"),
  },
  {
    id: "pi",
    name: "Pi",
    href: "/pi",
    headline: "Pi knows who else is working.",
    gains: [
      { title: "See who’s done", text: "Pi tells phux when it starts and when it finishes, so a glance at the sidebar is enough." },
      { title: "Work in company", text: "At each turn, Pi hears which other agents are running, and where." },
      { title: "Pass notes between agents", text: "A message from another agent gets an idle Pi going by itself." },
      { title: "Give Pi terminals", text: "It can open panes, type into them and read them." },
    ],
    install: ["pi install npm:@phux/pi"],
    check: "Start Pi in a phux session and type /phux-status. It answers with the pane it is using, if it has picked one.",
    picture: picture("pi", "Pi", "done"),
  },
  {
    id: "omp",
    name: "Oh My Pi",
    href: "/omp",
    headline: "Oh My Pi, on speaking terms with the rest.",
    gains: [
      { title: "See who’s done", text: "It tells phux when it starts and when it finishes." },
      { title: "Pass notes between agents", text: "A message from another agent gets an idle Oh My Pi going by itself." },
      { title: "Give it terminals", text: "It can open panes, type into them and read them." },
    ],
    install: ["omp plugin install @phux/omp"],
    check: "Start omp in a phux session and type /phux-status. It prints the server it is connected to.",
    picture: picture("omp", "Oh My Pi", "done"),
  },
  {
    id: "grok",
    name: "Grok",
    href: "/grok",
    headline: "Know when Grok needs a yes.",
    gains: [
      { title: "See who’s waiting", text: "When Grok asks to run a command, its session is marked “needs you”." },
      { title: "Pass notes between agents", text: "Another agent can leave Grok a message. It reads it after its next step." },
      { title: "Give Grok terminals", text: "It can open panes, type into them and read them." },
    ],
    install: ["grok plugin install 'no-phux/phux#integrations/grok' --trust"],
    check: "Start two, give each some work, then look:",
    checkOutput: WAITING,
    picture: picture("grok", "Grok", "asking"),
  },
  {
    id: "other",
    name: "Something else",
    href: "/other-agents",
    headline: "If it runs in a terminal, it runs in phux.",
    gains: [
      { title: "Keep it going", text: "Close the window or lose the connection. Your agent carries on." },
      { title: "Give it terminals", text: "phux has an MCP server built in. Add it like any other." },
      { title: "Let it say when it’s stuck", text: "It prints one line, and its session says “needs you”." },
    ],
    install: ["phux mcp"],
    installNote: "The command your agent’s MCP settings should run.",
    check: "Ask your agent: which phux panes are running right now?",
  },
];
