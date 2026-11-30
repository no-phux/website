/** The fabric's wires, packets, hosts, session views and inspectors. */
import type { Html } from "@effect/ui/html";
import { Mount } from "@effect/ui";
import type { FabricHost, FabricSession } from "../../../../components/prototype/vgpu/fabric";
import type { FabricLayout } from "../../../../components/prototype/vgpu/fabric-layout";
import { snapshotFrame, workloadFrame } from "../../../../components/prototype/vgpu/terminal-frames";
import { isBrowserConcept } from "../../../../components/prototype/vgpu/transport";
import { GhosttySurface, surfaceProps } from "../../../vgpu/ghostty-surface.ts";
import { DragView, ReadSessionDetail, SleepWires } from "./engines.ts";
import { box, type Edge } from "./geometry.ts";
import { LegacySuperDemoMessage, realSessions, shown, type Model, type Msg } from "./model.ts";

type H = Html.H<Msg>;

/** The fabric's wires, packets, hosts, session views and inspectors, laid out in `layout`. */
export function Fabric(h: H, model: Model, layout: FabricLayout, controls: boolean, env: { readonly visible: boolean }) {
  const { activeSessions: visibleSessions, activeHosts } = shown(model, controls);
  const activeSessionIds = new Set(visibleSessions.map((s) => s.id));
  const activeHostIds = new Set(activeHosts.map((host) => host.id));
  const sessions = model.sessions.painted as FabricSession[];
  const hosts = model.hosts.painted as FabricHost[];
  const pending = model.busy;
  const hidden = new Set(model.hidden);
  const placed = sessions.flatMap((session) => { const place = layout.sessions.get(session.id); return place ? [{ session, place }] : []; });
  const edges: Edge[] = [
    ...hosts.map((host) => ({ id: `host-${host.id}`, route: layout.routes.get(`host-${host.id}`), session: sessions.find((s) => s.hostId === host.id), leaving: !activeHostIds.has(host.id), collapsed: host.id === "studio" && !model.attached })),
    ...placed.map(({ session }) => ({ id: session.id, route: layout.routes.get(session.id), session, leaving: !activeSessionIds.has(session.id), collapsed: hidden.has(session.id) })),
  ].flatMap(({ route, ...edge }) => (route ? [{ ...edge, path: route.path, start: route.start, end: route.end }] : []));
  const snapBox = model.snapTarget ? layout.sessions.get(model.snapTarget) : undefined;
  const inspect = realSessions(model.fabric).find((s) => s.id === model.selected);
  const inspectHost = model.fabric.hosts.find((host) => host.id === model.selectedHost);
  const inspectLines = inspect ? ((model.detail?.id === inspect.id ? model.detail.recentlines : inspect.recentlines) ?? []).slice(-8) : [];
  const members = (session: FabricSession) => [...layout.members.values()].find((ids) => ids.includes(session.id)) ?? [];
  return [
    h.svg
      .class("fabric-wires")
      .attrs({ viewBox: `0 0 ${layout.width} ${layout.height}`, preserveAspectRatio: "none", "aria-hidden": "true" })
      .onMount(SleepWires({ visible: env.visible }))
      .children(edges.map((edge) => Wire(h, edge))),
    h.div.class("fabric-packets").children(edges.map((edge, index) => Packet(h, edge, index))),
    snapBox && h.div.class("fabric-snap-target").attr("aria-hidden", "true").style(box(snapBox)),
    ...hosts.filter((host) => layout.hosts.has(host.id)).map((host) => {
      const place = layout.hosts.get(host.id)!;
      const active = host.status === "active";
      return h.div
        .key(`host-${host.id}`)
        .class("fabric-host", !activeHostIds.has(host.id) ? "host-leaving" : host.status !== "active" ? "host-offline" : undefined)
        .attr("data-host-id", host.id)
        .style(box(place))
        .children(
          h.i.class("host-core"),
          h.button.class("host-identity").attr("aria-label", `Inspect ${host.name}`).on("click", LegacySuperDemoMessage.ClickedInspectHost({ id: host.id })).children(
            host.name,
            h.small.children(`${host.status === "unknown" ? "UNREACHABLE" : host.status === "stopped" ? "STOPPED" : isBrowserConcept ? "LOGICAL GROUP" : "LOCAL HOST"} ${host.pid ? `· ${host.pid}` : ""}`),
          ),
          h.button
            .attrs({ title: isBrowserConcept ? "Add a browser workload to this group" : "Activate a session on this host", "aria-label": `${isBrowserConcept ? "Add workload on" : "Add session on"} ${host.name}` })
            .disabled(pending || !active)
            .on("click", LegacySuperDemoMessage.ClickedAddSession({ hostId: host.id, parentSessionId: null }))
            .children("＋"),
          h.button
            .attrs({ title: isBrowserConcept ? "Create a logical group from here" : "Activate another host from here", "aria-label": `${isBrowserConcept ? "Branch group from" : "Branch host from"} ${host.name}` })
            .disabled(pending || !active)
            .on("click", LegacySuperDemoMessage.ClickedAddHost({ hostId: host.id }))
            .children("↗"),
        );
    }),
    ...placed.map(({ session, place }) => {
      const isHidden = hidden.has(session.id);
      const slots = members(session).flatMap((id) => { const rect = layout.sessions.get(id); return rect ? [{ id, ...rect }] : []; });
      return h.div
        .key(`session-${session.id}`)
        .class("fabric-node", session.connected && "node-connected", session.paused && "node-paused", isHidden && "node-collapsed", !activeSessionIds.has(session.id) && "node-leaving")
        .attrs({ "data-session-id": session.id, "data-host-id": session.hostId, "data-native-pid": session.pid === undefined ? undefined : String(session.pid) })
        .style({ ...box(place), "--node-delay": ".45s" })
        .children(
          ...(isHidden
            ? [h.button.class("node-restore").attr("aria-label", `Reopen ${session.name}`).on("click", LegacySuperDemoMessage.ClickedRestoreView({ id: session.id })).children("◈")]
            : [
                h.div.class("node-heading").children(
                  h.button
                    .class("node-drag")
                    .attrs({ title: "Drag to a slot · ↑ ↓ to reorder", "aria-label": `Arrange ${session.name}` })
                    .on("keydown", ({ key }) => (key === "ArrowUp" || key === "ArrowDown" ? LegacySuperDemoMessage.PressedReorderKey({ id: session.id, key }) : undefined), { preventDefault: true })
                    .onMount(
                      DragView({ id: session.id, epoch: model.epoch, slots }).pipe(
                        Mount.map((event) =>
                          "started" in event ? LegacySuperDemoMessage.StartedDrag({ id: event.started })
                          : "finished" in event ? LegacySuperDemoMessage.FinishedDrag({ id: event.finished, target: event.target, cancelled: event.cancelled })
                          : LegacySuperDemoMessage.MovedDrag({ target: event.target })),
                      ),
                    )
                    .children("⠿"),
                  h.button.class("node-name").attr("title", isBrowserConcept ? "Inspect browser worker task" : "Inspect live process").on("click", LegacySuperDemoMessage.ClickedInspectSession({ id: session.id })).children(
                    h.i.class(session.connected ? "status-dot" : "status-dot offline"),
                    session.name,
                  ),
                  h.button.class("node-close hover-control").attr("aria-label", `Close view of ${session.name}`).on("click", LegacySuperDemoMessage.ClickedHideView({ id: session.id })).children("×"),
                ),
                h.button
                  .class("node-live-output")
                  .attr("aria-label", `Inspect ${session.name} ${isBrowserConcept ? "browser workload" : "native process"}`)
                  .on("click", LegacySuperDemoMessage.ClickedInspectSession({ id: session.id }))
                  .children(GhosttySurface(h, { key: `node-${session.id}`, props: surfaceProps({ vt: workloadFrame(session), label: `${session.name} live terminal output`, fontSize: 9, active: activeSessionIds.has(session.id), visible: env.visible }) })),
                h.div.class("node-foot").children(
                  h.span.children(isBrowserConcept ? `WORKER · ${session.workerId || session.id}` : `PID ${session.pid}`, h.b.children(session.ticks.toLocaleString())),
                  h.div.children(
                    h.button.attrs({ title: session.paused ? "Resume" : "Pause", "aria-label": `${session.paused ? "Resume" : "Pause"} ${session.name}` }).disabled(pending)
                      .on("click", LegacySuperDemoMessage.ClickedSessionCommand({ sessionId: session.id, action: session.paused ? "resume" : "pause" })).children(session.paused ? "▷" : "Ⅱ"),
                    h.button.attrs({ title: "Send pulse", "aria-label": `Pulse ${session.name}` }).disabled(pending)
                      .on("click", LegacySuperDemoMessage.ClickedSessionCommand({ sessionId: session.id, action: "pulse" })).children("↗"),
                    h.button.attrs({ title: isBrowserConcept ? "Branch another browser workload" : "Branch another real session", "aria-label": `Branch from ${session.name}` }).disabled(pending)
                      .on("click", LegacySuperDemoMessage.ClickedAddSession({ hostId: session.hostId, parentSessionId: session.id })).children("＋"),
                  ),
                ),
              ]),
        );
    }),
    inspect &&
      h.div
        .key(`inspect-${inspect.id}`)
        .class("fabric-inspector")
        .attrs({ role: "dialog", "aria-label": `${isBrowserConcept ? "Browser worker task" : "Live process"} ${inspect.name}` })
        .onMount(ReadSessionDetail({ sessionId: inspect.id, visible: env.visible }).pipe(Mount.map((session) => LegacySuperDemoMessage.ReadSessionDetail({ session }))))
        .children(
          h.header.children(
            h.span.children(h.i.class(inspect.connected ? "status-dot" : "status-dot offline"), inspect.name),
            h.button.attr("aria-label", "Close process inspector").on("click", LegacySuperDemoMessage.ClickedCloseInspector()).children("×"),
          ),
          h.div.class("inspector-identity").children(
            h.span.children(isBrowserConcept ? `WORKER · ${inspect.workerId || inspect.id}` : `PID ${inspect.pid}`),
            h.span.children(!inspect.connected ? "OFFLINE" : inspect.paused ? "PAUSED" : "RUNNING"),
            h.span.children(`${inspect.ticks.toLocaleString()} ticks`),
          ),
          GhosttySurface(h, { key: "inspector", props: surfaceProps({ className: "inspector-terminal", vt: inspectLines.length ? snapshotFrame(inspectLines) : workloadFrame(inspect), label: `${inspect.name} terminal snapshot`, fontSize: 11, visible: env.visible }) }),
          h.footer.children(
            h.button.disabled(pending).on("click", LegacySuperDemoMessage.ClickedSessionCommand({ sessionId: inspect.id, action: "pulse" })).children("Send pulse ↗"),
            h.button.disabled(pending).on("click", LegacySuperDemoMessage.ClickedSessionCommand({ sessionId: inspect.id, action: inspect.paused ? "resume" : "pause" })).children(inspect.paused ? "Resume" : "Pause"),
            h.button.class("stop-process").disabled(pending).on("click", LegacySuperDemoMessage.ClickedStopSession({ sessionId: inspect.id })).children(isBrowserConcept ? "Stop workload" : "Stop session"),
          ),
        ),
    inspectHost &&
      h.div
        .key(`inspect-host-${inspectHost.id}`)
        .class("fabric-inspector")
        .attrs({ role: "dialog", "aria-label": `${isBrowserConcept ? "Group" : "Host"} ${inspectHost.name}` })
        .children(
          h.header.children(
            h.span.children(h.i.class("host-core"), inspectHost.name),
            h.button.attr("aria-label", "Close host inspector").on("click", LegacySuperDemoMessage.ClickedCloseHostInspector()).children("×"),
          ),
          h.div.class("inspector-identity").children(
            h.span.children(isBrowserConcept ? "BROWSER GROUP" : `PID ${inspectHost.pid}`),
            h.span.children(isBrowserConcept ? "LOGICAL GROUP" : "LOCAL HOST"),
            h.span.children(`${visibleSessions.filter((s) => s.hostId === inspectHost.id).length} ${isBrowserConcept ? "workloads" : "sessions"}`),
          ),
          h.footer.children(
            h.button.disabled(pending).on("click", LegacySuperDemoMessage.ClickedAddSession({ hostId: inspectHost.id, parentSessionId: null })).children(isBrowserConcept ? "＋ Workload" : "＋ Session"),
            h.button.disabled(pending).on("click", LegacySuperDemoMessage.ClickedAddHost({ hostId: inspectHost.id })).children(isBrowserConcept ? "＋ Group" : "＋ Host"),
            inspectHost.id !== "studio" &&
              h.button.class("stop-process").disabled(pending).on("click", LegacySuperDemoMessage.ClickedStopHost({ hostId: inspectHost.id })).children(isBrowserConcept ? "Remove group & branches" : "Stop host & branches"),
          ),
        ),
  ];
}

