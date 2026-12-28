'use client';

import { useState, type ReactNode } from 'react';
import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { Tabs } from '@/components/Tabs';
import { fill } from '@/lib/copy';
import { adminWords } from '../copy';
import { AuditSection } from './AuditSection';
import { CatalogSection } from './CatalogSection';
import { ClientsSection } from './ClientsSection';
import { EmailSection } from './EmailSection';
import { SettingsSection } from './SettingsSection';
import { StaffSection } from './StaffSection';

const SECTIONS = ['catalog', 'staff', 'clients', 'settings', 'email', 'audit'] as const;
type Section = (typeof SECTIONS)[number];

const CONTENT: Record<Section, ReactNode> = {
  catalog: <CatalogSection />,
  staff: <StaffSection />,
  clients: <ClientsSection />,
  settings: <SettingsSection />,
  email: <EmailSection />,
  audit: <AuditSection />,
};

/** The administration, one section at a time. */
export function AdminScreen() {
  const { lang, words } = useLang();
  const t = adminWords[lang];
  const studio = useStudio();
  const [section, setSection] = useState<Section>('catalog');
  return (
    <div className="stack">
      <div className="stack stack-2">
        <p className="eyebrow">{t.eyebrow}</p>
        <h1>{t.title}</h1>
        <p className="muted">{fill(t.lead, { studio: studio.data?.business.name ?? words.product.name })}</p>
      </div>
      <Tabs
        label={t.sections.label}
        tabs={SECTIONS.map((id) => ({ id, label: t.sections[id] }))}
        value={section}
        onChange={setSection}
      >
        {CONTENT[section]}
      </Tabs>
    </div>
  );
}
