/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { ScrollArea as NativeScrollArea } from '@effect/ui-kit'
import type { ScrollAreaProps as NativeScrollAreaProps } from '@effect/ui-kit/ScrollArea'
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { cn } from './lib/utils.js'
import { shapeMap, type ShapeVariant } from './lib/shape.js'

export interface ScrollAreaProps<Msg, R = never> {
  readonly key: string
  readonly children: View.Children<Msg, R>
  readonly props?: NativeScrollAreaProps
  readonly orientation?: 'vertical' | 'horizontal' | 'both'
  readonly direction?: 'ltr' | 'rtl'
  readonly shape?: ShapeVariant
  readonly ariaLabel?: string
  readonly className?: string
  readonly viewportClassName?: string
  readonly contentClassName?: string
  readonly fade?: boolean
  readonly dividers?: boolean
  readonly keepMountedHorizontal?: boolean
  readonly keepMountedVertical?: boolean
}

const fadeY =
  'linear-gradient(to bottom, transparent, black min(24px,var(--scroll-area-overflow-y-start,0px)), black calc(100% - min(24px,var(--scroll-area-overflow-y-end,0px))), transparent)'
const fadeX =
  'linear-gradient(to right, transparent, black min(24px,var(--scroll-area-overflow-x-start,0px)), black calc(100% - min(24px,var(--scroll-area-overflow-x-end,0px))), transparent)'

/** Native kit mount owns measurements, drag/wheel listeners and cleanup. Bound the root height. */
export function ScrollArea<Msg, R = never>(h: Html.H<Msg>, p: ScrollAreaProps<Msg, R>) {
  const orientation = p.orientation ?? 'vertical'
  const vertical = orientation !== 'horizontal'
  const horizontal = orientation !== 'vertical'
  const horizontalFade = p.direction === 'rtl' ? fadeX.replace('to right', 'to left') : fadeX
  return NativeScrollArea(h, {
    key: p.key,
    props: p.props ?? {},
    view: (parts) => {
      const bar = (axis: 'vertical' | 'horizontal') => {
        const y = axis === 'vertical'
        return parts.scrollbar({
          orientation: axis,
          keepMounted: y ? p.keepMountedVertical : p.keepMountedHorizontal,
          element: h.div
            .attr('data-slot', 'scroll-area-scrollbar')
            .class(
              cn(
                'group/scrollbar absolute z-20 flex touch-none select-none opacity-0 transition-opacity duration-120 ease-out delay-160 motion-reduce:transition-none',
                'data-hovering:opacity-100 data-scrolling:opacity-100 data-hovering:delay-0 data-scrolling:delay-0',
                y ? 'w-2.5' : 'h-2.5 flex-col',
              ),
            ),
          thumb: h.div
            .attr('data-slot', 'scroll-area-thumb')
            .class(
              cn(
                'relative bg-[rgb(var(--overlay)/0.08)] transition-[background-color,width,height] duration-160 ease-in-out motion-reduce:transition-none',
                'group-hover/scrollbar:bg-[rgb(var(--overlay)/0.12)] active:!bg-[rgb(var(--overlay)/0.16)]',
                shapeMap[p.shape ?? 'rounded'].bg,
                y
                  ? 'mx-auto my-1 w-1 -translate-x-0.5 group-hover/scrollbar:w-1.5'
                  : 'my-auto mx-1 h-1 -translate-y-0.5 group-hover/scrollbar:h-1.5',
              ),
            ),
        })
      }
      return parts
        .root(h.div)
        .attrs({ 'data-slot': 'scroll-area', dir: p.direction ?? 'ltr' })
        .class(cn('relative min-h-0 min-w-0 overflow-hidden', p.className))
        .children(
          parts
            .viewport(h.div)
            .attrs({ 'data-slot': 'scroll-area-viewport', 'aria-label': p.ariaLabel })
            .class(
              cn(
                'size-full rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--focus-ring,#6B97FF)] [&::-webkit-scrollbar]:hidden',
                p.viewportClassName,
              ),
            )
            .style({
              overflowX: horizontal ? 'scroll' : 'hidden !important',
              overflowY: vertical ? 'scroll' : 'hidden !important',
              ...(p.fade
                ? {
                    maskImage:
                      vertical && horizontal
                        ? `${fadeY}, ${horizontalFade}`
                        : vertical
                          ? fadeY
                          : horizontalFade,
                    maskComposite: 'intersect',
                  }
                : {}),
            })
            .children(
              parts
                .content(h.div)
                .attr('data-slot', 'scroll-area-content')
                .class(p.contentClassName ?? '')
                .children(p.children),
            ),
          vertical && bar('vertical'),
          horizontal && bar('horizontal'),
          vertical && horizontal && parts.corner(h.div),
          p.dividers &&
            vertical &&
            h.div
              .attr('aria-hidden', 'true')
              .attr('data-scroll-divider', 'start')
              .class('pointer-events-none absolute inset-x-2 top-0 z-10 h-px bg-border')
              .style({ opacity: parts.overflowYStart ? '1' : '0' }),
          p.dividers &&
            vertical &&
            h.div
              .attr('aria-hidden', 'true')
              .attr('data-scroll-divider', 'end')
              .class('pointer-events-none absolute inset-x-2 bottom-0 z-10 h-px bg-border')
              .style({ opacity: parts.overflowYEnd ? '1' : '0' }),
        )
    },
  })
}
export { NativeScrollArea as ScrollAreaHeadless }
