/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Mount } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Queue, Schema, Stream } from 'effect'
import {
  ColorPickerProps,
  ColorPickerFact,
  ColorPickerEvents,
  ColorPickerFormat,
} from './color-picker-props.js'
import { mountColorPicker } from './color-picker-resource.js'
import { colorPickerSwatches } from './color-picker-swatches.js'
import { Select } from './select.js'
import { colorPickerParts } from './color-picker-view.js'
import { shapeMap } from './lib/shape.js'
import { cn } from './lib/utils.js'
export {
  ColorPickerProps,
  ColorPickerEvents,
  ColorPickerFormat,
  ColorSwatchItem,
} from './color-picker-props.js'
export { parseColor, buildParsed } from './color-picker-math.js'

const Observe = Mount.makeStream(
  'FluidColorPicker/Controls',
  {
    args: {
      configuration: ColorPickerProps,
      formatRequest: Schema.NullOr(ColorPickerFormat),
      formatRevision: Schema.Int,
    },
  },
  (root: HTMLElement, initial, changes) =>
    Stream.callback<ColorPickerFact>((queue) =>
      Effect.gen(function* () {
        let appliedRevision = initial.formatRevision
        const host = yield* Effect.acquireRelease(
          Effect.sync(() =>
            mountColorPicker(root, initial.configuration, (fact) => {
              Queue.offerUnsafe(queue, fact)
            }),
          ),
          (value) => Effect.sync(() => value.destroy()),
        )
        yield* Effect.forkScoped(
          Stream.runForEach(changes, ({ configuration, formatRequest, formatRevision }) =>
            Effect.sync(() => {
              host.update(configuration)
              if (formatRequest !== null && formatRevision !== appliedRevision) {
                appliedRevision = formatRevision
                host.requestFormat(formatRequest)
              }
              if (configuration.disabled) Queue.offerUnsafe(queue, ColorPickerFact.CloseFormat())
            }),
          ),
        )
      }),
    ),
)
export const ColorPicker = Html.component({
  name: 'FluidColorPicker',
  props: ColorPickerProps,
  model: Schema.Struct({
    swatchTooltip: Schema.NullOr(Schema.Int),
    formatOpen: Schema.Boolean,
    initialValue: Schema.String,
    formatRequest: Schema.NullOr(ColorPickerFormat),
    formatRevision: Schema.Int,
    eyeDropperSupported: Schema.Boolean,
  }),
  message: ColorPickerFact,
  events: ColorPickerEvents,
  restore: false,
}).make({
  init: ($) => ({
    swatchTooltip: null,
    formatOpen: false,
    initialValue: $.props.value,
    formatRequest: null,
    formatRevision: 0,
    eyeDropperSupported: false,
  }),
  update: {
    SwatchTooltip: ($, { index }) => $.evolve({ swatchTooltip: index }),
    SelectFormat: ($, { format }) =>
      $.props.disabled
        ? $.model
        : $.evolve({
            formatOpen: false,
            formatRequest: format,
            formatRevision: $.model.formatRevision + 1,
          }),
    OpenFormat: ($) => ($.props.disabled ? $.model : $.evolve({ formatOpen: true })),
    CloseFormat: ($) => $.evolve({ formatOpen: false }),
    EyeDropperAvailability: ($, { supported }) => $.evolve({ eyeDropperSupported: supported }),
    Changed: ($, { value, hex }) =>
      $.props.disabled ? $.model : $.emit(ColorPickerEvents.ChangeRequested({ value, hex })),
    Committed: ($, { value, hex }) =>
      $.props.disabled ? $.model : $.emit(ColorPickerEvents.Committed({ value, hex })),
    FormatRequested: ($, { format, value, hex }) =>
      $.props.disabled
        ? $.model
        : $.evolve({ formatOpen: false }).emit(
            ColorPickerEvents.FormatChangeRequested({ format }),
            ColorPickerEvents.ChangeRequested({ value, hex }),
          ),
  },
  view: (h, model) =>
    h.div
      .key(h.props.id)
      .id(h.props.id)
      .attrs({
        'data-slot': 'color-picker',
        'data-reduced-motion': h.props.reducedMotion ?? 'user',
        role: 'group',
        'aria-label': h.props.label ?? 'Color picker',
        'aria-disabled': String(h.props.disabled ?? false),
      })
      .class(
        cn(
          'flex flex-col gap-2 p-3',
          'bg-surface-3 shadow-surface-1',
          shapeMap[h.props.shape ?? 'rounded'].container,
          h.props.disabled && 'opacity-50',
          h.props.className,
        ),
      )
      .style({ width: '280px' })
      .onMount(
        Observe({
          configuration: h.props,
          formatRequest: model.formatRequest,
          formatRevision: model.formatRevision,
        }),
      )
      .children(
        colorPickerParts(
          h,
          { ...h.props, value: model.initialValue },
          Select(h, {
            key: 'format',
            ariaLabel: 'Color format',
            variant: 'borderless',
            shape: h.props.shape ?? 'rounded',
            size: h.props.size ?? 'default',
            reducedMotion: h.props.reducedMotion ?? 'user',
            triggerClassName: cn(
              'min-w-0 w-full border-0 text-muted-foreground data-popup-open:text-foreground [&_svg]:size-3.5 [&_svg]:stroke-[1.5] data-popup-open:[&_svg]:rotate-180',
              h.props.reducedMotion !== 'always' &&
                '[&_svg]:transition-transform [&_svg]:duration-150',
              h.props.reducedMotion !== 'never' && 'motion-reduce:[&_svg]:transition-none',
            ),
            props: {
              id: `${h.props.id}-format`,
              open: model.formatOpen,
              value: h.props.format ?? 'hex',
              disabled: h.props.disabled,
              items: [
                { value: 'hex', label: 'HEX' },
                { value: 'rgb', label: 'RGB' },
                { value: 'hsl', label: 'HSL' },
                { value: 'oklch', label: 'OKLCH' },
              ],
            },
            onEmit: {
              Settled: () => undefined,
              RequestedOpen: () => ColorPickerFact.OpenFormat(),
              RequestedClose: () => ColorPickerFact.CloseFormat(),
              Picked: ({ value }) =>
                Schema.is(ColorPickerFormat)(value)
                  ? ColorPickerFact.SelectFormat({ format: value })
                  : ColorPickerFact.CloseFormat(),
            },
          }),
          model.eyeDropperSupported && !h.props.hideEyedropper,
        ),
        colorPickerSwatches(h, h.props, model.swatchTooltip, (index) =>
          ColorPickerFact.SwatchTooltip({ index }),
        ),
      ),
})
