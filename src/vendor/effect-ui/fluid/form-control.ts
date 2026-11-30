/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema } from 'effect'
import type { ShapeVariant } from './lib/shape.js'
import type { SizeVariant } from './lib/size.js'

export interface FormControlProps<Msg> {
  readonly id: string
  readonly value: string
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly invalid?: boolean
  readonly required?: boolean
  readonly name?: string
  readonly placeholder?: string
  readonly ariaLabel?: string
  readonly describedBy?: string
  readonly size?: SizeVariant
  readonly shape?: ShapeVariant
  readonly className?: string
  readonly onUpdate?: (event: { readonly value: string }) => NoInfer<Msg> | undefined
}

export const formControlClasses =
  'w-full min-w-0 border border-border bg-transparent text-foreground outline-none transition-[background-color,border-color,border-radius] [transition-duration:80ms,80ms,180ms] ease-in-out motion-reduce:transition-none placeholder:text-muted-foreground hover:bg-hover aria-invalid:border-destructive/50 focus:border-foreground/40 aria-invalid:focus:border-foreground/40 focus:hover:bg-transparent disabled:opacity-50 disabled:pointer-events-none'

export const InitializeTextareaDefault = Mount.make(
  'FluidTextarea/InitializeDefault',
  { args: { value: Schema.String } },
  (node: HTMLTextAreaElement, { value }) =>
    Effect.sync(() => {
      if (node.defaultValue !== value) node.defaultValue = value
      return Component.noop
    }),
)
