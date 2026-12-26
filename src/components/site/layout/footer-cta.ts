/**
 * Pages that already close with their own booking section (or are the booking page). The footer's booking row is hidden on
 * them, so the button never appears twice in a row. Add a route here when its closing section gains a booking button.
 */
const HAS_OWN_BOOKING = ['/', '/book-a-call', '/contact', '/growth-review/received', '/pricing', '/services']

export function footerBookingHidden(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return HAS_OWN_BOOKING.some((route) => path === route || path.startsWith(route + '/'))
}
