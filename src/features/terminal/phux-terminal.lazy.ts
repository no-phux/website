/**
 * The hero's lazy door to the hosted terminal (src/features/terminal/hero-demo.ts).
 *
 * The terminal module is also a static import of other islands, so it lives
 * in a shared chunk. Importing that chunk dynamically makes the bundler build
 * a namespace object with its runtime helper, and the helper sits in another
 * shared chunk (the docs search client), which every terminal page would then
 * download. Importing this module instead gives the dynamic import a chunk of
 * its own, which needs no helper.
 */
export { PhuxTerminal } from "./phux-terminal.ts";
