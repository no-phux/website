/* @license Derived from Fluid Functionalism f8014098. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { type Presentation, resolvePresentation } from './card-presentation.js'
import { InputCopy } from './input-copy.js'
import { cn } from './lib/utils.js'
import { ScrollArea } from './scroll-area.js'

export interface CodeBlockProps<Msg, R = never> extends Presentation {
  readonly id: string
  readonly code: string
  readonly language?: string
  readonly title?: View.Content<Msg, R> | string
  readonly filename?: string
  readonly children?: View.Children<Msg, R>
  readonly lineNumbers?: boolean
  readonly wrap?: boolean
  readonly maxHeight?: number
  readonly hideHeader?: boolean
  readonly showLineCount?: boolean
  readonly label?: string
  readonly className?: string
  readonly copyControl?: View.Content<Msg, R>
  readonly onCopied?: NoInfer<Msg>
  readonly onCopyFailed?: NoInfer<Msg>
}

/** The caller owns code and optional pre-highlighted nodes. The default action shares InputCopy's clipboard service. */
export function CodeBlock<Msg, R = never>(h: Html.H<Msg>, props: CodeBlockProps<Msg, R>) {
  const { size, shape } = resolvePresentation(props)
  const lines = props.code.replace(/\n$/, '').split('\n')
  const heading = props.title ?? props.filename ?? props.language ?? ''
  const label = props.label ?? props.filename ?? props.language ?? 'Code'
  const copy =
    props.copyControl ??
    InputCopy(h, {
      key: props.id + '-copy',
      props: {
        id: props.id + '-copy',
        value: props.code,
        accessibleLabel: 'Copy code',
        iconOnly: true,
        size: size.variant,
        shape: shape.variant,
      },
      onEmit: { Copied: () => props.onCopied, CopyFailed: () => props.onCopyFailed },
    })
  const content = h.div
    .class(
      cn(
        'w-max min-w-full font-mono px-[1em] py-[0.75em] [&_pre]:m-0 [&_pre]:bg-transparent! [&_pre]:p-0 [&_pre]:[font:inherit]',
        size.type.caption,
        !props.hideHeader && 'pt-0',
        props.hideHeader && 'pr-10',
        props.wrap && 'w-full',
        props.wrap ? '[&_pre]:whitespace-pre-wrap [&_pre]:break-words' : '[&_pre]:whitespace-pre',
      ),
    )
    .children(
      props.children ??
        h.pre.children(
          h.code.children(
            props.lineNumbers
              ? lines.map((line, index) =>
                  h.span
                    .attr('data-code-line', String(index + 1))
                    .class('flex')
                    .children(
                      h.span
                        .attr('aria-hidden', 'true')
                        .style({ width: `${String(lines.length).length}ch` })
                        .class(
                          'mr-4 shrink-0 select-none text-right tabular-nums text-muted-foreground',
                        )
                        .children(String(index + 1)),
                      h.span.class('min-w-0 flex-1').children(line || '\n'),
                    ),
                )
              : props.code,
          ),
        ),
    )
  return h.div
    .id(props.id)
    .attrs({
      'data-slot': 'code-block',
      'data-code-block': '',
      'data-language': props.language ?? 'plaintext',
    })
    .class(
      cn(
        'code-block relative w-full min-w-0 overflow-hidden bg-current/7 text-foreground',
        shape.bg,
        props.className,
      ),
    )
    .style({ '--code-max-height': props.maxHeight === undefined ? 'none' : props.maxHeight + 'px' })
    .children(
      props.hideHeader
        ? h.div.class('absolute right-1.5 top-1.5 z-10').children(copy)
        : h.div
            .class(
              cn(
                'flex items-center justify-between gap-2 pr-1.5 pl-[1em]',
                size.type.caption,
                size.variant === 'compact' ? 'h-8' : 'h-9',
              ),
            )
            .children(
              h.span
                .class('min-w-0 truncate text-muted-foreground code-block-filename')
                .children(heading),
              props.showLineCount &&
                h.span
                  .class('ml-auto whitespace-nowrap text-muted-foreground')
                  .children(`${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`),
              copy,
            ),
      h.div
        .attr('role', 'region')
        .attr('aria-label', label)
        .children(
          ScrollArea(h, {
            key: props.id + '-scroll',
            orientation: props.maxHeight === undefined ? 'horizontal' : 'both',
            shape: shape.variant,
            fade: true,
            viewportClassName: 'max-h-(--code-max-height)',
            children: [content],
          }),
        ),
    )
}
