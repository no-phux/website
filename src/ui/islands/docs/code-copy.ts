/**
 * Copy controls on a documentation page's code blocks. The code is Astro's
 * static, selectable HTML; this island adds a copy button and a live status
 * beside each block once the browser is idle, and puts every block back as
 * it was when the island stops (a client-side navigation away).
 *
 * The blocks are not the island's own markup, so the work is an engine on
 * the island's marker element (src/ui/engine.ts). The clipboard write starts
 * inside the press, as WebKit requires.
 */
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { engineMount } from "../../engine.ts";
import { CHECK_SVG, COPY_SVG } from "../../docs/icons.ts";

export const DocsCodeCopyProps = Schema.Struct({
  /** The static code blocks to enhance. */
  selector: Schema.String,
});
export type DocsCodeCopyProps = typeof DocsCodeCopyProps.Type;

/** The block's language for its accessible name, when the markup carries one. */
function codeLabel(pre: HTMLPreElement): string {
  const language = pre.dataset.language ?? pre.querySelector("code")?.className.match(/language-(\S+)/)?.[1];
  return language ? `${language} code` : "Code";
}

/**
 * Only a block that scrolls sideways needs to be a tab stop (so the keyboard
 * can scroll it), and then it has a name; the rest stay out of the tab order.
 */
function syncScrollStop(pre: HTMLPreElement, scrolls = pre.scrollWidth > pre.clientWidth) {
  if (scrolls) {
    pre.tabIndex = 0;
    pre.setAttribute("aria-label", codeLabel(pre));
  } else {
    pre.tabIndex = -1;
    pre.removeAttribute("aria-label");
  }
}

function enhanceCode(pre: HTMLPreElement, resize: ResizeObserver | undefined) {
  const shell = document.createElement("div");
  shell.className = "docs-code";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "docs-code-copy";
  button.setAttribute("aria-label", "Copy code");
  button.title = "Copy code";
  button.innerHTML = COPY_SVG;
  const status = document.createElement("span");
  status.className = "docs-code-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  pre.before(shell);
  shell.append(pre, button, status);
  const originalTabIndex = pre.getAttribute("tabindex");
  const originalLabel = pre.getAttribute("aria-label");
  // The tab stop is set once every block is in place (see EnhanceCodeBlocks)
  // and again whenever the block resizes.
  resize?.observe(pre);
  let disposed = false;
  let timeout: number | undefined;

  async function copy() {
    clearTimeout(timeout);
    status.textContent = "";
    try {
      await navigator.clipboard.writeText(pre.textContent ?? "");
      if (disposed) return;
      button.innerHTML = CHECK_SVG;
      button.dataset.copied = "";
      status.textContent = "Code copied to clipboard.";
    } catch {
      if (disposed) return;
      shell.dataset.error = "";
      status.textContent = "Copy unavailable. Select the code and copy it manually.";
      pre.focus();
    }
    timeout = window.setTimeout(
      () => {
        button.innerHTML = COPY_SVG;
        delete button.dataset.copied;
        delete shell.dataset.error;
        status.textContent = "";
      },
      "error" in shell.dataset ? 6000 : 2000,
    );
  }

  button.addEventListener("click", copy);
  return () => {
    disposed = true;
    clearTimeout(timeout);
    button.removeEventListener("click", copy);
    resize?.unobserve(pre);
    if (originalTabIndex === null) pre.removeAttribute("tabindex");
    else pre.setAttribute("tabindex", originalTabIndex);
    if (originalLabel === null) pre.removeAttribute("aria-label");
    else pre.setAttribute("aria-label", originalLabel);
    shell.replaceWith(pre);
  };
}

/** Adds copy controls to every block the selector names; release removes them. */
export const EnhanceCodeBlocks = engineMount(
  "EnhanceCodeBlocks",
  { args: { selector: Schema.String } },
  {
    acquire: (_marker: HTMLElement, { selector }) => {
      const resize =
        typeof ResizeObserver === "undefined"
          ? undefined
          : new ResizeObserver((entries) => entries.forEach((entry) => syncScrollStop(entry.target as HTMLPreElement)));
      const pres = Array.from(document.querySelectorAll<HTMLPreElement>(selector));
      const cleanups = pres.map((pre) => enhanceCode(pre, resize));
      // Measure every block, then write: one layout for the page. Measuring
      // between each block's DOM writes forced a layout per block, 15 seconds
      // of main thread on the longest reference.
      const scrolls = pres.map((pre) => pre.scrollWidth > pre.clientWidth);
      pres.forEach((pre, index) => syncScrollStop(pre, scrolls[index]));
      return { cleanups, resize };
    },
    release: ({ cleanups, resize }) => {
      cleanups.forEach((cleanup) => cleanup());
      resize?.disconnect();
    },
  },
);

export const DocsCodeCopy = Html.component({
  name: "DocsCodeCopy",
  props: DocsCodeCopyProps,
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => h.span.attr("hidden", "").attr("data-docs-code-copy", "").onMount(EnhanceCodeBlocks({ selector: h.props.selector })),
});
