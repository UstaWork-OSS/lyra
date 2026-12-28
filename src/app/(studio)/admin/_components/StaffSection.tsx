'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useLang } from '@/components/LangProvider';
import { LoadingState } from '@/components/LoadingState';
import { useStudio } from '@/components/StudioProvider';
import { useToast } from '@/components/ToastProvider';
import { api, errorMessage } from '@/lib/api-client';
import type {
  AdminStaff,
  AdminStaffResponse,
  CatalogResponse,
  InviteStaffResponse,
  ResetUserPasswordResponse,
  RevokeInviteResponse,
  Role,
  StaffInput,
  StaffMemberResponse,
  UpdateRoleRequest,
} from '@/lib/contract';
import { fill } from '@/lib/copy';
import { hoursLines, weekdayName } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { useApi } from '@/lib/use-api';
import styles from '../admin.module.css';
import { adminWords } from '../copy';
import { useWeeks } from '../use-weeks';
import { InviteDialog } from './InviteDialog';
import { StaffDialog } from './StaffDialog';

type OtherUser = AdminStaffResponse['otherUsers'][number];
type PersonAction = 'invite' | 'deactivate' | 'revoke' | 'role';
type Open =
  | { kind: 'edit'; person: AdminStaff | null }
  | { kind: PersonAction; person: AdminStaff }
  | { kind: 'password'; user: OtherUser };

const pathOf = (person: AdminStaff) => `/api/admin/staff/${encodeURIComponent(person.id)}`;
const otherRole = (role: Role): Role => (role === 'admin' ? 'staff' : 'admin');

function setActive(person: AdminStaff, active: boolean) {
  const { name, title, serviceIds } = person;
  const body: StaffInput = { name, title, serviceIds, active };
  return api<StaffMemberResponse>(pathOf(person), { method: 'PATCH', body });
}

