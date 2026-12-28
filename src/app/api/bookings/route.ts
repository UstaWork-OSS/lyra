import { createBooking } from '@/lib/server/bookings';
import { json, readJson, route } from '@/lib/server/http';
import { Input } from '@/lib/server/input';
import { limitAddress, limitEmail } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const input = new Input(await readJson(request));
  await limitAddress(request, 'book', { max: 20, seconds: 3600 });
  const booking = {
    serviceId: input.id('serviceId'),
    staffId: input.idOrAny('staffId'),
    startsAt: input.instant('startsAt'),
    name: input.text('name', { max: 80, min: 2 }),
    email: input.email('email'),
    phone: input.phone('phone'),
    note: input.optionalText('note', { max: 500, lines: true }),
    lang: input.oneOf('lang', ['en', 'tr'] as const),
  };
  input.check();
  await limitEmail(booking.email, 'book', { max: 10, seconds: 3600 });
  return json(await createBooking(booking), 201);
});
