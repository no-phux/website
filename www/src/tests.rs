use super::*;

#[test]
fn a_detached_session_keeps_producing_lines() {
    let mut s = State::new();
    s.now = 2.0;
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
    for p in [Program::Agent, Program::Tests, Program::Server, Program::Shell] {
        assert_eq!(p.produced(0.0), 0);
        assert!(p.produced(100.0) > p.produced(10.0));
        assert_eq!(p.tail(100.0, 5).count(), 5);
    }
}
