/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { resolvePresentation, type Presentation } from './card-presentation.js'
import { surfaceClasses } from './lib/surface-classes.js'
import { cn } from './lib/utils.js'

export interface ElevatedProps<Msg, R = never> extends Presentation {
  readonly offset: number
  readonly shadowLevel?: number
  readonly className?: string
  readonly children: (presentation: Required<Presentation>) => View.Children<Msg, R>
}

export function Elevated<Msg, R = never>(h: Html.H<Msg>, props: ElevatedProps<Msg, R>) {
  const base = resolvePresentation(props)
  const surface = Math.round(Math.max(1, Math.min(8, base.surface + props.offset)))
  return h.div
    .attr('data-slot', 'elevated')
    .class(cn(surfaceClasses(surface, props.shadowLevel), props.className))
    .children(props.children({ shape: base.shape.variant, size: base.size.variant, surface }))
}
