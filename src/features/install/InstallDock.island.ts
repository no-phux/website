/** The landing's install dock (install-dock.ts): CLI, Rune and Mobile tabs. */
import { Layer } from "effect";
import { createInputCopyLayer } from "../../vendor/effect-ui/fluid/input-copy.ts";
import { defineIsland } from "../../ui/island.ts";
import { InstallDock, installDockBrowserLayer } from "./install-dock.ts";

export default defineIsland(InstallDock, Layer.mergeAll(createInputCopyLayer(document, navigator), installDockBrowserLayer));
