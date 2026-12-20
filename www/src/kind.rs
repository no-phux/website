//! The kinds of pane a phux canvas mixes.

use crate::script::{Program, STEPS, steps_done};

/// What a pane holds. A phux canvas mixes them freely.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Term(Program),
    Agent,
    Page,
    Chart,
}

impl Kind {
    /// The kinds the dock suggests, in the order it suggests them.
    pub const BEYOND_TERMINALS: [Kind; 3] = [Kind::Agent, Kind::Page, Kind::Chart];

    pub fn title(self) -> &'static str {
        match self {
            Kind::Term(p) => p.title(),
            Kind::Agent => "claude",
            Kind::Page => "docs.phux.sh",
            Kind::Chart => "activity",
        }
    }

    pub fn noun(self) -> &'static str {
        match self {
            Kind::Term(_) => "terminal",
            Kind::Agent => "agent",
            Kind::Page => "web page",
            Kind::Chart => "live chart",
        }
    }

    pub fn state(self, age: f64) -> &'static str {
        match self {
            Kind::Term(p) => p.state(age),
            Kind::Agent if steps_done(age).0 == STEPS.len() => "done",
            Kind::Agent => "working",
            Kind::Page => "loaded",
            Kind::Chart => "live",
        }
    }

    /// Lines of terminal output after `age` seconds; only terminals print.
    pub fn produced(self, age: f64) -> usize {
        match self {
            Kind::Term(p) => p.produced(age),
            _ => 0,
        }
    }
}
