'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSignedOut } from '@/app/(studio)/schedule/use-signed-out';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { SelectField } from '@/components/SelectField';
import { useStudio } from '@/components/StudioProvider';
import { errorMessage } from '@/lib/api-client';
import type { AdminStaffResponse, LocalDate, StaffAvailabilityResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { hoursLines } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import styles from '../availability.module.css';
import { availabilityWords } from '../copy';
import { TimeOffCard } from './TimeOffCard';
import { WeekEditor } from './WeekEditor';

type Props = {
  today: LocalDate;
  isAdmin: boolean;
  /** The specialist of the signed-in person, if any. */
  ownStaffId: string | null;
  /** The specialist an administrator asked for in the address. */
  askedStaffId?: string;
};

/** Weekly hours and time off: one's own or, for an administrator, any specialist's. */
export function AvailabilityScreen({ today, isAdmin, ownStaffId, askedStaffId }: Props) {
  const { lang, words } = useLang();
  const studio = useStudio();
  const [chosen, setChosen] = useState(askedStaffId ?? ownStaffId);
  const [edited, setEdited] = useState(false);
  const [switchTo, setSwitchTo] = useState<string | null>(null);
  const t = availabilityWords[lang];

  const team = useApi<AdminStaffResponse>(isAdmin ? '/api/admin/staff' : null);
  const staff = team.data?.staff ?? [];
  const staffId = isAdmin ? ([chosen, ownStaffId].find((id) => staff.some((person) => person.id === id)) ?? staff[0]?.id) : ownStaffId;
  const availability = useApi<StaffAvailabilityResponse>(
    staffId ? `/api/staff/availability${isAdmin ? `?${new URLSearchParams({ staffId })}` : ''}` : null,
  );
  useSignedOut(team.error ?? availability.error);

  const open = studio.data ? hoursLines(studio.data.hours, lang, words.footer.closed).filter((line) => !line.closed) : [];

  function choose(id: string) {
    setEdited(false);
    setChosen(id);
  }

  function body() {
    if (!isAdmin && !ownStaffId) return <EmptyState title={t.noProfile} body={t.noProfileBody} />;
    if (team.data && staff.length === 0) {
      return (
        <EmptyState
          title={t.noStaff}
          body={t.noStaffBody}
          action={
            <Link className="btn btn-primary" href="/admin">
              {t.toAdmin}
            </Link>
          }
        />
      );
    }
    const failed = [team, availability, studio].find((part) => part.status === 'error');
    if (failed) return <ErrorState embedded title={t.failed} body={errorMessage(failed.error, lang)} onRetry={failed.reload} />;
    if (!availability.data || !studio.data) return <LoadingState />;
    const { data } = availability;
    return (
      <div className={styles.cols}>
        <WeekEditor
          key={data.staffId}
          availability={data}
          studioHours={studio.data.hours}
          forStaffId={isAdmin ? data.staffId : undefined}
          onEdited={setEdited}
        />
        <TimeOffCard
          key={`off-${data.staffId}`}
          timeOff={data.timeOff}
          today={today}
          forStaffId={isAdmin ? data.staffId : undefined}
          onChanged={availability.reload}
        />
      </div>
    );
  }

  return (
    <div className="stack stack-6">
      <header className="page-head">
        <div className="stack stack-2">
          <p className="eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          <p className="muted">
            {open.length > 0 ? `${fill(t.open, { hours: open.map(({ text }) => text).join(', ') })} ` : ''}
            {t.lead}
          </p>
        </div>
        {isAdmin && staff.length > 0 ? (
          <div className={styles.picker}>
            <SelectField
              label={t.specialist}
              name="staff"
              value={staffId ?? ''}
              onChange={({ target }) => (edited ? setSwitchTo(target.value) : choose(target.value))}
            >
              {staff.map(({ id, name, active }) => (
                <option key={id} value={id}>
                  {active ? name : fill(t.inactive, { name })}
                </option>
              ))}
            </SelectField>
          </div>
        ) : null}
      </header>
      {body()}
      {switchTo ? (
        <ConfirmDialog
          title={t.hours.leaveTitle}
          confirmLabel={t.hours.leave}
          onConfirm={async () => choose(switchTo)}
          onClose={() => setSwitchTo(null)}
        >
          <p>{fill(t.hours.leaveBody, { name: availability.data?.staffName ?? '' })}</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
