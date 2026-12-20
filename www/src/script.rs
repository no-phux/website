//! What each pane's process prints. A program is a loop of timed lines, so its output at any
//! moment depends only on how long it has run: a detached session keeps producing lines whether
//! or not anything draws them, which is the point of the stage.

use rune::Color;

use crate::tokens::{Ink, done, needs_you, working};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Program {
    Agent,
    Tests,
    Server,
    Shell,
}

pub struct Line {
    pub text: &'static str,
    pub ink: Ink,
}

const fn l(text: &'static str, ink: Ink) -> (f32, Line) {
    (0.0, Line { text, ink })
}

/// A line that takes `secs` to appear after the one before it.
const fn after(secs: f32, text: &'static str, ink: Ink) -> (f32, Line) {
    (secs, Line { text, ink })
}

const AGENT: &[(f32, Line)] = &[
    after(0.6, "$ claude \"make the reconnect path survive a server restart\"", Ink::Accent),
    after(1.4, "● Reading crates/phux-client-runtime/src/reconnect.rs", Ink::Text),
    after(0.9, "● Reading crates/phux-server/src/session/restore.rs", Ink::Text),
    after(1.6, "  The client drops its replay cursor when the socket closes.", Ink::Dim),
    after(1.1, "● Edit reconnect.rs  +41 −12", Ink::Work),
    after(0.5, "  + keep the cursor across a dial, resume from last ack", Ink::Good),
    after(0.5, "  − clear state on every disconnect", Ink::Bad),
    after(1.3, "● Run cargo nextest run -p phux-client-runtime reconnect", Ink::Work),
    after(2.2, "  12 passed, 0 failed  (3.81s)", Ink::Good),
    after(1.0, "● Edit restore.rs  +18 −3", Ink::Work),
    after(1.6, "● Run cargo nextest run -p phux-server restore", Ink::Work),
    after(2.4, "  27 passed, 0 failed  (6.02s)", Ink::Good),
    after(0.9, "  Done. The replay cursor now survives a restart.", Ink::Text),
    after(2.6, "", Ink::Dim),
];

const TESTS: &[(f32, Line)] = &[
    after(0.5, "$ cargo nextest run --workspace", Ink::Accent),
    after(0.9, "    Starting 1842 tests across 31 binaries", Ink::Dim),
    after(0.35, "        PASS [   0.012s] phux-core layout::split_keeps_ratio", Ink::Good),
    after(0.3, "        PASS [   0.009s] phux-core layout::kill_collapses_branch", Ink::Good),
    after(0.3, "        PASS [   0.041s] phux-protocol frame::round_trip", Ink::Good),
    after(0.3, "        PASS [   0.118s] phux-server session::detach_keeps_pty", Ink::Good),
    after(0.3, "        PASS [   0.203s] phux-server session::reattach_replays", Ink::Good),
    after(0.45, "        SLOW [  >2.000s] phux-server remote::tailscale_dial", Ink::Warn),
    after(0.3, "        PASS [   0.027s] phux-vt grid::wide_cells", Ink::Good),
    after(0.3, "        PASS [   0.019s] phux-client-core echo::predicts_ascii", Ink::Good),
    after(0.3, "        PASS [   2.611s] phux-server remote::tailscale_dial", Ink::Good),
    after(0.3, "        PASS [   0.064s] phux-mcp tools::run_targets_pane", Ink::Good),
    after(0.8, "     Summary [  14.2s] 1842 tests run: 1842 passed, 0 skipped", Ink::Good),
    after(3.0, "", Ink::Dim),
];

const SERVER: &[(f32, Line)] = &[
    after(0.4, "$ phux server --foreground", Ink::Accent),
    after(0.7, "listening  unix:/run/user/501/phux.sock", Ink::Dim),
    after(0.5, "listening  quic:100.79.155.27:8788  (tailnet)", Ink::Dim),
    after(1.2, "attach     desktop   work   3 panes", Ink::Text),
    after(1.8, "attach     phone     work   3 panes", Ink::Text),
    after(1.5, "resize     pane @2   118x34", Ink::Dim),
    after(2.1, "detach     desktop   work   processes kept", Ink::Warn),
    after(1.9, "output     pane @1   4.2 kB buffered", Ink::Dim),
    after(1.7, "output     pane @3   11.8 kB buffered", Ink::Dim),
    after(2.0, "attach     terminal  work   replayed 16.0 kB", Ink::Good),
    after(2.4, "", Ink::Dim),
];

const SHELL: &[(f32, Line)] = &[
    after(0.5, "$ phux ls", Ink::Accent),
    l("work    3 panes   attached   mini", Ink::Text),
    l("infra   2 panes   detached   mini", Ink::Dim),
    l("notes   1 pane    detached   laptop", Ink::Dim),
    after(1.8, "$ phux run @2 cargo test", Ink::Accent),
    after(0.6, "queued on pane @2 without taking focus", Ink::Good),
    after(2.2, "$ git status --short", Ink::Accent),
    l(" M crates/phux-client-runtime/src/reconnect.rs", Ink::Warn),
    l(" M crates/phux-server/src/session/restore.rs", Ink::Warn),
    after(2.8, "$ phux attach work --remote mini", Ink::Accent),
    after(0.7, "attached over tailscale in 38 ms", Ink::Good),
    after(3.0, "", Ink::Dim),
];

impl Program {
    pub fn nth(n: usize) -> Program {
        [Program::Agent, Program::Tests, Program::Server, Program::Shell][(n + 3) % 4]
    }

    pub fn title(self) -> &'static str {
        match self {
            Program::Agent => "claude",
            Program::Tests => "cargo nextest",
            Program::Server => "phux server",
            Program::Shell => "zsh",
        }
    }

    fn lines(self) -> &'static [(f32, Line)] {
        match self {
            Program::Agent => AGENT,
            Program::Tests => TESTS,
            Program::Server => SERVER,
            Program::Shell => SHELL,
        }
    }

    fn period(self) -> f64 {
        self.lines().iter().map(|(d, _)| f64::from(*d)).sum()
    }

    /// How many lines it has printed after running for `age` seconds.
    pub fn produced(self, age: f64) -> usize {
        let lines = self.lines();
        let age = age.max(0.0);
        let period = self.period();
        let loops = (age / period).floor();
        let mut rest = age - loops * period;
        let mut n = 0;
        for (delay, _) in lines {
            rest -= f64::from(*delay);
            if rest < 0.0 {
                break;
            }
            n += 1;
        }
        loops as usize * lines.len() + n
    }

    /// The last `rows` lines it has printed, each with its number since the process started.
    pub fn tail(self, age: f64, rows: usize) -> impl Iterator<Item = (usize, &'static Line)> {
        let lines = self.lines();
        let total = self.produced(age);
        (total.saturating_sub(rows)..total).map(move |n| (n, &lines[n % lines.len()].1))
    }

    /// Whether the newest line is one it is still working on.
    fn busy(self, age: f64) -> bool {
        let lines = self.lines();
        let total = self.produced(age);
        total > 0 && !lines[(total - 1) % lines.len()].1.text.is_empty()
    }

    pub fn state(self, age: f64) -> &'static str {
        match (self, self.busy(age)) {
            (Program::Server, _) => "serving",
            (Program::Shell, _) => "idle",
            (_, true) => "working",
            (_, false) => "done",
        }
    }

    pub fn tone(self, age: f64) -> Color {
        match self.state(age) {
            "working" => working(),
            "done" | "serving" => done(),
            _ => needs_you(),
        }
    }
}