/** The specialists with their weekly shifts and sign-ins. */
export function StaffSection() {
  const { lang, words } = useLang();
  const all = adminWords[lang];
  const t = all.staff;
  const toast = useToast();
  const studio = useStudio();
  const team = useApi<AdminStaffResponse>('/api/admin/staff');
  const catalog = useApi<CatalogResponse>('/api/admin/catalog');
  const weeks = useWeeks(team.data?.staff);
  const [open, setOpen] = useState<Open | null>(null);
  const activation = useAction((person: AdminStaff) => setActive(person, true));

  const failed = [team, catalog, weeks, studio].find((part) => part.status === 'error');
  if (failed) return <ErrorState embedded title={t.failed} body={errorMessage(failed.error, lang)} onRetry={failed.reload} />;
  if (team.status !== 'ready' || catalog.status !== 'ready' || weeks.status !== 'ready' || studio.status !== 'ready') return <LoadingState />;

  const { staff, otherUsers } = team.data;
  const { services } = catalog.data;
  const { hours } = studio.data;
  const openDays = hours.filter((day) => !day.closed).sort((a, b) => a.weekday - b.weekday);
  const openText = hoursLines(hours, lang, words.footer.closed)
    .filter((line) => !line.closed)
    .map((line) => line.text)
    .join(', ');
  const [noteStart, noteEnd] = t.note.split('{page}');
  const close = () => setOpen(null);

  function changed(message: string) {
    toast(message);
    team.reload();
    studio.reload();
  }

  async function activate(person: AdminStaff) {
    const result = await activation.run(person);
    if (!result) return;
    if (result.ok) changed(fill(t.activated, { name: person.name }));
    else toast(errorMessage(result.error, lang), 'negative');
  }

  function actionsOf(person: AdminStaff) {
    const { login } = person;
    const show = (kind: 'edit' | PersonAction) => () => setOpen({ kind, person });
    const inviteLabel = !login ? t.invite : login.status === 'invited' ? t.newLink : t.resetLink;
    return [
      { label: all.edit, onClick: show('edit') },
      { label: inviteLabel, onClick: show('invite') },
      ...(login?.status === 'invited' ? [{ label: t.revoke, onClick: show('revoke') }] : []),
      ...(login?.status === 'active' ? [{ label: login.role === 'admin' ? t.makeStaff : t.makeAdmin, onClick: show('role') }] : []),
      person.active
        ? { label: all.deactivate, onClick: show('deactivate') }
        : { label: all.activate, onClick: () => void activate(person) },
    ];
  }

  const columns: Column<AdminStaff>[] = [
    {
      id: 'specialist',
      header: t.specialist,
      cell: ({ name, title, login, active }) => (
        <>
          <span className="cell-primary">{name}</span>
          <span className="cell-sub">{title[lang]}</span>
          <span className="cell-sub">{login ? login.email : t.accountNone}</span>
          <span className="cell-sub">
            {[active ? all.active : all.inactive, login ? t.roles[login.role] : '', login?.status === 'invited' ? t.invited : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </>
      ),
    },
    ...openDays.map(
      ({ weekday }): Column<AdminStaff> => ({
        id: `day-${weekday}`,
        header: weekdayName(weekday, lang, 'short'),
        cell: ({ id }) => {
          const ranges = weeks.data[id]?.find((day) => day.weekday === weekday)?.ranges ?? [];
          if (ranges.length === 0) return <span className="muted">{t.dayOff}</span>;
          return ranges.map(({ start, end }) => (
            <span key={start} className={styles.shift}>
              {start}–{end}
            </span>
          ));
        },
      }),
    ),
    {
      id: 'actions',
      header: all.actions,
      cell: (person) => (
        <div className={`${styles.rowActions} ${styles.staffActions}`}>
          <Link
            className="btn btn-sm"
            href={`/availability?${new URLSearchParams({ staff: person.id })}`}
            aria-label={fill(all.named, { action: t.shifts, name: person.name })}
          >
            {t.shifts}
          </Link>
          {actionsOf(person).map(({ label, onClick }) => (
            <button
              key={label}
              type="button"
              className="btn btn-sm btn-ghost"
              aria-label={fill(all.named, { action: label, name: person.name })}
              disabled={activation.pending}
              onClick={onClick}
            >
              {label}
            </button>
          ))}
        </div>
      ),
    },
  ];

  function dialog() {
    if (!open) return null;
    if (open.kind === 'password') {
      const { id, name, email, role } = open.user;
      return (
        <InviteDialog
          name={name}
          login={{ email, role, status: 'active' }}
          createLink={() => api<ResetUserPasswordResponse>(`/api/admin/users/${encodeURIComponent(id)}/reset`, { method: 'POST' })}
          onClose={close}
        />
      );
    }
    const { kind, person } = open;
    if (kind === 'edit') {
      return (
        <StaffDialog
          person={person}
          services={services}
          onClose={close}
          onSaved={(saved) => changed(fill(t.saved, { name: saved.name }))}
        />
      );
    }
    const { name, login } = person;
    if (kind === 'invite') {
      return (
        <InviteDialog
          name={name}
          login={login}
          createLink={(body) => api<InviteStaffResponse>(`${pathOf(person)}/invite`, { method: 'POST', body })}
          onClose={(created) => {
            close();
            if (created) team.reload();
          }}
        />
      );
    }
    if (kind === 'deactivate') {
      return (
        <ConfirmDialog
          title={fill(t.deactivateTitle, { name })}
          confirmLabel={all.deactivate}
          onConfirm={async () => {
            await setActive(person, false);
            changed(fill(t.deactivated, { name }));
          }}
          onClose={close}
        >
          <p>{t.deactivateBody}</p>
        </ConfirmDialog>
      );
    }
    if (kind === 'revoke') {
      return (
        <ConfirmDialog
          title={fill(t.revokeTitle, { name })}
          confirmLabel={t.revoke}
          onConfirm={async () => {
            await api<RevokeInviteResponse>(`${pathOf(person)}/invite`, { method: 'DELETE' });
            changed(fill(t.revoked, { name }));
          }}
          onClose={close}
        >
          <p>{t.revokeBody}</p>
        </ConfirmDialog>
      );
    }
    if (!login) return null;
    const role = otherRole(login.role);
    return (
      <ConfirmDialog
        title={fill(t.roleTitle, { name })}
        confirmLabel={role === 'admin' ? t.makeAdmin : t.makeStaff}
        onConfirm={async () => {
          const body: UpdateRoleRequest = { role };
          await api<StaffMemberResponse>(`${pathOf(person)}/role`, { method: 'PATCH', body });
          changed(fill(t.roleChanged, { name }));
        }}
        onClose={close}
      >
        <p>{role === 'admin' ? t.toAdminBody : t.toStaffBody}</p>
      </ConfirmDialog>
    );
  }

  return (
    <div className="stack">
      <section className="card" aria-labelledby="admin-staff">
        <div className="card-header">
          <h2 className="card-title" id="admin-staff">
            {t.title}
          </h2>
          <div className="cluster">
            {openText ? <span className="caption">{fill(t.open, { hours: openText })}</span> : null}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen({ kind: 'edit', person: null })}>
              + {t.add}
            </button>
          </div>
        </div>
        {staff.length > 0 ? (
          <DataTable caption={t.title} columns={columns} rows={staff} rowKey={(person) => person.id} />
        ) : (
          <div className="card-body">
            <EmptyState title={t.empty} body={t.emptyBody} />
          </div>
        )}
        <p className={`caption ${styles.pad}`}>
          {noteStart}
          <Link className={styles.link} href="/availability">
            {words.nav.availability}
          </Link>
          {noteEnd}
        </p>
      </section>
      {otherUsers.length > 0 ? (
        <section className="card stack stack-3" aria-labelledby="admin-other-users">
          <h2 className="card-title" id="admin-other-users">
            {t.others}
          </h2>
          <p className="small muted">{t.othersNote}</p>
          <ul className={styles.list}>
            {otherUsers.map((user) => (
              <li key={user.id}>
                <span>
                  <span className="cell-primary">{user.name}</span>
                  <span className="cell-sub">{user.email}</span>
                </span>
                <span className="cluster">
                  <span className="badge">{t.roles[user.role]}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={fill(all.named, { action: t.resetLink, name: user.name })}
                    onClick={() => setOpen({ kind: 'password', user })}
                  >
                    {t.resetLink}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {dialog()}
    </div>
  );
}
