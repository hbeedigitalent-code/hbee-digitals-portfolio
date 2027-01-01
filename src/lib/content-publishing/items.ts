// src/lib/content-publishing/items.ts
//
// SERVER-ONLY. Small shared helpers for the per-item routes.

import { fail, isUuid } from './http'
import type { GuardOk } from './guard'

/** States in which the database lets the package be edited (mirrors content_package_save). Media may be staged only then. */
export const EDITABLE_STATES = ['draft', 'awaiting_schedule', 'scheduled', 'failed_handoff', 'dead', 'cancelled']

/** Only these actions are exposed. The database decides which is legal in each state and records who did it. */
export const ALLOWED_ACTIONS = ['pause', 'resume', 'unschedule', 'cancel', 'archive', 'retry', 'manual_verify'] as const
export type ItemAction = (typeof ALLOWED_ACTIONS)[number]

export function idOrRefuse(params: { id?: string } | undefined): { id: string } | { response: Response } {
  const id = params?.id
  if (!isUuid(id)) return { response: fail(404, 'not_found', 'Content item not found.') }
  return { id: id.toLowerCase() }
}

/** True/false from the database approver check; null when the check itself failed (treated as "no"). */
export async function callerIsApprover(g: GuardOk): Promise<boolean> {
  const { data, error } = await g.rpc('content_is_approver', { p_actor: g.userId })
  return !error && data === true
}
