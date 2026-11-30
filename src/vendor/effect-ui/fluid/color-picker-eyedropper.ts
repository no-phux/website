/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */

type BrowserEyeDropper = {
  open(options: { readonly signal: AbortSignal }): Promise<{ readonly sRGBHex: string }>
}

export function mountEyeDropper(root: HTMLElement, pick: (hex: string) => void) {
  const view = root.ownerDocument.defaultView
  const browser: (Window & { readonly EyeDropper?: new () => BrowserEyeDropper }) | null = view
  const EyeDropper = browser?.isSecureContext === true ? browser.EyeDropper : undefined
  let active: AbortController | undefined

  const abort = () => {
    const current = active
    active = undefined
    current?.abort()
  }
  const open = (event: MouseEvent) => {
    if (EyeDropper === undefined || active !== undefined || event.defaultPrevented) return
    if (!(event.target instanceof Element)) return
    const trigger = event.target.closest<HTMLButtonElement>('[data-color-eyedropper]')
    if (trigger === null || trigger.disabled || !root.contains(trigger)) return
    const request = new AbortController()
    active = request
    try {
      void new EyeDropper().open({ signal: request.signal }).then(
        ({ sRGBHex }) => {
          if (active !== request) return
          active = undefined
          if (/^#[0-9a-f]{6}$/iu.test(sRGBHex)) pick(sRGBHex)
        },
        () => {
          if (active === request) active = undefined
        },
      )
    } catch {
      active = undefined
    }
  }
  if (EyeDropper !== undefined) root.addEventListener('click', open)

  return {
    supported: EyeDropper !== undefined,
    abort,
    destroy() {
      root.removeEventListener('click', open)
      abort()
    },
  }
}
