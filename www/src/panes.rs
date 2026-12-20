//! What each kind of pane draws under its header.

use rune::{El, LoopSpec, el, row, text};

use crate::kind::Kind;
use crate::script::{Program, STEPS, TASK, steps_done};
use crate::tokens::*;
use crate::{BARS, QUICK, State};

pub fn terminal(body: El, program: Program, age: f64, height: f32) -> El {
    let rows = (height / LINE_H).floor().max(0.0) as usize;
    let mut body = body.justify_end();
    for (n, line) in program.tail(age, rows) {
        body = body.child(text(line.text).key(format!("l{n}")).font(MONO).color(line.ink.color()).h(LINE_H).truncate());
    }
    body
}

/// An agent as phux tracks it: the task it was given and where it is in it.
pub fn agent(body: El, age: f64) -> El {
    let (finished, _) = steps_done(age);
    let mut body = body.gap(6.0).pt(4.0)
        .child(text(TASK).key("task").font(BODY).color(fg()).wrap())
        .child(el().key("rule").w_full().h(1.0).fill(border()).my(4.0).a11y_hidden());
    for (n, (_, step)) in STEPS.iter().enumerate() {
        let mark = el().key("mark").size(7.0, 7.0).radius(3.5).a11y_hidden();
        let (mark, ink) = match n.cmp(&finished) {
            std::cmp::Ordering::Less => (mark.fill(done()), dim()),
            std::cmp::Ordering::Equal => (mark.fill(working()).looping(LoopSpec::opacity(1.2, 0.0, 0.35, 1.0)), fg()),
            std::cmp::Ordering::Greater => (mark.border(1.0, faint()), faint()),
        };
        body = body.child(row().key(format!("step-{n}")).h(LINE_H).gap(8.0).center_y()
            .child(mark)
            .child(text(*step).font(CAPTION).color(ink).truncate().shrink()));
    }
    let foot = if finished == STEPS.len() { "Finished. It will pick the task up again.".to_owned() } else { format!("Step {} of {}", finished + 1, STEPS.len()) };
    body.child(text(foot).key("foot").font(CAPTION).color(faint()).mt(4.0).truncate())
}

/// A web page held in a pane beside the terminals.
pub fn page(body: El) -> El {
    body.gap(8.0).pt(2.0)
        .child(row().key("address").w_full().h(24.0).px(10.0).radius(12.0).center_y().fill(overlay())
            .child(text("docs.phux.sh").font(CAPTION).color(dim()).truncate()))
        .child(text("Sessions outlive windows").key("h").font(HEADING).color(fg()).wrap().mt(6.0))
        .child(text("A session lives on the phux server, not in the window that shows it. Close the window and every process keeps running.")
            .key("p1").font(BODY).color(dim()).wrap())
        .child(text("Attach again from the desktop app, a phone or a terminal and the server replays what you missed.")
            .key("p2").font(BODY).color(dim()).wrap())
        .child(row().key("open").role("link").label("Open the docs").href("https://docs.phux.sh/").focusable(true).mt(4.0)
            .child(text("Open the docs ↗").font(LABEL).color(accent()).a11y_hidden()))
}

/// Terminal output per second across the canvas, newest on the right.
pub fn chart(body: El, s: &State, inner: [f32; 2]) -> El {
    let second = s.now.floor();
    let rate = |t: f64| s.lines_at(t).saturating_sub(s.lines_at(t - 1.0));
    let rates: Vec<(i64, usize)> = (0..BARS).map(|i| { let t = second - (BARS - 1 - i) as f64; (t as i64, rate(t)) }).collect();
    let peak = rates.iter().map(|(_, n)| *n).max().unwrap_or(0).max(4) as f32;
    let terminals = s.panes.values().filter(|p| matches!(p.kind, Kind::Term(_))).count();
    let minute = s.lines().saturating_sub(s.lines_at(s.now - 60.0));
    let height = (inner[1] - 64.0).max(0.0);
    let pitch = inner[0] / BARS as f32;
    let mut bars = el().key("bars").w_full().h(height).a11y_hidden();
    for (i, (t, n)) in rates.iter().enumerate() {
        let tall = (*n as f32 / peak * height).max(2.0).min(height);
        bars = bars.child(el().key(format!("bar-{t}")).absolute(i as f32 * pitch, height - tall).size((pitch - 3.0).max(1.0), tall)
            .radius(1.5).fill(accent().alpha(if i + 1 == BARS { 1.0 } else { 0.55 })).motion(QUICK));
    }
    body.pt(2.0)
        .child(row().key("total").h(34.0).gap(8.0).items_end()
            .child(text(minute.to_string()).key("n").font(DISPLAY).color(fg()))
            .child(text("lines in the last minute").font(CAPTION).color(dim()).truncate().shrink().mb(5.0)))
        .child(text(format!("{terminals} {} on this canvas", if terminals == 1 { "terminal" } else { "terminals" }))
            .key("from").font(CAPTION).color(faint()).truncate().h(16.0))
        .child(el().key("space").grow(1.0).min_h(6.0))
        .child(bars)
}
