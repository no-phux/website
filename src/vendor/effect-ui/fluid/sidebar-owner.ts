/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Html } from '@effect/ui/html'
import { View } from '@effect/ui'
import { Dialog } from '@effect/ui-kit'
import {
  SidebarShellProps,
  SidebarShellModel,
  SidebarShellMessage as Message,
  sidebarDefaultBreakpoint,
} from './sidebar-state.js'
import { ObserveSidebar } from './sidebar-observer.js'
import { AnimateSidebar } from './sidebar-motion.js'
export { SidebarShellProps } from './sidebar-state.js'
/** Native owner shared by the desktop pane, peek strip, external topbar and modal sheet. */
export const SidebarOwner = Html.component({
  name: 'FluidSidebarShell',
  props: SidebarShellProps,
  model: SidebarShellModel,
  message: Message,
  restore: false,
}).make({
  init: ($) => ({
    open: $.props.defaultOpen ?? true,
    mobile: false,
    mobileOpen: false,
    peeking: false,
    width: Math.max(160, Math.min(360, $.props.width ?? 256)),
    resizing: false,
    dragFlip: 0,
    dragGeneration: 0,
  }),
  update: {
    Toggle: ($) =>
      $.model.mobile
        ? $.evolve({ mobileOpen: !$.model.mobileOpen })
        : $.evolve({ open: !$.model.open, peeking: false }),
    Close: ($) => $.evolve({ mobileOpen: false, peeking: false }),
    Mobile: ($, { mobile }) => $.evolve({ mobile, mobileOpen: false, peeking: false }),
    Peek: ($, { open }) =>
      $.evolve({
        peeking: !$.model.mobile && !$.model.open && ($.props.peek ?? 'none') !== 'none' && open,
      }),
    Resized: ($, { width, open, resizing }) => {
      const flipped = resizing && open !== $.model.open
      const generation = $.model.dragGeneration + (flipped ? 1 : 0)
      return $.evolve({
        width,
        open,
        resizing,
        peeking: false,
        dragGeneration: generation,
        dragFlip: resizing ? (flipped ? generation : $.model.dragFlip) : 0,
      })
    },
    CompletedDragFlip: ($, { generation }) =>
      generation === $.model.dragFlip ? $.evolve({ dragFlip: 0 }) : $.model,
    Restore: ($, { open }) => $.evolve({ open }),
    Ignore: ($) => $.model,
  },
  parts: (p, m) => {
    const props = p.props,
      right = props.side === 'right',
      shown = m.open || m.peeking,
      shortcut = props.shortcut === undefined ? (right ? ']' : '[') : props.shortcut
    const root = p.part('div', (b) =>
      b
        .attrs({
          'data-slot': 'sidebar-wrapper',
          'data-sidebar-owner': props.id,
          'data-sidebar-open': String(m.open),
          'data-sidebar-peeking': String(m.peeking),
          'data-sidebar-peek': props.peek ?? 'none',
          'data-sidebar-drag-flip': String(m.dragFlip),
          'data-sidebar-resizing': String(m.resizing),
        })
        .onMount(
          ObserveSidebar({
            id: props.id,
            breakpoint: props.mobileBreakpoint ?? sidebarDefaultBreakpoint,
            side: props.side ?? 'left',
            persist: props.persist ?? true,
            shortcut,
          }),
        ),
    )
    const trigger = p.part('button', (b) =>
      b
        .attrs({
          type: 'button',
          'aria-label': 'Toggle sidebar',
          'aria-expanded': String(m.mobile ? m.mobileOpen : m.open),
          'aria-controls': m.mobile ? `${props.id}-mobile` : `${props.id}-desktop`,
          'data-sidebar': 'trigger',
          'data-sidebar-owner': props.id,
        })
        .on('click', Message.Toggle()),
    )
    const desktop = p.part('div', (b) =>
      b
        .attrs({
          'data-slot': 'sidebar',
          'data-state': m.open ? 'expanded' : 'collapsed',
          'data-variant': props.variant ?? 'sidebar',
          'data-side': props.side ?? 'left',
          'data-mobile': String(m.mobile),
        })
        .style({ width: `${m.open ? m.width : 0}px` })
        .onMount(
          AnimateSidebar({
            width: m.width,
            open: m.open,
            shown,
            resizing: m.resizing,
            flipping: m.dragFlip !== 0,
            right,
            reducedMotion: props.reducedMotion ?? 'user',
          }),
        ),
    )
    const panel = p.part('aside', (b) =>
      b
        .attrs({
          id: `${props.id}-desktop`,
          'data-sidebar-panel': '',
          'data-sidebar': 'sidebar',
          'aria-hidden': !shown ? 'true' : undefined,
          inert: !shown ? '' : undefined,
        })
        .style({
          width: `${m.peeking ? m.width - 8 : m.width}px`,
          transform: `translate3d(${shown ? 0 : (right ? 1 : -1) * m.width}px,0,0)`,
        }),
    )
    const rail = p.part('button', (b) =>
      b.attrs({
        type: 'button',
        tabindex: '-1',
        'aria-label': 'Resize or collapse sidebar',
        'data-sidebar-rail': '',
      }),
    )
    const peek = p.part('button', (b) =>
      b
        .attrs({
          type: 'button',
          'aria-label': 'Peek sidebar',
          'aria-expanded': String(m.peeking),
          'aria-controls': `${props.id}-desktop`,
          'data-sidebar-peek-strip': '',
        })
        .on('click', Message.Peek({ open: true }))
        .on('focus', Message.Peek({ open: true })),
    )
    const mobileTriggerAttributes = p.part('button', (b) =>
      b.attrs({
        'aria-label': 'Toggle sidebar',
        'data-sidebar': 'trigger',
        'data-sidebar-owner': props.id,
      }),
    )
    return p.child(Dialog, {
      key: 'mobile-dialog',
      props: { id: `${props.id}-mobile`, open: m.mobile && m.mobileOpen, modal: true },
      onEmit: {
        RequestedOpen: () => Message.Toggle(),
        RequestedClose: () => Message.Close(),
        Settled: () => Message.Ignore(),
      },
      parts: (dialog) => {
        const mobileTrigger: View.Part<'button', []> = (element) =>
          dialog.trigger(mobileTriggerAttributes(element))
        return {
          root,
          trigger: m.mobile ? View.wrapPart(dialog.trigger, mobileTrigger) : trigger,
          desktop,
          panel,
          rail,
          peek,
          dialog,
          open: m.open,
          mobile: m.mobile,
          mobileOpen: m.mobileOpen,
          peeking: m.peeking,
          resizing: m.resizing,
          width: m.width,
          side: props.side ?? 'left',
          variant: props.variant ?? 'sidebar',
          peekEnabled: (props.peek ?? 'none') !== 'none',
          ownerId: props.id,
          shortcut,
        }
      },
    })
  },
})
