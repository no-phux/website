/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import {
  Banner,
  BannerAction,
  BannerActions,
  BannerDescription,
  BannerTitle,
  type BannerOptions,
} from './banner.js'
import { typeClass } from './lib/type-scale.js'

export type ConfirmationState = 'requested' | 'approved' | 'denied'

export interface ConfirmationOptions<Msg, R = never> extends Omit<
  BannerOptions<Msg, R>,
  'children' | 'role' | 'described' | 'labelledBy' | 'describedBy' | 'props'
> {
  readonly id: string
  readonly title: View.Children<Msg, R>
  readonly description?: View.Children<Msg, R>
  readonly state?: ConfirmationState
  readonly onApprove: NoInfer<Msg>
  readonly onDeny: NoInfer<Msg>
  readonly approveLabel?: string
  readonly denyLabel?: string
  readonly approvedLabel?: string
  readonly deniedLabel?: string
  readonly props?: Omit<BannerOptions<Msg, R>['props'], 'open'>
}

export function Confirmation<Msg, R = never>(h: Html.H<Msg>, options: ConfirmationOptions<Msg, R>) {
  const state = options.state ?? 'requested'
  const shape = options.shape ?? 'rounded'
  const size = options.size ?? 'default'
  const titleId = options.id + '-title'
  const descriptionId = options.id + '-description'
  return Banner(h, {
    ...options,
    props: { open: true, ...options.props },
    role: 'group',
    described: options.description !== undefined,
    labelledBy: titleId,
    ...(options.description === undefined ? {} : { describedBy: descriptionId }),
    children: [
      BannerTitle(h, { size, id: titleId, children: options.title }),
      options.description &&
        BannerDescription(h, { size, id: descriptionId, children: options.description }),
      BannerActions(h, {
        size,
        className: 'min-h-7',
        children:
          state === 'requested'
            ? [
                BannerAction(h, {
                  shape,
                  variant: 'primary',
                  children: [options.approveLabel ?? 'Approve'],
                  onPress: options.onApprove,
                }),
                BannerAction(h, {
                  shape,
                  variant: 'ghost',
                  children: [options.denyLabel ?? 'Deny'],
                  onPress: options.onDeny,
                }),
              ]
            : [
                h.span
                  .attr('role', 'status')
                  .class(
                    'flex h-7 items-center gap-1.5 text-foreground ' +
                      typeClass('body', size ?? 'default'),
                  )
                  .children(
                    h.svg
                      .attrs({
                        viewBox: '0 0 24 24',
                        width: '14',
                        height: '14',
                        fill: 'none',
                        stroke: 'currentColor',
                        'stroke-width': '1.5',
                        'aria-hidden': 'true',
                      })
                      .children(
                        h.path.attr(
                          'd',
                          state === 'approved' ? 'm5 12 5 5L20 7' : 'M18 6 6 18M6 6l12 12',
                        ),
                      ),
                    state === 'approved'
                      ? (options.approvedLabel ?? 'Approved')
                      : (options.deniedLabel ?? 'Denied'),
                  ),
              ],
      }),
    ],
  })
}
