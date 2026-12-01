// src/lib/notifications/admin-signal.ts
//
// The name of the Admin "something new arrived" channel, shared by the sender (server) and the listener (browser).
// The signal is deliberately EMPTY: it only tells a signed-in admin screen to re-read through the protected API.

export const ADMIN_SIGNAL_TOPIC = 'admin:notifications'
export const ADMIN_SIGNAL_EVENT = 'changed'