function Wire(h: H, edge: Edge) {
  const alive = Boolean(edge.session?.connected && !edge.session.paused && !edge.leaving && !edge.collapsed);
  return h.g
    .key(edge.id)
    .class("wire-link", alive && "wire-alive", edge.leaving && "wire-leaving", edge.collapsed && "wire-detached")
    .attrs({ "data-wire-id": edge.id, "data-wire-state": edge.leaving ? "teardown" : edge.collapsed ? "detached" : alive ? "flowing" : "idle" })
    .children(
      h.path.class("fabric-wire-halo wire-growth").attrs({ d: edge.path, pathLength: "1" }),
      h.path.id(`fabric-wire-${edge.id}`).class("fabric-wire wire-growth").attrs({ d: edge.path, pathLength: "1" }),
      h.circle.class("wire-socket socket-source").attrs({ cx: String(edge.start.x), cy: String(edge.start.y), r: "3" }),
      h.circle.class("wire-socket socket-target").attrs({ cx: String(edge.end.x), cy: String(edge.end.y), r: "3" }),
      h.circle.class("wire-attach-ring").attrs({ cx: String(edge.end.x), cy: String(edge.end.y), r: "10" }),
    );
}

function Packet(h: H, edge: Edge, index: number) {
  if (!edge.session?.connected || edge.session.paused || edge.leaving || edge.collapsed) return false;
  return h.span
    .key(edge.id)
    .class("wire-packet")
    .attr("aria-hidden", "true")
    .style({ offsetPath: `path("${edge.path}")`, "--packet-delay": `${.7 + index % 4 * .18}s` })
    .children(h.i, h.b.children(edge.session.ticks.toString(2).padStart(8, "0").slice(-8)), h.em);
}

