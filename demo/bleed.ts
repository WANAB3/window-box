/** Of iPhones held upright, by the height of their screen in points. */
const STATUS_BARS: Readonly<Record<number, number>> = { 844: 47, 926: 47, 852: 59, 932: 59, 874: 62, 956: 62, 912: 68 };
const TALLEST_STATUS_BAR = 68;
// Before that the status bar was no part of what the page is painted on.
const FIRST_SAFARI = 26;
const KEYBOARD_PX = 100;

export type Surroundings = { userAgent: string; standalone: boolean; portrait: boolean; screenHeight: number };

/** How far the page has to reach above its viewport to be seen behind the status bar. 0 where it need not or cannot. */
export function statusBarBehind({ userAgent, standalone, portrait, screenHeight }: Surroundings): number {
  // Only Safari itself tells its version so. From the home screen the page has all of the screen anyway.
  const safari = /iPhone/.test(userAgent) && userAgent.match(/Version\/(\d+)/);
  if (!safari || Number(safari[1]) < FIRST_SAFARI || standalone || !portrait) return 0;
  return STATUS_BARS[screenHeight] ?? TALLEST_STATUS_BAR;
}

/**
 * Lets the window reach behind the bars of Safari on an iPhone. Safari cuts what is fixed off at the status bar and tells
 * no inset there, but paints the document that is scrolled under it. So the document is as high as the screen and stays
 * scrolled by the status bar; style.css has the rest under `.bleeds`.
 */
export function bleedBehindBars(root: HTMLElement): void {
  const upright = matchMedia('(orientation: portrait)'), standalone = matchMedia('(display-mode: standalone)');
  const pin = () => {
    const screenHeight = Math.max(screen.width, screen.height);
    const top = statusBarBehind({ userAgent: navigator.userAgent, standalone: standalone.matches, portrait: upright.matches, screenHeight });
    root.classList.toggle('bleeds', top > 0);
    root.style.setProperty('--screen-height', `${screenHeight}px`);
    root.style.setProperty('--status-bar', `${top}px`);
    // Safari scrolls to the field that is typed in.
    const typing = (visualViewport?.height ?? innerHeight) < innerHeight - KEYBOARD_PX;
    if (!typing && scrollY !== top) scrollTo(0, top);
  };
  history.scrollRestoration = 'manual';
  for (const type of ['scroll', 'resize', 'pageshow']) addEventListener(type, pin);
  visualViewport?.addEventListener('resize', pin);
  upright.addEventListener('change', pin);
  pin();
}
