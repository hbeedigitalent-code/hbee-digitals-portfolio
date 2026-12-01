// src/lib/appointments/api.ts
//
// SERVER-ONLY. Shared by the two Admin appointment routes.

import { NextResponse } from 'next/server'
import { queryFailure } from '@/lib/admin-api-auth'

if (typeof window !== 'undefined') {
  throw new Error('appointments/api.ts is server-only and must not be imported by client code')
}

/** "This table does not exist": the Phase 02 migration has not been applied to this database. */
const MISSING_TABLE = new Set(['42P01', 'PGRST205'])

export function appointmentReply(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export function appointmentFailure(context: string, error: unknown): NextResponse {
  if (MISSING_TABLE.has((error as { code?: string } | null)?.code ?? '')) {
    return appointmentReply({ error: 'Appointments are not set up in this database yet.', code: 'not_set_up' }, 503)
  }
  return queryFailure(context, error)
}
