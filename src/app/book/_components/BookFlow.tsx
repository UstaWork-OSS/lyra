'use client';

import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/components/LangProvider';
import { api, ApiFailure, failureCode, type FailureFields } from '@/lib/api-client';
import type { CreateBookingRequest, CreateBookingResponse, Instant, LocalDate, StudioResponse } from '@/lib/contract';
import { fill } from '@/lib/copy';
import { formatMoney, localDate } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { bookWords } from '../copy';
import { checkDetails, DETAIL_NAMES, NO_DETAILS, type Details } from '../details';
import { visitTime } from '../visit-time';
import { BookRows, type Row } from './BookRows';
import { BookSteps, type Step } from './BookSteps';
import { Confirmation } from './Confirmation';
import { DetailsStep } from './DetailsStep';
import { ReviewStep } from './ReviewStep';
import { ServiceStep } from './ServiceStep';
import { SpecialistStep } from './SpecialistStep';
import { TimeStep } from './TimeStep';

type Props = { studio: StudioResponse; initialServiceId?: string; initialStart?: string };

/** Holds what the client chose while they go through the steps, and sends the booking. */
export function BookFlow({ studio, initialServiceId, initialStart }: Props) {
  const { lang, words } = useLang();
  const t = bookWords[lang];
  const known = studio.services.some((service) => service.id === initialServiceId);
  const start = known && initialStart && !Number.isNaN(Date.parse(initialStart)) ? initialStart : null;

  const [step, setStep] = useState<Step>(start ? 'time' : known ? 'specialist' : 'service');
  const [serviceId, setServiceId] = useState<string | null>(known && initialServiceId ? initialServiceId : null);
  const [staffId, setStaffId] = useState('any');
  const [date, setDate] = useState<LocalDate | null>(start ? localDate(start) : null);
  const [startsAt, setStartsAt] = useState<Instant | null>(start);
  const [details, setDetails] = useState<Details>(NO_DETAILS);
  const [problems, setProblems] = useState<FailureFields>({});
  const [refusal, setRefusal] = useState<unknown>(null);
  const [done, setDone] = useState<CreateBookingResponse | null>(null);
  const booking = useAction((body: CreateBookingRequest) => api<CreateBookingResponse>('/api/bookings', { method: 'POST', body }));

  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    panel.current?.querySelector('h2')?.focus();
  }, [step, done]);

  function go(next: Step) {
    moved.current = true;
    booking.clearError();
    setStep(next);
  }

  const service = studio.services.find(({ id }) => id === serviceId);
  const offering = studio.specialists.filter((person) => serviceId !== null && person.serviceIds.includes(serviceId));
  const specialist = offering.find(({ id }) => id === staffId);

  function chooseService(id: string) {
    if (id === serviceId) return;
    setServiceId(id);
    setStartsAt(null);
    if (!studio.specialists.some((person) => person.id === staffId && person.serviceIds.includes(id))) setStaffId('any');
  }

  function chooseStaff(id: string) {
    if (id === staffId) return;
    setStaffId(id);
    setStartsAt(null);
  }

  function chooseTime(day: LocalDate, instant: Instant | null) {
    setDate(day);
    setStartsAt(instant);
    setRefusal(null);
  }

  function submitDetails(): FailureFields {
    const found = checkDetails(details);
    setProblems(found);
    setRefusal(null);
    if (Object.keys(found).length === 0) go('review');
    return found;
  }

  async function confirm() {
    if (!service || !startsAt) return;
    const note = details.note.trim();
    const result = await booking.run({
      serviceId: service.id,
      staffId,
      startsAt,
      name: details.name.trim(),
      email: details.email.trim(),
      phone: details.phone.trim(),
      ...(note ? { note } : {}),
      lang,
    });
    if (!result) return;
    if (result.ok) {
      moved.current = true;
      setDone(result.data);
      return;
    }
    const { error } = result;
    if (['slot_taken', 'slot_unavailable'].includes(failureCode(error))) {
      // The time step loads the free times again; the details stay.
      setStartsAt(null);
      setRefusal(error);
      go('time');
    } else if (error instanceof ApiFailure && DETAIL_NAMES.some((name) => error.fields[name])) {
      setProblems(error.fields);
      setRefusal(error);
      go('details');
    }
  }

  function startAgain() {
    setDone(null);
    setServiceId(null);
    setStaffId('any');
    setDate(null);
    setStartsAt(null);
    setDetails({ ...details, note: '' });
    go('service');
  }

  if (done) {
    return (
      <div ref={panel}>
        <Confirmation result={done} email={details.email.trim()} onAnother={startAgain} />
      </div>
    );
  }

  const rows: Row[] = service
    ? [
        { label: t.rowService, value: service.name[lang] },
        { label: t.rowSpecialist, value: specialist?.name ?? t.any },
        ...(startsAt ? [{ label: t.rowWhen, value: visitTime(startsAt, lang) }] : []),
        { label: t.rowDuration, value: fill(words.duration, { minutes: service.durationMinutes }) },
        { label: t.rowPrice, value: formatMoney(service.priceKurus, lang) },
      ]
    : [];

  function content() {
    if (!service || step === 'service') {
      return <ServiceStep studio={studio} value={serviceId} onChange={chooseService} onNext={() => go('specialist')} />;
    }
    if (step === 'specialist') {
      return (
        <SpecialistStep
          specialists={offering}
          value={staffId}
          onChange={chooseStaff}
          onBack={() => go('service')}
          onNext={() => go('time')}
        />
      );
    }
    if (step === 'time' || !startsAt) {
      return (
        <TimeStep
          serviceId={service.id}
          staffId={staffId}
          today={studio.today}
          windowDays={studio.rules.windowDays}
          date={date}
          startsAt={startsAt}
          refusal={refusal}
          onChange={chooseTime}
          onBack={() => go('specialist')}
          onNext={() => go('details')}
        />
      );
    }
    if (step === 'details') {
      return (
        <DetailsStep
          details={details}
          problems={problems}
          refused={refusal !== null}
          onChange={(name, value) => {
            setDetails({ ...details, [name]: value });
            setProblems((current) => Object.fromEntries(Object.entries(current).filter(([field]) => field !== name)));
          }}
          onBack={() => go('time')}
          onSubmit={submitDetails}
        />
      );
    }
    return (
      <ReviewStep
        rows={rows}
        details={details}
        price={formatMoney(service.priceKurus, lang)}
        cutoffHours={studio.rules.changeCutoffHours}
        pending={booking.pending}
        error={booking.error}
        onBack={() => go('details')}
        onConfirm={confirm}
      />
    );
  }

  return (
    <>
      <BookSteps current={step} disabled={booking.pending} onGo={go} />
      <div className="book-layout">
        <div className="card book-main" ref={panel}>
          {content()}
        </div>
        <aside className="card book-summary stack stack-3" aria-labelledby="book-summary-title">
          <h2 id="book-summary-title" className="title-lg">
            {t.summary}
          </h2>
          {rows.length > 0 ? <BookRows rows={rows} /> : <p className="muted">{t.summaryEmpty}</p>}
        </aside>
      </div>
    </>
  );
}
