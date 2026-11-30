/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { shapeMap, nestedRadius } from './lib/shape.js'
import { sizeMap } from './lib/size.js'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'
import type { ColorPickerProps } from './color-picker-props.js'
import {
  colorFromValue,
  colorChannels,
  colorPickerNumbers,
  parsedColor,
  HUE_BACKGROUND,
  CHECKER_BG,
} from './color-picker-engine.js'

export function colorPickerParts<M>(
  h: Html.H<M>,
  props: ColorPickerProps,
  formatControl: View.Content<M>,
  showEyedropper: boolean,
) {
  const shape = shapeMap[props.shape ?? 'rounded']
  const size = sizeMap[props.size ?? 'default']
  const hsv = colorFromValue(props.value)
  const parsed = parsedColor(hsv)
  const format = props.format ?? 'hex'
  const radius = `${nestedRadius(shape.containerRadius, 12)}px`
  const solid = `rgb(${parsed.r}, ${parsed.g}, ${parsed.b})`
  const rail = (kind: 'hue' | 'alpha') => {
    const value = kind === 'hue' ? hsv.h : Math.round(hsv.a * 100)
    const fraction = kind === 'hue' ? hsv.h / 360 : hsv.a
    const label = kind === 'hue' ? 'Hue' : 'Alpha'
    return h.div
      .key(kind)
      .attr('data-slider-engine', 'compact')
      .attr('aria-disabled', String(props.disabled ?? false))
      .class(
        cn(
          'flex flex-col gap-0 w-full select-none touch-none overflow-visible',
          'flex-row items-center gap-2 mb-2',
          props.disabled && 'opacity-50',
        ),
      )
      .children(
        h.div
          .class('relative flex-1 overflow-visible')
          .style({ height: '36px', paddingTop: '0' })
          .children(
            h.div
              .class('absolute inset-0 opacity-0 pointer-events-none [&_*]:pointer-events-none')
              .style({ height: '20px' })
              .children(
                h.div.class('w-full h-full').children(
                  h.div.class('w-full h-full').children(h.div),
                  h.span.children(
                    h.input
                      .attrs({
                        type: 'range',
                        min: '0',
                        max: kind === 'hue' ? '360' : '100',
                        step: '1',
                        value: String(value),
                        role: 'slider',
                        'aria-label': label,
                        'aria-valuemin': '0',
                        'aria-valuemax': kind === 'hue' ? '360' : '100',
                        'aria-valuenow': String(value),
                        'aria-orientation': 'horizontal',
                        'aria-disabled': String(props.disabled ?? false),
                        'data-color-rail-input': kind,
                        tabindex: props.disabled ? '-1' : '0',
                        ...(props.disabled ? { disabled: '' } : {}),
                      })
                      .class('block outline-none')
                      .style({ width: '20px', height: '20px' }),
                  ),
                ),
              ),
            h.div
              .attr('data-color-control', kind)
              .attr('data-slider-track', '')
              .class('relative w-full cursor-ew-resize py-2')
              .style({ height: '36px' })
              .children(
                h.div
                  .attr('data-slider-hit', '')
                  .class('absolute cursor-ew-resize')
                  .style({ top: '0px', bottom: '0px', left: '-8px', right: '-8px' }),
                h.div
                  .attr('data-color-track', kind)
                  .class(
                    cn(
                      'absolute border border-border overflow-hidden',
                      shape.variant === 'sharp' ? 'rounded-none' : 'rounded-full',
                      'left-px right-px bg-transparent',
                    ),
                  )
                  .style(
                    kind === 'hue'
                      ? {
                          height: '18px',
                          top: '9px',
                          background: HUE_BACKGROUND,
                          borderColor: 'transparent',
                        }
                      : {
                          height: '18px',
                          top: '9px',
                          backgroundImage: `linear-gradient(to right, rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, 0) 0%, ${solid} 98%), ${CHECKER_BG.backgroundImage}`,
                          backgroundSize: '100% 100%, 8px 8px',
                          borderWidth: '0',
                        },
                  ),
                h.span
                  .attr('data-slider-thumb', '0')
                  .attr('data-color-thumb', kind)
                  .class('flex items-center justify-center pointer-events-none absolute z-10')
                  .style({
                    width: '20px',
                    height: '20px',
                    marginTop: '-10px',
                    top: '50%',
                    left: `calc(${fraction * 100}% - ${fraction * 20}px)`,
                  })
                  .children(
                    h.span
                      .attr('data-color-thumb-paint', kind)
                      .class(
                        cn('block', shape.variant === 'sharp' ? 'rounded-none' : 'rounded-full'),
                      )
                      .style({
                        width: '16px',
                        height: '16px',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                        backgroundColor: kind === 'hue' ? `hsl(${hsv.h}, 100%, 50%)` : solid,
                        border: '1px solid rgba(255,255,255,0.9)',
                      }),
                    h.span
                      .attr('data-color-rail-focus', kind)
                      .class(
                        cn(
                          'absolute border border-[color:var(--focus-ring,#6B97FF)] pointer-events-none',
                          shape.variant === 'sharp' ? 'rounded-none' : 'rounded-full',
                        ),
                      )
                      .style({ width: '24px', height: '24px', opacity: '0' }),
                  ),
              ),
          ),
      )
  }
  return [
    h.div
      .attrs({
        'data-color-square': '',
        'data-color-control': 'square',
        role: 'application',
        'aria-label': 'Saturation and brightness',
        'aria-describedby': `${props.id}-square-help`,
        'aria-disabled': String(props.disabled ?? false),
        tabindex: props.disabled ? '-1' : '0',
      })
      .class('relative w-full select-none touch-none cursor-none outline-none')
      .style({ height: '156px', borderRadius: radius, boxShadow: 'none' })
      .children(
        h.div
          .attr('data-color-square-background', '')
          .class('absolute inset-0 overflow-hidden')
          .style({
            borderRadius: radius,
            background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h}, 100%, 50%))`,
          }),
        h.div
          .attr('data-color-square-thumb', '')
          .class(
            cn(
              'absolute pointer-events-none',
              shape.variant === 'sharp' ? 'rounded-none' : 'rounded-full',
            ),
          )
          .style({
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            width: '18px',
            height: '18px',
            transform: 'translate(-50%, -50%)',
            border: '1px solid white',
            boxShadow: '0 0 0 1px rgba(0,0,0,1)',
            backgroundColor: solid,
          }),
        h.div
          .attr('data-color-square-hover', '')
          .attr('hidden', '')
          .class(
            cn(
              'absolute pointer-events-none',
              shape.variant === 'sharp' ? 'rounded-none' : 'rounded-full',
            ),
          )
          .style({
            width: '18px',
            height: '18px',
            transform: 'translate(-50%, -50%)',
            border: '2px solid rgba(255,255,255,0.55)',
            boxShadow: '0 0 0 1px rgba(0,0,0,0.2)',
          }),
      ),
    h.p
      .id(`${props.id}-square-help`)
      .class('sr-only')
      .children('Arrow keys adjust saturation and brightness. Shift uses larger steps.'),
    h.div.class('flex flex-col [&>*]:mb-0 [&>*+*]:-mt-px').children(rail('hue'), rail('alpha')),
    h.div.class('grid grid-cols-2 gap-2').children(
      formatControl,
      showEyedropper &&
        h.button
          .attrs({
            type: 'button',
            'aria-label': 'Pick color from screen',
            'data-color-eyedropper': '',
          })
          .disabled(props.disabled === true)
          .class(
            cn(
              'flex items-center justify-center text-muted-foreground bg-transparent hover:bg-hover hover:text-foreground active:bg-active transition-colors duration-80 outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] cursor-pointer disabled:opacity-50',
              size.control,
              size.px,
              shape.input,
            ),
          )
          .children(
            h.svg
              .attrs({
                width: String(size.icon),
                height: String(size.icon),
                viewBox: '0 0 24 24',
                fill: 'none',
                stroke: 'currentColor',
                'stroke-width': '1.5',
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
                'aria-hidden': 'true',
              })
              .children(
                h.path.attr(
                  'd',
                  'm10.5 6.5 7 7M2 22s4.5-.5 7-3L21 7a2.828 2.828 0 1 0-4-4L5 15c-2.5 2.5-3 7-3 7Z',
                ),
              ),
          ),
    ),
    h.div
      .attr('data-color-fields', '')
      .class(format === 'hex' ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-4 gap-1')
      .children(
        colorChannels(hsv, format, colorPickerNumbers(props.locale)).map((spec) => {
          const input = h.input
            .attrs({
              type: 'text',
              value: spec.value,
              'data-color-input': spec.channel,
              'data-color-draft': spec.value,
              'aria-label': spec.label,
              inputmode:
                spec.channel === 'hex'
                  ? 'text'
                  : spec.channel === 'C' || spec.channel === 'L'
                    ? 'decimal'
                    : 'numeric',
              autocomplete: 'off',
              autocorrect: 'off',
              spellcheck: 'false',
              ...(spec.channel === 'hex' ? {} : { 'aria-roledescription': 'Number field' }),
              ...(props.disabled ? { disabled: '' } : {}),
            })
            .class(
              cn(
                'flex-1 min-w-0 bg-transparent text-foreground outline-none tabular-nums',
                spec.channel !== 'hex' && 'text-center',
                size.field,
              ),
            )
            .style({ fontVariationSettings: fontWeights.normal })
          return h.div.key(spec.channel).children(
            h.div
              .attr('data-color-channel', spec.channel)
              .attr('data-editing', 'false')
              .class(
                cn(
                  'flex items-center bg-transparent hover:bg-hover active:bg-active transition-colors duration-80 focus-within:ring-1 focus-within:ring-[color:var(--focus-ring,#6B97FF)] select-none',
                  size.control,
                  shape.input,
                  spec.channel === 'hex' && 'px-2 pointer-coarse:px-1',
                ),
              )
              .children(
                spec.channel === 'hex'
                  ? [
                      h.span
                        .class(cn('text-muted-foreground mr-1 select-none', size.type.caption))
                        .children('#'),
                      input,
                    ]
                  : h.div
                      .class(
                        'flex flex-1 min-w-0 items-center self-stretch px-2 pointer-coarse:px-1',
                      )
                      .children(input),
              ),
          )
        }),
      ),
  ]
}
