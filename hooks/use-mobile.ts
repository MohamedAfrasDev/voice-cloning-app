import { useMediaQuery } from "./use-media-query"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  // null until the browser can answer, so the server render reports desktop.
  return !!useMediaQuery(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
}
