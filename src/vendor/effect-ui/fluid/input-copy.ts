/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Command, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Schema } from 'effect'
import { Tooltip } from './tooltip.js'
import { resolvePresentation } from './card-presentation.js'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'

export const InputCopyProps = Schema.Struct({
  id: Schema.String,
  value: Schema.String,
  disabled: Schema.optionalKey(Schema.Boolean),
  variant: Schema.optionalKey(Schema.Literals(['icon', 'button'])),
  align: Schema.optionalKey(Schema.Literals(['right', 'left'])),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  shape: Schema.optionalKey(Schema.Literals(['pill', 'rounded', 'sharp'])),
  iconOnly: Schema.optionalKey(Schema.Boolean),
  accessibleLabel: Schema.optionalKey(Schema.String),
  label: Schema.optionalKey(Schema.String),
  className: Schema.optionalKey(Schema.String),
})
export interface InputCopyProps extends Schema.Schema.Type<typeof InputCopyProps> {}
export const InputCopyEvents = UiSchema.TaggedEnum({ Copied: {}, CopyFailed: {} })
const Message = UiSchema.TaggedEnum({
  Copy: {},
  Completed: { ok: Schema.Boolean, generation: Schema.Number },
  Expired: { generation: Schema.Number },
  TooltipOpened: {},
  TooltipClosed: {},
  PointerDown: {},
  Entered: {},
  Left: {},
})

/** Explicit clipboard authority; provide createInputCopyLayer once at the browser root. */
export class InputCopyWrite extends Command.Service<InputCopyWrite>()('FluidInputCopy/Write', {
  args: { value: Schema.String, generation: Schema.Number },
  success: Message,
  mode: 'switch',
}) {}
const Expire = Command.make(
  'FluidInputCopy/Expire',
  { args: { generation: Schema.Number }, mode: 'switch' },
  ({ generation }) => Effect.sleep('2 seconds').pipe(Effect.as(Message.Expired({ generation }))),
)

function copyViaExecCommand(document: Document, value: string) {
  const view = document.defaultView
  const focused = document.activeElement
  const input =
    view &&
    (focused instanceof view.HTMLInputElement || focused instanceof view.HTMLTextAreaElement)
      ? focused
      : undefined
  const selection = input && {
    start: input.selectionStart,
    end: input.selectionEnd,
    direction: input.selectionDirection,
  }
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.readOnly = true
  textarea.className = 'fixed opacity-0 text-[16px]'
  document.body.append(textarea)
  textarea.select()
  textarea.setSelectionRange(0, value.length)
  try {
    return document.execCommand?.('copy') === true
  } catch {
    return false
  } finally {
    textarea.remove()
    if (view && focused instanceof view.HTMLElement) focused.focus({ preventScroll: true })
    if (input && selection && selection.start !== null && selection.end !== null)
      input.setSelectionRange(selection.start, selection.end, selection.direction ?? undefined)
  }
}
export const createInputCopyLayer = (document: Document, navigator: Navigator) =>
  InputCopyWrite.toLayer(({ value, generation }) =>
    Effect.tryPromise(() => navigator.clipboard.writeText(value)).pipe(
      Effect.match({ onSuccess: () => true, onFailure: () => copyViaExecCommand(document, value) }),
      Effect.map((ok) => Message.Completed({ ok, generation })),
    ),
  )

