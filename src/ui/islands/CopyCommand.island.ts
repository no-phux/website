/** Fluid's InputCopy for an install command. */
import { InputCopy, createInputCopyLayer } from "../../vendor/effect-ui/fluid/input-copy.ts";
import { defineIsland } from "../island.ts";

export default defineIsland(InputCopy, createInputCopyLayer(document, navigator));
