// One consultation appointment. Notifications and the team email link here.

import AppointmentDetail from '@/components/admin/appointments/AppointmentDetail'

export default function AdminAppointmentPage({ params }: { params: { id: string } }) {
  return <AppointmentDetail key={params.id} id={params.id} />
}
