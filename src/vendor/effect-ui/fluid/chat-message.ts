/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { Effect } from 'effect'
import { animateSingleValue, motionValue } from 'motion-dom-effect-ui-fluid'
import { spring } from './banner-springs.js'
import { type Presentation, resolvePresentation } from './card-presentation.js'
import { typeClass } from './lib/type-scale.js'
import { cn } from './lib/utils.js'

const EnterMessage = Mount.make('Fluid.ChatMessageEnter', { args: {} }, (node: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const preference = node.ownerDocument.defaultView?.matchMedia(
        '(prefers-reduced-motion: reduce)',
      )
      if (preference?.matches) return () => undefined
      const value = motionValue(0)
      const paint = (progress: number) => {
        node.style.opacity = String(progress)
        node.style.transform = `translateY(${(1 - progress) * 8}px) scale(${0.96 + progress * 0.04})`
      }
      const settle = () => {
        node.style.removeProperty('opacity')
        node.style.removeProperty('transform')
      }
      paint(0)
      const unsubscribe = value.on('change', paint)
      const { type, duration, bounce } = spring.moderate
      const animation = animateSingleValue(value, 1, {
        type,
        duration,
        bounce,
        onComplete: settle,
      })
      const followMotion = () => {
        if (preference?.matches) {
          animation.stop()
          settle()
        }
      }
      preference?.addEventListener('change', followMotion)
      return () => {
        preference?.removeEventListener('change', followMotion)
        animation.stop()
        unsubscribe()
        value.destroy()
        settle()
      }
    }),
    (release) => Effect.sync(release),
  ).pipe(Effect.as(Component.noop)),
)

export interface ChatMessageProps<Msg, R = never> extends Presentation {
  readonly id: string
  readonly from: 'user' | 'assistant'
  readonly children?: View.Content<Msg, R> | string | null
  readonly time?: View.Content<Msg, R> | string | null
  readonly actions?: View.Content<Msg, R> | null
  readonly attachments?: View.Children<Msg, R>
  readonly animate?: boolean
  readonly className?: string
}

/** A caller owns transcript data and attachment resources. A stable parent key keeps existing entries mounted. */
export function ChatMessage<Msg, R = never>(h: Html.H<Msg>, props: ChatMessageProps<Msg, R>) {
  const { shape, size } = resolvePresentation(props)
  const user = props.from === 'user'
  const compact = size.variant === 'compact'
  const root = h.div
    .id(props.id)
    .attr('data-from', props.from)
    .class(
      cn(
        'group flex max-w-[80%] flex-col gap-1.5',
        user ? 'items-end self-end' : 'items-start self-start',
        props.className,
      ),
    )
    .style({ transformOrigin: user ? 'bottom right' : 'bottom left' })
  return (props.animate === false ? root : root.onMount(EnterMessage({}))).children(
    Boolean(props.attachments?.length) &&
      h.div
        .class(cn('flex flex-wrap gap-1.5', user ? 'justify-end' : 'justify-start'))
        .children(props.attachments),
    props.children != null &&
      props.children !== '' &&
      h.div
        .class(
          cn(
            'whitespace-pre-wrap break-words',
            compact ? 'py-1.5' : 'py-2',
            typeClass('subtitle', size.variant),
            user
              ? cn(
                  shape.bg,
                  compact ? 'px-3' : 'px-3.5',
                  'text-pretty bg-[color-mix(in_oklab,var(--accent),var(--background)_45%)] text-foreground',
                )
              : 'text-foreground',
          ),
        )
        .children(props.children),
    ((user && props.time != null) || props.actions != null) &&
      h.div
        .class(
          cn(
            'flex items-center gap-2 px-1 text-muted-foreground select-none',
            typeClass('caption', size.variant),
            'pointer-fine:opacity-0 pointer-fine:pointer-events-none transition-opacity duration-150 group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto motion-reduce:transition-none',
          ),
        )
        .children(
          user && props.time != null && h.span.class('tabular-nums').children(props.time),
          props.actions != null &&
            h.span.class('flex items-center gap-0.5').children(props.actions),
        ),
  )
}
