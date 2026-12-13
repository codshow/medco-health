/**
 * Generates and downloads an RFC-5545 .ics calendar invite for a MedCo appointment.
 */
export function downloadAppointmentICS(booking) {
  if (!booking || !booking.date) return;
  const datePart = String(booking.date).replace(/-/g, '');
  const startStamp = `${datePart}T100000`;
  const endStamp = `${datePart}T103000`;
  const uid = `medco-${booking.id || Date.now()}@medco.health`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MedCo Health//Telehealth Appointment//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${datePart}T090000Z`,
    `DTSTART:${startStamp}`,
    `DTEND:${endStamp}`,
    `SUMMARY:MedCo Consultation - ${booking.selectedDoctor} (${booking.speciality})`,
    `DESCRIPTION:Patient: ${booking.patientName} | Mode: ${booking.visitMode} | Slot: ${booking.timeSlot}`,
    `LOCATION:${booking.visitMode === 'Video Telehealth' ? 'MedCo WebRTC Video Room' : 'MedCo Partner Clinic'}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `medco-appointment-${booking.date}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
