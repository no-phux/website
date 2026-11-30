/* @license Derived from Fluid Functionalism cc276ca0. MIT. See NOTICE. */
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import { sizeMap, type SizeVariant } from './lib/size.js'

/** Presentation is explicit at the native component boundary. */
export interface Presentation {
  readonly shape?: ShapeVariant
  readonly size?: SizeVariant
  readonly surface?: number
}
export const resolvePresentation = (props: Presentation) => ({
  shape: shapeMap[props.shape ?? 'rounded'],
  size: sizeMap[props.size ?? 'default'],
  surface: props.surface ?? 1,
})
