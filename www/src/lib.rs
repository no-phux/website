//! The phux live stage, drawn by Rune: a phux window whose panes sit in the real phux layout
//! tree (`phux-client-core`). It opens on one terminal and is composed from there: a second
//! arrives, then the dock asks for an agent, a web page and a live chart, each a different kind
//! of pane on the same canvas. Detach and the window goes while the work keeps running.

use std::collections::BTreeMap;
use std::time::Duration;

use phux_client_core::layout::{LayoutNode, LayoutState, Rect, SplitDir, kill_pane, set_ratio_at, split_at};
use phux_client_core::multi_pane::{compute_layout_in, split_content_span_at};
use phux_protocol::ResourceId;
use rune::{AppSpec, Cx, Drag, El, LoopSpec, Phase, Spring, Transition, Tx, col, el, row, text};

mod kind;
mod panes;
mod script;
mod tokens;

use kind::Kind;
use panes::{agent, chart, page, terminal};
use script::{Program, tone};
use tokens::*;

/// Points per layout cell: the tree lays out in terminal cells, and its one-cell dividers
/// become the gap between panes.
const CELL: f32 = 6.0;
const MAX_PANES: usize = 6;
const LAYOUT: Spring = Spring::new(0.38, 0.16);
const QUICK: Spring = Spring::new(0.22, 0.0);

/// Seconds the stage shows its first terminal alone before the second arrives.
const INTRO: f64 = 1.8;
/// Seconds of output the live chart draws, one bar each.
const BARS: usize = 28;

struct Pane {
    kind: Kind,
    /// When it started, on the stage clock.
    born: f64,
}

pub struct State {
    tree: LayoutNode,
    panes: BTreeMap<u32, Pane>,
    next: u32,
    focus: u32,
    /// Seconds since the stage started.
    now: f64,
    /// When the window was detached, if it is.
    detached: Option<f64>,
    /// Lines the session produced during the last detach.
    missed: Option<usize>,
    /// The divider being dragged: its index and where it was, in cells, at the press.
    drag: Option<(usize, f32)>,
    /// Whether the stage is still to bring in the second terminal on its own.
    intro: bool,
}

impl State {
    fn new() -> State {
        let mut s = State {
            tree: LayoutNode::Leaf(ResourceId::local(1)),
            panes: BTreeMap::new(),
            next: 2,
            focus: 1,
            now: 0.0,
            detached: None,
            missed: None,
            drag: None,
            intro: true,
        };
        s.panes.insert(1, Pane { kind: Kind::Term(Program::Shell), born: -3.0 });
        s
    }

    /// Advance the clock; the second terminal arrives by itself unless the visitor got there first.
    fn step(&mut self, t: f64) -> bool {
        self.now = t;
        if !self.intro || t < INTRO {
            return false;
        }
        self.intro = false;
        if self.panes.len() == 1 {
            self.place(1, false, Kind::Term(Program::Tests), t);
        }
        true
    }

    fn has(&self, kind: Kind) -> bool {
        self.panes.values().any(|p| p.kind == kind)
    }

    /// The kind of pane the dock asks for next: the first the canvas has none of.
    fn suggest(&self) -> Option<Kind> {
        if self.intro || self.panes.len() >= MAX_PANES {
            return None;
        }
        Kind::BEYOND_TERMINALS.into_iter().find(|k| !self.has(*k))
    }

