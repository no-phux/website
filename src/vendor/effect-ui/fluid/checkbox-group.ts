/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { Checkbox } from './checkbox.js'
import { ObserveCheckboxGroupNavigation } from './checkbox-group-navigation.js'
import { resolvePresentation } from './card-presentation.js'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { fontWeights } from './lib/font-weight.js'
import type { ShapeVariant } from './lib/shape.js'
import type { SizeVariant } from './lib/size.js'
import { cn } from './lib/utils.js'
export interface CheckboxGroupItem {
  readonly value: string
  readonly label: string
  readonly disabled?: boolean
  readonly indeterminate?: boolean
}
export interface CheckboxGroupProps<Msg> {
  readonly key: string
  readonly id: string
  readonly label: string
  readonly value: ReadonlyArray<string>
  readonly items: ReadonlyArray<CheckboxGroupItem>
  readonly onChangeRequested: (value: ReadonlyArray<string>) => NoInfer<Msg>
  readonly name?: string
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly invalid?: boolean
  readonly describedBy?: string
  readonly form?: string
  readonly size?: SizeVariant
  readonly shape?: ShapeVariant
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly className?: string
}
const gridRow = (index: number) => String(index + 1)

function selectionRuns(selected: ReadonlySet<string>, items: readonly CheckboxGroupItem[]) {
  const runs: Array<{ key: string; start: number; end: number }> = []
  for (const [index, item] of items.entries()) {
    if (!selected.has(item.value)) continue
    const last = runs.at(-1)
    if (last?.end === index - 1) last.end = index
    else runs.push({ key: item.value, start: index, end: index })
  }
  return runs
}

/** Native checkboxes retain individual form semantics; selection stays in the caller. */
export function CheckboxGroup<Msg>(h: Html.H<Msg>, props: CheckboxGroupProps<Msg>) {
  const { size, shape } = resolvePresentation(props)
  const reducedMotion = props.reducedMotion ?? 'user'
  const selected = new Set(props.value)
  return h.fieldset
    .key(props.key)
    .id(props.id)
    .attrs({
      'aria-label': props.label,
      'aria-describedby': props.describedBy,
      'aria-invalid': props.invalid ? 'true' : undefined,
      'data-slot': 'fluid-checkbox-group',
      form: props.form,
    })
    .disabled(props.disabled === true)
    .onMount(ObserveCheckboxGroupNavigation({}))
    .class(cn('m-0 w-72 max-w-full min-w-0 border-0 p-0 select-none', props.className))
    .children(
      h.div
        .attr('data-fluid-hover-root', '')
        .class('relative isolate grid grid-cols-[minmax(0,1fr)] gap-0.5')
        .onMount(ObserveFluidHover({ reducedMotion, nearest: 'y' }))
        .children(
          selectionRuns(selected, props.items).map(({ key, start, end }) =>
            h.span
              .key('selection:' + key)
              .attrs({ 'aria-hidden': 'true', 'data-slot': 'checkbox-selection' })
              .class(cn('pointer-events-none col-start-1 bg-active', shape.mergedBg))
              .style({ gridRow: gridRow(start) + ' / ' + gridRow(end + 1) }),
          ),
          h.span
            .attrs({ 'aria-hidden': 'true', 'data-slot': 'fluid-hover-highlight' })
            .class(cn(fluidHoverClasses, shape.bg)),
          props.items.map((item, index) => {
            const checked = selected.has(item.value)
            const disabled = props.disabled === true || item.disabled === true
            return h.div
              .key('item:' + item.value)
              .attrs({
                'data-fluid-hover-index': item.value,
                'aria-disabled': disabled ? 'true' : undefined,
              })
              .class(
                cn(
                  'group/checkbox-item relative z-10 col-start-1 min-w-0 data-fluid-hover-active:text-foreground',
                  'after:pointer-events-none after:absolute after:-inset-0.5 after:border after:border-[color:var(--focus-ring,#6B97FF)] after:opacity-0 has-focus-visible:after:opacity-100',
                  {
                    sharp: 'after:rounded-[3px]',
                    rounded: 'after:rounded-[10px]',
                    pill: 'after:rounded-[22px]',
                  }[shape.variant],
                  checked ? 'text-foreground' : 'text-muted-foreground',
                ),
              )
              .style({
                gridRow: gridRow(index),
                fontVariationSettings: checked ? fontWeights.semibold : fontWeights.normal,
              })
              .children(
                Checkbox(h, {
                  key: item.value,
                  props: {
                    id: `${props.id}-${encodeURIComponent(item.value)}`,
                    label: item.label,
                    checked,
                    indeterminate: item.indeterminate ?? false,
                    disabled,
                    readOnly: props.readOnly ?? false,
                    invalid: props.invalid ?? false,
                    ...(props.describedBy === undefined ? {} : { describedBy: props.describedBy }),
                    ...(props.name === undefined ? {} : { name: props.name }),
                    value: item.value,
                    ...(props.form === undefined ? {} : { form: props.form }),
                    size: size.variant,
                    shape: shape.variant,
                    reducedMotion,
                    className: cn(
                      'flex w-full [&_[data-slot=checkbox]]:focus-visible:ring-0',
                      'group-data-fluid-hover-active/checkbox-item:[&_[data-slot=checkbox]:not([data-checked]):not([data-indeterminate]):not([aria-invalid=true])]:border-foreground/40',
                      size.variant === 'compact' ? 'min-h-7 py-2' : 'min-h-9 py-3',
                      size.px,
                    ),
                  },
                  onEmit: {
                    ChangeRequested: ({ checked }) =>
                      props.onChangeRequested(
                        checked
                          ? [...new Set([...props.value, item.value])]
                          : props.value.filter((value) => value !== item.value),
                      ),
                  },
                }),
              )
          }),
        ),
    )
}
