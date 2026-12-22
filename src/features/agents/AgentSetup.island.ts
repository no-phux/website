/** The landing's agent chooser (agent-setup.ts). */
import { createInputCopyLayer } from "../../vendor/effect-ui/fluid/input-copy.ts";
import { defineIsland } from "../../ui/island.ts";
import { AgentSetup } from "./agent-setup.ts";

export default defineIsland(AgentSetup, createInputCopyLayer(document, navigator));