    fn nudge(&self) -> &'static str {
        if self.detached.is_some() {
            return "The window is closed. The work is not.";
        }
        if self.intro {
            return "A phux window starts as one terminal.";
        }
        match self.suggest() {
            Some(Kind::Agent) => "Two terminals, one canvas. Now put an agent beside them.",
            Some(Kind::Page) => "Agents are panes too. Add a web page next.",
            Some(Kind::Chart) => "One more: a live chart of all this output, drawn by Rune.",
            _ if self.panes.len() >= MAX_PANES => "The canvas is full. Close a pane to add another.",
            _ => "That is a canvas. Drag a divider, then close the window.",
        }
    }

    /// Add a pane of `kind` where the canvas has the most room, the way it would best fit.
    fn add(&mut self, kind: Kind, bounds: Rect) {
        if self.detached.is_some() {
            return;
        }
        let state = LayoutState { tree: Some(self.tree.clone()), focus: None };
        let layout = compute_layout_in(&state, bounds, (bounds.w, bounds.h));
        let roomiest = self.tree.leaves().into_iter()
            .filter_map(|leaf| Some((leaf.local_id()?, *layout.rects.get(&leaf)?)))
            .max_by_key(|(_, r)| u32::from(r.w) * u32::from(r.h));
        let Some((target, r)) = roomiest else { return };
        let kind = match kind {
            Kind::Term(_) => Kind::Term(Program::nth(self.next as usize)),
            other => other,
        };
        let now = self.now;
        self.place(target, f32::from(r.w) < f32::from(r.h) * 1.5, kind, now);
    }

    fn split(&mut self, target: u32, stacked: bool, born: f64) {
        self.place(target, stacked, Kind::Term(Program::nth(self.next as usize)), born);
    }

    fn place(&mut self, target: u32, stacked: bool, kind: Kind, born: f64) {
        self.intro = false;
        if self.panes.len() >= MAX_PANES {
            return;
        }
        let id = self.next;
        let dir = if stacked { SplitDir::Vertical } else { SplitDir::Horizontal };
        let Ok(tree) = split_at(&self.tree, &ResourceId::local(target), &ResourceId::local(id), dir, 0.5) else { return };
        self.tree = tree;
        self.panes.insert(id, Pane { kind, born });
        self.next += 1;
        self.focus = id;
    }

    fn close(&mut self, target: u32) {
        let Ok(Some(tree)) = kill_pane(&self.tree, &ResourceId::local(target)) else { return };
        self.tree = tree;
        self.panes.remove(&target);
        if self.focus == target {
            self.focus = self.panes.keys().next().copied().unwrap_or(1);
        }
    }

    /// Lines every terminal has printed by `t`.
    fn lines_at(&self, t: f64) -> usize {
        self.panes.values().map(|p| p.kind.produced(t - p.born)).sum()
    }

    fn lines(&self) -> usize {
        self.lines_at(self.now)
    }

    fn toggle(&mut self) {
        match self.detached.take() {
            Some(at) => {
                self.missed = Some(self.lines().saturating_sub(self.lines_at(at)));
            }
            None => {
                self.detached = Some(self.now);
                self.missed = None;
            }
        }
    }
}

fn poll(s: &mut State, t: f64, tx: &mut Tx) -> bool {
    // Output arrives in ticks, so the page draws ten times a second at most while nothing moves.
    let tick = |t: f64| (t * 10.0) as i64;
    let ticked = tick(t) != tick(s.now);
    let arrived = s.step(t);
    if arrived {
        tx.animated();
    }
    tx.wake_after(Duration::from_millis(100));
    ticked || arrived
}

fn icon_button(key: String, label: &str, glyph: El) -> El {
    el().key(key).role("button").label(label).focusable(true).size(24.0, 22.0).radius(6.0).center()
        .hover(wash_hover()).press_scale(0.94).child(glyph)
}

/// A pane outline with the line a split would add.
fn split_glyph(stacked: bool, ink: rune::Color) -> El {
    let line = if stacked { el().size(12.0, 1.5).absolute(0.0, 4.25) } else { el().size(1.5, 10.0).absolute(5.25, 0.0) };
    el().size(12.0, 10.0).radius(2.5).border(1.5, ink).child(line.fill(ink)).a11y_hidden()
}

