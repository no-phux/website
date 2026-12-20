use super::*;
use crate::script::{STEPS, steps_done};

#[test]
fn a_detached_session_keeps_producing_lines() {
    let mut s = State::new();
    s.step(2.0);
    s.toggle();
    let at_detach = s.lines();
    s.now = 30.0;
    assert!(s.lines() > at_detach);
    s.toggle();
    assert_eq!(s.missed, Some(s.lines() - at_detach));
    assert!(s.detached.is_none());
}

#[test]
fn splits_stop_at_the_pane_limit_and_close_keeps_one() {
    let mut s = State::new();
    for _ in 0..10 {
        let focus = s.focus;
        s.split(focus, false, 0.0);
    }
    assert_eq!(s.panes.len(), MAX_PANES);
    assert_eq!(s.tree.leaves().len(), MAX_PANES);
    for id in s.panes.keys().copied().collect::<Vec<_>>() {
        s.close(id);
    }
    assert_eq!(s.panes.len(), 1);
    assert!(s.panes.contains_key(&s.focus));
}

#[test]
fn output_is_a_function_of_age() {
    for p in [Program::Tests, Program::Server, Program::Shell] {
        assert_eq!(p.produced(0.0), 0);
        assert!(p.produced(100.0) > p.produced(10.0));
        assert_eq!(p.tail(100.0, 5).count(), 5);
    }
}

#[test]
fn the_canvas_opens_on_one_terminal_and_a_second_arrives() {
    let mut s = State::new();
    assert_eq!(s.panes.len(), 1);
    assert_eq!(s.suggest(), None);
    assert!(!s.step(INTRO - 0.1));
    assert!(s.step(INTRO));
    assert_eq!(s.panes.len(), 2);
    assert!(s.panes.values().all(|p| matches!(p.kind, Kind::Term(_))));
    assert!(!s.step(INTRO + 1.0));
    assert_eq!(s.panes.len(), 2);
}

#[test]
fn the_dock_asks_for_each_kind_once_and_adds_it_to_the_tree() {
    let bounds = Rect { x: 0, y: 0, w: 190, h: 100 };
    let mut s = State::new();
    s.step(INTRO);
    for kind in Kind::BEYOND_TERMINALS {
        assert_eq!(s.suggest(), Some(kind));
        s.add(kind, bounds);
        assert!(s.has(kind));
    }
    assert_eq!(s.suggest(), None);
    assert_eq!(s.panes.len(), 5);
    assert_eq!(s.tree.leaves().len(), 5);
    s.toggle();
    s.add(Kind::Term(Program::Shell), bounds);
    assert_eq!(s.panes.len(), 5, "a closed window takes no new panes");
}

#[test]
fn an_agent_works_through_its_steps_and_only_terminals_print() {
    assert_eq!(steps_done(0.0), (0, 0));
    assert_eq!(steps_done(17.0).0, STEPS.len());
    assert!(steps_done(60.0).1 > STEPS.len());
    assert_eq!(Kind::Agent.produced(30.0), 0);
    assert!(Kind::Term(Program::Tests).produced(30.0) > 0);
}
