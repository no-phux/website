//! The stage's colours and type, read from the phux design tokens every phux client shares.

use phux_design::tokens::{COLOR, Rgba};
use rune::{Color, TextStyle};

fn c(v: Rgba) -> Color {
    Color::srgba_u8(v.r, v.g, v.b, v.a)
}

pub fn ground() -> Color { c(COLOR.dark.layer.ground) }
pub fn raised() -> Color { c(COLOR.dark.layer.sidebar) }
pub fn overlay() -> Color { c(COLOR.dark.layer.raised) }
pub fn fg() -> Color { c(COLOR.dark.text.text) }
pub fn dim() -> Color { c(COLOR.dark.text.dim) }
pub fn faint() -> Color { c(COLOR.dark.text.faint) }
pub fn border() -> Color { c(COLOR.dark.border.base) }
pub fn wash_hover() -> Color { c(COLOR.dark.wash.hover) }
pub fn accent() -> Color { c(COLOR.dark.accent.accent) }
pub fn on_accent() -> Color { c(COLOR.dark.accent.on_accent) }
pub fn needs_you() -> Color { c(COLOR.dark.status.needs_you) }
pub fn working() -> Color { c(COLOR.dark.status.working) }
pub fn done() -> Color { c(COLOR.dark.status.done) }
pub fn failed() -> Color { c(COLOR.dark.status.failed) }

pub const LINE_H: f32 = 18.0;
pub const BRAND: TextStyle = TextStyle::new(15.0, 650.0).lh(20.0).tracking(-0.2);
pub const DISPLAY: TextStyle = TextStyle::new(28.0, 600.0).lh(34.0).tracking(-0.6);
pub const BODY: TextStyle = TextStyle::new(14.0, 400.0).lh(20.0);
pub const LABEL: TextStyle = TextStyle::new(12.5, 550.0).lh(16.0);
pub const CAPTION: TextStyle = TextStyle::new(12.0, 400.0).lh(16.0);
pub const TITLE_GLYPH: TextStyle = TextStyle::new(16.0, 400.0).lh(16.0);
pub const MONO: TextStyle = TextStyle::new(12.0, 400.0).lh(LINE_H).mono();

/// What a terminal line is drawn in.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Ink {
    Text,
    Dim,
    Accent,
    Good,
    Warn,
    Bad,
    Work,
}

impl Ink {
    pub fn color(self) -> Color {
        match self {
            Ink::Text => fg(),
            Ink::Dim => faint(),
            Ink::Accent => accent(),
            Ink::Good => done(),
            Ink::Warn => needs_you(),
            Ink::Bad => failed(),
            Ink::Work => working(),
        }
    }
}