fn pane(s: &State, id: u32, r: Rect) -> El {
    let Some(p) = s.panes.get(&id) else { return el() };
    let focused = s.focus == id;
    let age = s.now - p.born;
    let (x, y, w, h) = (f32::from(r.x) * CELL, f32::from(r.y) * CELL, f32::from(r.w) * CELL, f32::from(r.h) * CELL);
    let state = p.kind.state(age);
    let head = row().key("head").w_full().h(30.0).px(10.0).gap(8.0).center_y()
        .child(el().key("dot").size(7.0, 7.0).radius(3.5).fill(tone(state)).a11y_hidden())
        .child(text(p.kind.title()).key("title").font(LABEL).color(if focused { fg() } else { dim() }).truncate())
        .child(text(format!("{} · {state}", p.kind.noun())).key("state").font(CAPTION).color(faint()).truncate().shrink())
        .child(el().key("space").grow(1.0))
        .child(icon_button(format!("right-{id}"), "Split right", split_glyph(false, dim()))
            .on_press(move |s: &mut State| { let now = s.now; s.split(id, false, now) }))
        .child(icon_button(format!("down-{id}"), "Split down", split_glyph(true, dim()))
            .on_press(move |s: &mut State| { let now = s.now; s.split(id, true, now) }))
        .child(icon_button(format!("close-{id}"), "Close pane", text("×").font(TITLE_GLYPH).color(dim()).a11y_hidden())
            .on_press(move |s: &mut State| s.close(id)));
    let inner = [w - 24.0, h - 30.0 - 16.0];
    let body = col().key("body").w_full().grow(1.0).min_h(0.0).px(12.0).pb(8.0).clip_rounded(0.0);
    let body = match p.kind {
        Kind::Term(program) => terminal(body, program, age, inner[1]),
        Kind::Agent => agent(body, age),
        Kind::Page => page(body),
        Kind::Chart => chart(body, s, inner),
    };
    col().key(format!("pane-{id}")).role("group").label(format!("{}, {}", p.kind.title(), p.kind.noun()))
        .absolute(x, y).size(w, h).radius(10.0).fill(raised())
        .border(1.0, if focused { accent().alpha(0.55) } else { border() })
        .motion(LAYOUT)
        .transition(Transition::scale(0.94).combined(Transition::opacity()))
        .on_press(move |s: &mut State| s.focus = id)
        .child(head)
        .child(body)
}

fn divider(i: usize, r: [f32; 4], vertical: bool, bounds: Rect) -> El {
    // A grab strip wider than the gap it sits in.
    let (x, y, w, h) = if vertical { (r[0] - 4.0, r[1], r[2] + 8.0, r[3]) } else { (r[0], r[1] - 4.0, r[2], r[3] + 8.0) };
    el().key(format!("divider-{i}")).role("separator").label("Resize panes")
        .absolute(x, y).size(w, h).center().hover_group()
        .cursor(if vertical { rune::Cursor::ResizeColumn } else { rune::Cursor::ResizeRow })
        .child(el().size(if vertical { 2.0 } else { 28.0 }, if vertical { 28.0 } else { 2.0 }).radius(1.0)
            .fill(accent()).group_opacity(0.0, 0.9).a11y_hidden())
        .on_drag(move |s: &mut State, d: &mut Drag, tx: &mut Tx| {
            let state = LayoutState { tree: Some(s.tree.clone()), focus: None };
            let layout = compute_layout_in(&state, bounds, (bounds.w, bounds.h));
            let Some(hit) = layout.divider_hits.get(i) else { return };
            let Some(&(cx, cy)) = hit.cells.first() else { return };
            match d.phase {
                Phase::Down => s.drag = Some((i, f32::from(if vertical { cx } else { cy }))),
                Phase::Move => {
                    let Some((_, origin)) = s.drag else { return };
                    let Some((start, len)) = split_content_span_at(&s.tree, bounds, &hit.node_path) else { return };
                    let at = origin + if vertical { d.dx } else { d.dy } / CELL;
                    let min = (12.0 / f32::from(len)).clamp(0.12, 0.5);
                    let ratio = ((at - f32::from(start)) / f32::from(len)).clamp(min, 1.0 - min);
                    if let Some(tree) = set_ratio_at(&s.tree, &hit.node_path, ratio) {
                        s.tree = tree;
                    }
                    tx.instant();
                }
                Phase::Up => s.drag = None,
            }
        })
}

