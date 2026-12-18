/** Effect UI owns the lifetime of the local PHUX session and its workers. */
import { defineIsland } from "../../ui/island.ts";
import { Playground } from "./playground.ts";

export default defineIsland(Playground);
