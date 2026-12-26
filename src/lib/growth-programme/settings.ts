/**
 * 2027 Store Growth Programme: the ONE place its size and status are set.
 *
 * To close it, set applicationsOpen to false and deploy. The page then shows the closed message in place of the form and its
 * button, and POST /api/growth-programme-application refuses new applications. Nothing closes automatically: the owner decides
 * who is accepted and when the places are taken.
 */
export const GROWTH_PROGRAMME = {
  path: '/growth-programme',
  places: 10 as number,
  applicationsOpen: true as boolean,
} as const