/** A native child owns command lifetimes and feedback; value always belongs to its parent. */
export const InputCopy = Html.component({
  name: 'FluidInputCopy',
  props: InputCopyProps,
  model: Schema.Struct({
    status: Schema.Literals(['idle', 'copied', 'error']),
    generation: Schema.Number,
    tooltipOpen: Schema.Boolean,
    tooltipWasOpen: Schema.Boolean,
    suppressed: Schema.Boolean,
  }),
  message: Message,
  events: InputCopyEvents,
  restore: false,
}).make({
  init: () => ({
    status: 'idle',
    generation: 0,
    tooltipOpen: false,
    tooltipWasOpen: false,
    suppressed: false,
  }),
  update: {
    Copy: ($) =>
      $.props.disabled
        ? $.model
        : $.evolve({ generation: $.model.generation + 1 }).run(
            InputCopyWrite.make({ value: $.props.value, generation: $.model.generation + 1 }),
          ),
    Completed: ($, { ok, generation }) =>
      generation !== $.model.generation
        ? $.model
        : $.evolve({
            status: ok ? 'copied' : 'error',
            tooltipOpen: $.model.tooltipWasOpen,
            suppressed: !$.model.tooltipWasOpen,
          })
            .run(Expire.make({ generation }))
            .emit(ok ? InputCopyEvents.Copied() : InputCopyEvents.CopyFailed()),
    Expired: ($, { generation }) =>
      generation !== $.model.generation
        ? $.model
        : $.evolve({ status: 'idle', tooltipOpen: false, suppressed: true }),
    TooltipOpened: ($) => ($.model.suppressed ? $.model : $.evolve({ tooltipOpen: true })),
    TooltipClosed: ($) => $.evolve({ tooltipOpen: false }),
    PointerDown: ($) => $.evolve({ tooltipWasOpen: $.model.tooltipOpen }),
    Entered: ($) => $.evolve({ suppressed: false }),
    Left: ($) =>
      $.model.status === 'idle' ? $.model : $.evolve({ tooltipOpen: false, suppressed: true }),
  },
  view: (h, model) => {
    const p = h.props
    const { size, shape } = resolvePresentation(p)
    const buttonVariant = p.variant === 'button'
    const left = p.align === 'left'
    const rowPy = size.variant === 'compact' ? 'py-1' : 'py-2'
    const label = model.status === 'idle' ? 'Copy' : model.status === 'error' ? 'Failed' : 'Copied'
    const glyph = h.svg
      .attrs({
        width: '14',
        height: '14',
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
      })
      .children(
        model.status === 'idle'
          ? [
              h.rect.attrs({ x: '9', y: '9', width: '13', height: '13', rx: '2' }),
              h.path.attr('d', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'),
            ]
          : h.path.attr(
              'd',
              model.status === 'error' ? 'M9 9L15 15M15 9L9 15' : 'M6 12L10 16L18 8',
            ),
      )
    const action = h.span
      .class(
        cn(
          'shrink-0 transition-colors duration-80',
          p.iconOnly ? 'p-0' : `px-1.5 ${rowPy}`,
          'text-muted-foreground group-hover:text-foreground',
          buttonVariant && `flex items-center gap-1.5 ${size.text}`,
        ),
      )
      .style({ fontVariationSettings: fontWeights.normal })
      .children(
        h.span
          .class(
            cn(
              'flex items-center',
              buttonVariant ? 'gap-1.5' : 'justify-center',
              model.status === 'error' && 'text-destructive',
            ),
          )
          .children(
            glyph,
            buttonVariant &&
              h.span
                .class('select-none inline-grid text-left')
                .children(
                  h.span
                    .attr('aria-hidden', 'true')
                    .class('col-start-1 row-start-1 invisible')
                    .children('Copied'),
                  h.span.class('col-start-1 row-start-1').children(label),
                ),
          ),
      )
    const value = h.span
      .class(
        cn(
          'flex-1 min-w-0 text-left text-foreground font-mono select-none truncate',
          size.text,
          rowPy,
          left ? 'pl-1' : 'pl-0',
        ),
      )
      .style({ fontVariationSettings: fontWeights.normal })
      .children(
        h.mark
          .class(
            'bg-transparent text-foreground transition-colors duration-80 group-hover:bg-[color-mix(in_oklab,var(--fluid-accent,#6B97FF)_20%,transparent)] group-hover:text-foreground',
          )
          .children(p.value),
      )
    const button = h.button
      .id(`${p.id}-button`)
      .attrs({
        type: 'button',
        'aria-label':
          p.accessibleLabel ??
          (model.status === 'idle'
            ? p.label
              ? 'Copy'
              : 'Copy to clipboard'
            : model.status === 'error'
              ? 'Copy failed'
              : 'Copied'),
        'aria-labelledby': p.label ? `${p.id}-button ${p.id}-label` : undefined,
      })
      .disabled(p.disabled === true)
      .class(
        cn(
          'group flex items-center w-full cursor-pointer outline-none transition-[color,background-color,border-radius,box-shadow] duration-80',
          'focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
          p.iconOnly && 'size-6 justify-center',
          shape.input,
        ),
      )
      .on('pointerdown', Message.PointerDown())
      .on('keydown', ({ key }) =>
        key === 'Enter' || key === ' ' ? Message.PointerDown() : undefined,
      )
      .on('click', Message.Copy())
    const children = p.iconOnly ? [action] : left ? [action, value] : [value, action]
    return h.div
      .id(p.id)
      .class(
        cn('flex flex-col gap-0.5', p.disabled && 'opacity-50 pointer-events-none', p.className),
      )
      .on('mouseenter', Message.Entered())
      .on('mouseleave', Message.Left())
      .children(
        p.label &&
          h.span
            .id(`${p.id}-label`)
            .class(cn('text-muted-foreground', size.text, left ? 'pl-1' : 'pl-0'))
            .style({ fontVariationSettings: fontWeights.normal })
            .children(p.label),
        buttonVariant
          ? button.children(children)
          : Tooltip(h, {
              key: 'copy-tooltip',
              props: { open: model.tooltipOpen, disabled: p.disabled, delay: 500, sideOffset: 2 },
              shape: p.shape ?? 'rounded',
              label:
                model.status === 'idle'
                  ? 'Copy to clipboard'
                  : model.status === 'error'
                    ? 'Copy failed'
                    : 'Copied',
              onEmit: {
                RequestedOpen: () => Message.TooltipOpened(),
                RequestedClose: () => Message.TooltipClosed(),
              },
              trigger: (parts) => parts.trigger(button).children(children),
            }),
        h.span
          .attr('role', 'status')
          .attr('aria-live', 'polite')
          .class('sr-only')
          .children(
            model.status === 'idle' ? '' : model.status === 'error' ? 'Copy failed' : 'Copied',
          ),
      )
  },
})