fn stage(s: &State, bounds: Rect) -> El {
    let state = LayoutState { tree: Some(s.tree.clone()), focus: None };
    let layout = compute_layout_in(&state, bounds, (bounds.w, bounds.h));
    let away = s.detached.is_some();
    let mut panes = el().key("panes").w_full().h_full().motion(LAYOUT)
        .opacity(if away { 0.0 } else { 1.0 }).scale(if away { 0.94 } else { 1.0 });
    for leaf in s.tree.leaves() {
        if let (Some(id), Some(&r)) = (leaf.local_id(), layout.rects.get(&leaf)) {
            panes = panes.child(pane(s, id, r));
        }
    }
    for (i, hit) in layout.divider_hits.iter().enumerate() {
        let (Some(&(x0, y0)), Some(&(x1, y1))) = (hit.cells.first(), hit.cells.last()) else { continue };
        let r = [f32::from(x0) * CELL, f32::from(y0) * CELL, f32::from(x1 - x0 + 1) * CELL, f32::from(y1 - y0 + 1) * CELL];
        panes = panes.child(divider(i, r, x0 == x1, bounds));
    }
    let mut stage = el().key("stage").w_full().grow(1.0).min_h(0.0).child(panes);
    if let Some(at) = s.detached {
        let missed = s.lines().saturating_sub(s.lines_at(at));
        stage = stage.child(col().key("away").w_full().h_full().absolute(0.0, 0.0).center().gap(10.0)
            .child(text("Window closed.").key("away-h").font(DISPLAY).color(fg()))
            .child(text(format!("{} still running on mini", count(s.panes.len(), "pane"))).key("away-p").font(BODY).color(dim()))
            .child(text(format!("{missed} lines of output since you left")).key("away-n").font(MONO).color(accent()))
            .child(running(s, at).mt(8.0))
            .child(button("reattach", "Reattach", true).mt(14.0).on_press(|s: &mut State| s.toggle())));
    }
    stage
}

/// What each process has done since the window closed.
fn running(s: &State, at: f64) -> El {
    let mut list = col().key("running").role("list").w(300.0).radius(10.0).fill(raised()).border(1.0, border()).py(4.0);
    for (id, p) in &s.panes {
        let age = s.now - p.born;
        let since = p.kind.produced(age).saturating_sub(p.kind.produced(at - p.born));
        let gained = if matches!(p.kind, Kind::Term(_)) { format!("+{since}") } else { String::new() };
        list = list.child(row().key(format!("run-{id}")).role("listitem").h(28.0).px(12.0).gap(8.0).center_y()
            .child(el().size(7.0, 7.0).radius(3.5).fill(tone(p.kind.state(age))).a11y_hidden())
            .child(text(p.kind.title()).font(LABEL).color(fg()))
            .child(text(p.kind.state(age)).font(CAPTION).color(faint()))
            .child(el().grow(1.0))
            .child(text(gained).font(MONO).color(dim())));
    }
    list
}

fn count(n: usize, noun: &str) -> String {
    if n == 1 { format!("1 {noun}") } else { format!("{n} {noun}s") }
}

