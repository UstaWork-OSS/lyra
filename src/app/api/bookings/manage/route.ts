import { getManagedBooking } from '@/lib/server/bookings';
import { json, route } from '@/lib/server/http';
import { managedCode } from '@/lib/server/manage-access';

export const dynamic = 'force-dynamic';

export const GET = route(async (request) => json(await getManagedBooking(managedCode(request))));
