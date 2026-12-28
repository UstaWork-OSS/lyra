/** The address of the booking page, with what was already chosen: /book?service=<id>&at=<instant>. */
export function bookingHref(serviceId?: string, startsAt?: string): string {
  const query = new URLSearchParams();
  if (serviceId) query.set('service', serviceId);
  if (serviceId && startsAt) query.set('at', startsAt);
  const text = query.toString();
  return text ? `/book?${text}` : '/book';
}