/// The strip under the canvas that says what to add next and offers each kind of pane.
fn dock(s: &State, bounds: Rect) -> El {
    let dock = row().key("dock").w_full().h(46.0).px(6.0).gap(12.0).center_y()
        .child(text(s.nudge()).key("nudge").font(BODY).color(fg()).truncate().shrink())
        .child(el().key("space").grow(1.0));
    if s.detached.is_some() {
        return dock;
    }
    let next = s.suggest();
    let full = s.panes.len() >= MAX_PANES;
    let mut chips = row().key("chips").gap(8.0).center_y();
    for kind in [Kind::Term(Program::Shell), Kind::Agent, Kind::Page, Kind::Chart] {
        let label = format!("Add {}", kind.noun());
        let chip = button(&format!("add-{}", kind.noun()), &label, next == Some(kind))
            .opacity(if full { 0.4 } else { 1.0 })
            .on_press(move |s: &mut State| s.add(kind, bounds));
        chips = chips.child(if next == Some(kind) { chip.looping(LoopSpec::opacity(1.6, 0.0, 0.62, 1.0)) } else { chip });
    }
    dock.child(chips)
}

fn button(key: &str, label: &str, primary: bool) -> El {
    let (fill, ink) = if primary { (accent(), on_accent()) } else { (overlay(), fg()) };
    row().key(key.to_owned()).role("button").label(label).focusable(true).h(30.0).px(14.0).radius(15.0).center()
        .fill(fill).press_scale(0.97).motion(QUICK)
        .child(text(label).font(LABEL).color(ink).a11y_hidden())
}

fn view(s: &State, cx: &mut Cx<State>) -> El {
    let away = s.detached.is_some();
    // Once every kind is on the canvas, closing the window is the next thing to try.
    let composed = !s.intro && Kind::BEYOND_TERMINALS.into_iter().all(|k| s.has(k));
    let note = match (away, s.missed) {
        (true, _) => "detached · the server keeps every process".to_owned(),
        (false, Some(n)) => format!("reattached · caught up on {n} lines"),
        (false, None) => "real phux layout tree · drawn by Rune".to_owned(),
    };
    let bar = row().key("bar").w_full().h(44.0).px(14.0).gap(10.0).center_y()
        .child(text("phux").key("brand").font(BRAND).color(fg()))
        .child(row().key("session").h(24.0).px(10.0).radius(12.0).center_y().gap(6.0).fill(overlay())
            .child(el().size(6.0, 6.0).radius(3.0).fill(if away { needs_you() } else { done() }).a11y_hidden())
            .child(text("work @ mini").font(CAPTION).color(dim())))
        .child(text(note).key("note").font(CAPTION).color(faint()).truncate().shrink())
        .child(el().key("space").grow(1.0))
        .child(button("detach", if away { "Reattach" } else { "Close the window" }, away || composed).on_press(|s: &mut State| s.toggle()));
    let size = cx.layout_size("stage").unwrap_or([1160.0, 620.0]);
    let bounds = Rect { x: 0, y: 0, w: (size[0] / CELL).max(8.0) as u16, h: (size[1] / CELL).max(8.0) as u16 };
    col().key("window").w_full().h_full().fill(ground()).px(10.0).pb(4.0)
        .child(bar)
        .child(stage(s, bounds))
        .child(dock(s, bounds))
}

pub fn spec() -> AppSpec<State> {
    AppSpec { families: ("Inter", "Paper Mono"), poll: Some(poll), ..AppSpec::new("phux, live", (1180.0, 720.0), State::new, view) }
}

pub fn app() -> rune::App<State> {
    // The site serves its fonts at the root; a native run reads them beside `public/`.
    let fonts = if cfg!(target_arch = "wasm32") { "/fonts" } else { "fonts" };
    rune::App::new(spec()).font_url(&format!("{fonts}/InterVariable.woff2")).font_url(&format!("{fonts}/PaperMono.woff2"))
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen(start))]
pub fn start() {
    #[cfg(target_arch = "wasm32")]
    if let Err(error) = app().try_run() {
        log_error(&error);
    }
    #[cfg(not(target_arch = "wasm32"))]
    app().run();
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen::prelude::wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = error)]
    fn log_error(message: &str);
}

#[cfg(test)]
mod tests;
