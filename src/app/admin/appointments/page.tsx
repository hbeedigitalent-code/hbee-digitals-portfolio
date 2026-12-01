// Consultation appointments. middleware.ts guards /admin/*, and the data route verifies the admin again.

import AppointmentList from '@/components/admin/appointments/AppointmentList'

export default function AdminAppointmentsPage() {
  return <AppointmentList />
}
