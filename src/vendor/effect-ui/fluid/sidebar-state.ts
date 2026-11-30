/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Schema } from 'effect'

export const sidebarDefaultBreakpoint = 768
export const sidebarMobileQuery = (breakpoint: number) => `(width < ${breakpoint}px)`

export const SidebarShellProps = Schema.Struct({
  id: Schema.String,
  defaultOpen: Schema.optionalKey(Schema.Boolean),
  width: Schema.optionalKey(Schema.Finite),
  side: Schema.optionalKey(Schema.Literals(['left', 'right'])),
  variant: Schema.optionalKey(Schema.Literals(['sidebar', 'floating', 'inset'])),
  peek: Schema.optionalKey(Schema.Literals(['hover', 'click', 'none'])),
  persist: Schema.optionalKey(Schema.Boolean),
  shortcut: Schema.optionalKey(Schema.NullOr(Schema.String)),
  mobileBreakpoint: Schema.optionalKey(Schema.Finite),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
})
export const SidebarShellMessage = UiSchema.TaggedEnum({
  Toggle: {},
  Close: {},
  Mobile: { mobile: Schema.Boolean },
  Peek: { open: Schema.Boolean },
  Resized: { width: Schema.Finite, open: Schema.Boolean, resizing: Schema.Boolean },
  CompletedDragFlip: { generation: Schema.Natural },
  Restore: { open: Schema.Boolean },
  Ignore: {},
})
export const SidebarShellModel = Schema.Struct({
  open: Schema.Boolean,
  mobile: Schema.Boolean,
  mobileOpen: Schema.Boolean,
  peeking: Schema.Boolean,
  width: Schema.Finite,
  resizing: Schema.Boolean,
  dragFlip: Schema.Natural,
  dragGeneration: Schema.Natural,
})
