/** The standalone hosted terminal (src/pages/embed.astro; standalone-terminal.ts). */
import { defineIsland } from "../../ui/island.ts";
import { StandaloneTerminal } from "./standalone-terminal.ts";

export default defineIsland(StandaloneTerminal);
