import { cancelBooking } from '@/lib/server/bookings';
import { json, route } from '@/lib/server/http';
import { managedCodeForChange } from '@/lib/server/manage-access';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => json(await cancelBooking(await managedCodeForChange(request))));
