/** The documentation reader's chrome (docs/reader.ts): navigation, outline, theme, drawer and search. */
/// <reference types="astro/client" />
import { navigate } from "astro:transitions/client";
import { Effect, Layer, Schema } from "effect";
import { defineIsland } from "../island.ts";
import {
  ApplyReadingTheme,
  DocsReader,
  DocsReaderMessage,
  FocusSearchInput,
  OpenSearchResult,
  ReadEnvironment,
  ReadingTheme,
  SEARCH_INPUT,
  SearchDocs,
} from "./docs/reader.ts";
import { takeReaderRequest } from "./docs/reader-events.ts";
import { searchDocs } from "./docs/search.ts";

const THEME_KEY = "theme";
const SEARCH_DELAY = "100 millis";

function storedTheme(): ReadingTheme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return Schema.is(ReadingTheme)(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

const darkQuery = () => matchMedia("(prefers-color-scheme: dark)");

/** The layout's first-paint rule (src/components/docs/layout.astro), applied without a flash of transitions. */
function applyTheme(theme: ReadingTheme) {
  const root = document.documentElement;
  const dark = theme === "dark" || (theme === "system" && darkQuery().matches);
  const pause = document.createElement("style");
  pause.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.append(pause);
  root.classList.toggle("dark", dark);
  root.classList.toggle("light", !dark);
  root.style.colorScheme = dark ? "dark" : "light";
  // Commit the change before transitions return.
  void getComputedStyle(document.body).opacity;
  requestAnimationFrame(() => pause.remove());
}

// "System" follows the operating system while the page is open.
let following = false;
function followSystem() {
  if (following) return;
  following = true;
  darkQuery().addEventListener("change", () => {
    if (storedTheme() === "system") applyTheme("system");
  });
}

const isMac = () => /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

export default defineIsland(
  DocsReader,
  Layer.mergeAll(
    ReadEnvironment.toLayer(() =>
      Effect.sync(() => {
        const theme = storedTheme();
        followSystem();
        return DocsReaderMessage.CompletedReadEnvironment({ theme, mac: isMac(), request: takeReaderRequest() });
      }),
    ),
    SearchDocs.toLayer(({ query, attempt }) =>
      Effect.sleep(SEARCH_DELAY).pipe(
        Effect.andThen(Effect.tryPromise(() => searchDocs(query, attempt))),
        Effect.match({
          onSuccess: (hits) => DocsReaderMessage.CompletedSearchDocs({ query, hits }),
          onFailure: () => DocsReaderMessage.FailedSearchDocs({ query }),
        }),
      ),
    ),
    OpenSearchResult.toLayer(({ url }) => Effect.promise(() => navigate(url))),
    // After the render that removed the error and its Try again button.
    FocusSearchInput.toLayer(() =>
      Effect.sync(() => {
        requestAnimationFrame(() => document.getElementById(SEARCH_INPUT)?.focus());
      }),
    ),
    ApplyReadingTheme.toLayer(({ theme }) =>
      Effect.sync(() => {
        try {
          localStorage.setItem(THEME_KEY, theme);
        } catch {
          // Private mode: the choice lasts for this page.
        }
        applyTheme(theme);
      }),
    ),
  ),
);
