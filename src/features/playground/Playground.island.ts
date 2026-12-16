/** The browser-local phux multiplexer (playground.ts): an Effect UI island with a sync store engine. */
import { defineIsland } from "../../ui/island.ts";
import { Playground } from "./playground.ts";

export default defineIsland(Playground);
