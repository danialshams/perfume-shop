export const FERTINI_TOUCH_MENU = "(max-width: 1440px) and (hover: none) and (pointer: coarse)";

export function classifyMenuDrag(dx: number, dy: number, open: boolean) {
  const x = Math.abs(dx), y = Math.abs(dy);
  if (Math.max(x, y) < 10) return "pending";
  if (y > x * .75 || (open ? dx <= 0 : dx >= 0)) return "ignore";
  return "drag";
}

export function menuProgress(dx: number, width: number, open: boolean) {
  return Math.max(0, Math.min(1, (open ? 1 : 0) - dx / Math.max(1, width)));
}

export function settleMenuDrag(dx: number, width: number, elapsed: number, open: boolean) {
  const distance = open ? dx : -dx;
  const deliberate = distance >= Math.min(126, width * .32);
  const flick = distance >= 36 && distance / Math.max(1, elapsed) >= .53;
  return deliberate || flick ? !open : open;
}
