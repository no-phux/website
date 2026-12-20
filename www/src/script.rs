//! What each pane's process prints. A program is a loop of timed lines, so its output at any
//! moment depends only on how long it has run: a detached session keeps producing lines whether
//! or not anything draws them, which is the point of the stage.

use rune::Color;

use crate::tokens::{Ink, done, needs_you, working};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Program {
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
        [Program::Shell, Program::Tests, Program::Server][n % 3]
    }

    pub fn title(self) -> &'static str {
        match self {
            Program::Tests => "cargo nextest",
            Program::Server => "phux server",
            Program::Shell => "zsh",
        }
    }

    fn lines(self) -> &'static [(f32, Line)] {
        match self {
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
}

/// The colour of a status word.
pub fn tone(state: &str) -> Color {
    match state {
        "working" => working(),
        "done" | "serving" | "loaded" | "live" => done(),
        _ => needs_you(),
    }
}

/// What an agent pane's agent is doing: a task and the steps it works through, on a loop.
pub const TASK: &str = "Make the reconnect path survive a server restart";
pub const STEPS: &[(f32, &str)] = &[
    (2.2, "Read reconnect.rs and restore.rs"),
    (2.8, "Keep the replay cursor across a dial"),
    (3.4, "Run the client reconnect tests"),
    (2.6, "Restore sessions from the last ack"),
    (3.8, "Run the server restore tests"),
    (1.6, "Write up what changed"),
];
/// How long a finished run rests before the agent takes the task again.
const REST: f64 = 4.0;

/// Steps an agent has finished in this run, and in every run so far, after `age` seconds.
pub fn steps_done(age: f64) -> (usize, usize) {
    let period = STEPS.iter().map(|(d, _)| f64::from(*d)).sum::<f64>() + REST;
    let age = age.max(0.0);
    let loops = (age / period).floor();
    let mut rest = age - loops * period;
    let mut n = 0;
    for (secs, _) in STEPS {
        rest -= f64::from(*secs);
        if rest < 0.0 {
            break;
        }
        n += 1;
    }
    (n, loops as usize * STEPS.len() + n)
}
