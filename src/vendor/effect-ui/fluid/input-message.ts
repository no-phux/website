/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { UiSchema, type View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { FileDrop } from '@effect/ui-kit'
import { Schema } from 'effect'
import { Button } from './button.js'
import { resolvePresentation } from './card-presentation.js'
import { InitializeTextareaDefault } from './form-control.js'
import { fontWeights } from './lib/font-weight.js'
import { fieldTouchClass } from './lib/type-scale.js'
import { cn } from './lib/utils.js'
import { InputMessageEvents, InputMessageProps, inputMessageMode } from './input-message-domain.js'
import { InputMessageAttachments, InputMessageQueue } from './input-message-parts.js'
export { InitializeTextareaDefault } from './form-control.js'
export {
  InputMessageProps,
  InputMessageEvents,
  MessageFile,
  QueuedMessage,
} from './input-message-domain.js'

const Message = UiSchema.TaggedEnum({
  Edited: { value: Schema.String },
  Highlighted: { index: Schema.NullOr(Schema.Int) },
  Accepted: { value: Schema.String },
  KeepFocus: {},
  Submit: {},
  Stop: {},
  Forward: { event: InputMessageEvents },
  Focused: {},
  Blurred: {},
})
/** Draft, attachment retention/upload and asynchronous queue dispatch stay authoritative in the parent. */
export const InputMessage = Html.component({
  name: 'FluidInputMessage',
  props: InputMessageProps,
  model: Schema.Struct({ activeSuggestion: Schema.NullOr(Schema.Int) }),
  slots: ['left', 'right'],
  message: Message,
  events: InputMessageEvents,
  restore: false,
}).make({
  init: () => ({ activeSuggestion: null }),
  update: {
    Edited: ($, { value }) =>
      $.props.disabled
        ? $.model
        : $.evolve({ activeSuggestion: null }).emit(InputMessageEvents.ValueChanged({ value })),
    Highlighted: ($, { index }) =>
      $.props.disabled ? $.model : $.evolve({ activeSuggestion: index }),
    Accepted: ($, { value }) =>
      $.props.disabled
        ? $.model
        : $.evolve({ activeSuggestion: null }).emit(InputMessageEvents.ValueChanged({ value })),
    KeepFocus: ($) => $.model,
    Submit: ($) => {
      const p = $.props
      const text = p.value.trim()
      const files = p.files ?? []
      if (p.disabled || (!text && files.length === 0)) return $.model
      return $.emit(
        p.status === 'streaming' && p.supportsQueue
          ? InputMessageEvents.QueueRequested({ text, files })
          : InputMessageEvents.Sent({ text, files, queuedId: null }),
      )
    },
    Stop: ($) =>
      $.props.disabled || $.props.status !== 'streaming' || !$.props.supportsStop
        ? $.model
        : $.emit(InputMessageEvents.Stopped()),
    Forward: ($, { event }) => ($.props.disabled ? $.model : $.emit(event)),
    Focused: ($) => $.emit(InputMessageEvents.Focused()),
    Blurred: ($) => $.emit(InputMessageEvents.Blurred()),
  },
  view: (h, model) => {
    const p = h.props
    const { size, shape } = resolvePresentation(p)
    const compact = size.variant === 'compact'
    const mode = inputMessageMode(p)
    const suggestions = p.suggestions ?? []
    const suggestionsOpen = p.value === '' && suggestions.length > 0 && !p.disabled
    const active =
      suggestionsOpen &&
      model.activeSuggestion !== null &&
      suggestions[model.activeSuggestion] !== undefined
        ? model.activeSuggestion
        : null
    const suggestionListId = p.id + '-suggestions'
    const ghost = p.value === '' ? p.placeholderSuggestion : undefined
    const describedBy =
      [p.textareaDescribedBy, ghost ? p.id + '-suggestion-hint' : undefined]
        .filter(Boolean)
        .join(' ') || undefined
    const canSend = !p.disabled && (p.value.trim().length > 0 || Boolean(p.files?.length))
    const textClass = compact
      ? 'text-[length:var(--fs-subtitle-compact,13px)] leading-[var(--lh-subtitle-compact,18px)] px-1.5 py-1.5'
      : 'text-[length:var(--fs-subtitle,14px)] leading-[var(--lh-subtitle,20px)] px-2 py-2'
    const composer = (attach?: View.Content<typeof Message.Type>) =>
      h.div
        .id(p.id)
        .attrs({ 'data-im-composer': '', 'data-disabled': p.disabled ? '' : undefined })
        .class(
          cn(
            'flex min-w-0 w-full flex-col gap-1 p-2 transition-[box-shadow,color] duration-80 bg-surface-2 shadow-surface-2',
            shape.container,
            'focus-within:ring-1 focus-within:ring-foreground/20 motion-reduce:transition-none',
            p.disabled && 'opacity-50 pointer-events-none',
            p.className,
          ),
        )
        .children(
          InputMessageAttachments(h, {
            files: p.files ?? [],
            shape: shape.variant,
            disabled: p.disabled === true,
            onRemove: (id) =>
              Message.Forward({ event: InputMessageEvents.RemoveFileRequested({ id }) }),
          }),
          p.supportsQueue &&
            p.showQueue !== false &&
            InputMessageQueue(h, {
              items: p.queue ?? [],
              size: p.size ?? 'default',
              disabled: p.disabled === true,
              onAction: (event) => Message.Forward({ event }),
            }),
          h.div.class('relative min-w-0').children(
            h.textarea
              .id(`${p.id}-textarea`)
              .value(p.value)
              .prop('defaultValue', p.value)
              .onMount(InitializeTextareaDefault({ value: p.value }))
              .attrs({
                'data-im-textarea': '',
                rows: String(Math.max(1, p.minRows ?? 1)),
                placeholder: ghost ? '' : (p.placeholder ?? 'Ask me anything…'),
                'aria-label': p.textareaLabel ?? 'Message',
                'aria-describedby': describedBy,
                'aria-controls': suggestionsOpen ? suggestionListId : undefined,
                'aria-activedescendant':
                  active === null ? undefined : suggestionListId + '-' + active,
                'aria-autocomplete': suggestions.length ? 'list' : undefined,
              })
              .disabled(p.disabled === true)
              .class(
                cn(
                  'w-full resize-none rounded-none bg-transparent outline-none',
                  'text-foreground placeholder:text-muted-foreground',
                  textClass,
                  fieldTouchClass,
                  p.textareaClassName,
                ),
              )
              .style({ fontVariationSettings: fontWeights.normal })
              .on('input', ({ value }) => Message.Edited({ value }))
              .on('focus', Message.Focused())
              .on('blur', Message.Blurred())
              .on(
                'keydown',
                ({ key, shift, composing, alt, ctrl, meta }) => {
                  if (p.disabled || composing) return undefined
                  const plain = !shift && !alt && !ctrl && !meta
                  if (plain && suggestionsOpen) {
                    if (key === 'ArrowDown')
                      return Message.Highlighted({
                        index: active === null ? 0 : Math.min(active + 1, suggestions.length - 1),
                      })
                    if (active !== null) {
                      if (key === 'ArrowUp')
                        return Message.Highlighted({ index: active === 0 ? null : active - 1 })
                      if (key === 'Escape') return Message.Highlighted({ index: null })
                      const suggestion = suggestions[active]
                      if (key === 'Enter' && suggestion !== undefined)
                        return Message.Accepted({ value: suggestion })
                    }
                  }
                  if (key === 'Tab' && !shift && ghost) return Message.Accepted({ value: ghost })
                  return key === 'Enter' && !shift ? Message.Submit() : undefined
                },
                { preventDefault: true },
              ),
            ghost &&
              h.div
                .attr('aria-hidden', 'true')
                .class(
                  cn(
                    'pointer-events-none absolute inset-0 flex items-start justify-between gap-2 text-muted-foreground',
                    textClass,
                  ),
                )
                .children(
                  h.span.class('min-w-0 truncate').children(ghost),
                  h.kbd.class('shrink-0 rounded border border-border px-1 text-xs').children('Tab'),
                ),
            ghost &&
              h.span
                .id(p.id + '-suggestion-hint')
                .class('sr-only')
                .children('Suggested prompt: ' + ghost + '. Press Tab to fill the composer.'),
          ),
          h.div
            .class(
              cn(
                'flex items-center justify-between',
                compact
                  ? 'gap-1.5 [&_button]:h-6 [&_button.w-7]:w-6 [&_button]:text-[length:var(--fs-caption-compact,11px)] [&_button]:leading-[var(--lh-caption-compact,14px)]'
                  : 'gap-2',
              ),
            )
            .children(
              h.div
                .class('flex items-center gap-1.5 min-w-0')
                .children(attach, p.actionSlots && h.slots.left),
              h.div.class('flex items-center gap-1.5 shrink-0').children(
                p.actionSlots && h.slots.right,
                Button(h, {
                  buttonSize: 'icon-sm',
                  variant: 'primary',
                  shape: shape.variant,
                  disabled: mode === 'stop' ? p.disabled === true : !canSend,
                  ariaLabel:
                    mode === 'stop'
                      ? 'Stop'
                      : mode === 'queue'
                        ? 'Queue message'
                        : (p.sendLabel ?? 'Send'),
                  onPress: mode === 'stop' ? Message.Stop() : Message.Submit(),
                  children: [
                    mode === 'stop'
                      ? h.span
                          .attr('aria-hidden', 'true')
                          .class('block h-3 w-3 rounded-[3px] bg-current')
                      : h.svg
                          .class(compact ? 'block size-[15px]!' : 'block size-[19px]!')
                          .attrs({
                            viewBox: '0 0 24 24',
                            fill: 'none',
                            stroke: 'currentColor',
                            'stroke-width': '1.5',
                            'stroke-linecap': 'round',
                            'stroke-linejoin': 'round',
                            'aria-hidden': 'true',
                            width: compact ? '15' : '19',
                            height: compact ? '15' : '19',
                          })
                          .children(h.path.attr('d', 'M12 19V5m-7 7 7-7 7 7')),
                  ],
                }),
              ),
            ),
          suggestionsOpen &&
            h.div
              .id(suggestionListId)
              .attrs({ role: 'listbox', 'aria-label': 'Suggested prompts' })
              .class('-mx-2 -mt-1 mt-2 flex flex-col border-t border-border/60 px-1.5 pt-1.5')
              .children(
                suggestions.map((suggestion, index) =>
                  h.button
                    .key(String(index))
                    .id(suggestionListId + '-' + index)
                    .attrs({
                      type: 'button',
                      role: 'option',
                      tabindex: '-1',
                      'aria-selected': active === index ? 'true' : 'false',
                    })
                    .class(
                      cn(
                        'flex min-w-0 w-full items-center justify-between gap-2 px-2 py-2 text-left text-muted-foreground outline-none',
                        shape.item,
                        size.text,
                        active === index && 'bg-hover text-foreground',
                      ),
                    )
                    .on('mousedown', Message.KeepFocus(), { preventDefault: true })
                    .on('mouseenter', Message.Highlighted({ index }))
                    .on('click', Message.Accepted({ value: suggestion }))
                    .children(
                      h.span.class('min-w-0 truncate').children(suggestion),
                      h.span
                        .attr('aria-hidden', 'true')
                        .class('text-xs')
                        .children(
                          active === index ? '↵' : index === 0 && active === null ? '↓' : '',
                        ),
                    ),
                ),
              ),
          h.span
            .attr('role', 'status')
            .attr('aria-live', 'polite')
            .class('sr-only')
            .children(p.liveMessage ?? ''),
        )
    return p.supportsFiles
      ? FileDrop(h, {
          key: 'files',
          props: {
            accept: p.accept ?? ['image/png', 'image/jpeg', 'application/pdf'],
            multiple: p.multiple ?? true,
            disabled: p.disabled,
          },
          onEmit: {
            Picked: ({ files }) =>
              Message.Forward({ event: InputMessageEvents.FilesPicked({ files }) }),
            Rejected: ({ reason }) =>
              Message.Forward({ event: InputMessageEvents.FilesRejected({ reason }) }),
          },
          view: (parts) =>
            parts
              .root(h.div)
              .class(
                'group/im-drop data-drag-over:ring-1 data-drag-over:ring-[color:var(--fluid-accent,#6B97FF)]',
              )
              .children(
                composer(
                  parts
                    .trigger(h.button)
                    .attr('aria-label', 'Attach files')
                    .class(
                      cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-hover outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                        p.fileTrigger === 'focus-only' && 'sr-only focus-visible:not-sr-only',
                      ),
                    )
                    .children(
                      h.svg
                        .attrs({
                          width: '16',
                          height: '16',
                          viewBox: '0 0 24 24',
                          fill: 'none',
                          stroke: 'currentColor',
                          'stroke-width': '1.5',
                          'aria-hidden': 'true',
                        })
                        .children(
                          h.path.attr(
                            'd',
                            'm21 11-8 8a6 6 0 0 1-8-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8',
                          ),
                        ),
                    ),
                ),
              ),
        })
      : composer()
  },
})

/** Render parent-owned action markup through native slots. The marker keeps root-only SSR/probes slot-free. */
export function InputMessageWithActions<Msg, R = never>(
  h: Html.H<Msg>,
  options: View.Child.Options<InputMessageProps, typeof InputMessageEvents.Type, NoInfer<Msg>> & {
    readonly slots: { readonly left?: View.Input<Msg, R>; readonly right?: View.Input<Msg, R> }
  },
) {
  return InputMessage(h, { ...options, props: { ...options.props, actionSlots: true } })
}
