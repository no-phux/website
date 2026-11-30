/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'

const icons = {
  add: 'M12 5v14M5 12h14',
  filters: 'M3 4h18M6 9h12M9 14h6m-4 5h2',
  columns: 'M6 3v18m6-18v18m6-18v18M4 8h4m2 8h4m2-10h4',
  previous: 'M19 12H5m7 7-7-7 7-7',
  next: 'M5 12h14m-7-7 7 7-7 7',
  search: 'M21 21l-4.3-4.3m2.3-5.7a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
}
export function toolbarIcon<Msg>(h: Html.H<Msg>, icon: keyof typeof icons) {
  return h.svg
    .attrs({
      'aria-hidden': 'true',
      viewBox: '0 0 24 24',
      width: '16',
      height: '16',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
    })
    .children(h.path.attr('d', icons[icon]))
}
