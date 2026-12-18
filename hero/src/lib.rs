//! One independent PHUX layout per WebAssembly instance. No JS heap handles.
use phux_client_core::layout::{
    LayoutNode, LayoutState, Rect, SplitDir, kill_pane, set_ratio_at, split_at,
};
use phux_client_core::multi_pane::{DividerHit, compute_layout_in, split_content_span_at};
use phux_protocol::ResourceId;
use std::cell::RefCell;
mod session;

thread_local! {
    static TREE: RefCell<LayoutNode> = const { RefCell::new(LayoutNode::Leaf(ResourceId::local(1))) };
    static SESSION: RefCell<session::Session> = RefCell::new(session::Session::new());
}

#[unsafe(no_mangle)]
pub fn start() -> bool {
    SESSION.with_borrow_mut(|s| s.spawn(1))
}

#[unsafe(no_mangle)]
pub fn resource_count() -> usize {
    SESSION.with_borrow(|s| s.registry.resources().count())
}

#[unsafe(no_mangle)]
pub fn split(target: u32, new: u32, stacked: bool) -> bool {
    TREE.with_borrow_mut(|tree| {
        let id = ResourceId::local(new);
        if tree.contains(&id) || tree.leaves().len() >= 4 {
            return false;
        }
        let dir = if stacked {
            SplitDir::Vertical
        } else {
            SplitDir::Horizontal
        };
        let Ok(next) = split_at(tree, &ResourceId::local(target), &id, dir, 0.5) else {
            return false;
        };
        if !SESSION.with_borrow_mut(|s| s.spawn(new)) {
            return false;
        }
        *tree = next;
        true
    })
}

#[unsafe(no_mangle)]
pub fn close(target: u32) -> bool {
    TREE.with_borrow_mut(|tree| {
        let Ok(Some(next)) = kill_pane(tree, &ResourceId::local(target)) else {
            return false;
        };
        if !SESSION.with_borrow_mut(|s| s.remove(target)) {
            return false;
        }
        *tree = next;
        true
    })
}

// Report all rectangles in one pass. The host copies these five-word records
// before the next call. One PHUX cell corresponds to one CSS pixel.
#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Pane {
    id: u32,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
}

thread_local! {
    static OUTPUT: RefCell<[Pane; 7]> = RefCell::default();
    static HITS: RefCell<Vec<DividerHit>> = RefCell::default();
}

#[unsafe(no_mangle)]
pub fn resize(index: usize, position: f32, w: u16, h: u16) {
    let bounds = Rect { x: 0, y: 0, w, h };
    HITS.with_borrow(|hits| {
        TREE.with_borrow_mut(|tree| {
            let Some(hit) = hits.get(index) else { return };
            let Some((start, len)) = split_content_span_at(tree, bounds, &hit.node_path) else {
                return;
            };
            let min = (110.0 / f32::from(len)).clamp(0.15, 0.5);
            let ratio = (position - f32::from(start)) / f32::from(len);
            if let Some(next) = set_ratio_at(tree, &hit.node_path, ratio.clamp(min, 1.0 - min)) {
                *tree = next;
            }
        })
    });
}

#[unsafe(no_mangle)]
pub fn layout(width: u16, height: u16) -> *const Pane {
    TREE.with_borrow(|tree| {
        let state = LayoutState {
            tree: Some(tree.clone()),
            focus: None,
        };
        let bounds = Rect {
            x: 0,
            y: 0,
            w: width.max(1),
            h: height.max(1),
        };
        let layout = compute_layout_in(&state, bounds, (bounds.w, bounds.h));
        OUTPUT.with_borrow_mut(|out| {
            out.fill(Pane::default());
            for (slot, leaf) in out.iter_mut().zip(tree.leaves()) {
                let r = layout.rects[leaf];
                *slot = Pane {
                    id: leaf.local_id().unwrap(),
                    x: r.x.into(),
                    y: r.y.into(),
                    width: r.w.into(),
                    height: r.h.into(),
                };
            }
            // Last three records are the actual PHUX divider hit targets.
            for (i, hit) in layout.divider_hits.iter().enumerate() {
                if let (Some(&(x, y)), Some(&(end_x, end_y))) =
                    (hit.cells.first(), hit.cells.last())
                {
                    out[4 + i] = Pane {
                        id: i as u32 + 1,
                        x: x.into(),
                        y: y.into(),
                        width: (end_x - x + 1).into(),
                        height: (end_y - y + 1).into(),
                    };
                }
            }
            HITS.set(layout.divider_hits);
            out.as_ptr()
        })
    })
}
