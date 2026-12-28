import type { Lang } from '@/lib/contract';
import type { EmailKind } from './outbox';
import { TIMEZONE } from './time';

/** The words of every email the studio sends. */
export type EmailText = { subject: string; text: string };

export type VisitEmail = {
  kind: EmailKind;
  lang: Lang;
  studio: { name: string; address: string; phone: string | null };
  clientName: string;
  serviceName: string;
  staffName: string;
  startsAt: Date;
  priceKurus: number;
  code: string;
  manageUrl: string;
  /** Null once the visit can no longer be changed online. */
  changeUntil: Date | null;
};

const LOCALE: Record<Lang, string> = { en: 'en-GB', tr: 'tr-TR' };

const WORDS = {
  en: {
    hello: 'Hello',
    confirmation: { subject: 'Your visit is confirmed', intro: 'Your visit is confirmed. We look forward to seeing you.' },
    change: { subject: 'Your visit has moved', intro: 'Your visit has been changed. These are the new details.' },
    cancellation: { subject: 'Your visit is cancelled', intro: 'This visit has been cancelled.' },
    reminder: { subject: 'A reminder of your visit', intro: 'This is a reminder of your upcoming visit.' },
    service: 'Service',
    specialist: 'Specialist',
    when: 'When',
    price: 'Price',
    atVenue: 'paid at the studio',
    address: 'Address',
    phone: 'Phone',
    code: 'Booking code',
    see: 'See your visit:',
    changeUntil: (until: string) => `You can move or cancel it with this link until ${until}:`,
  },
  tr: {
    hello: 'Merhaba',
    confirmation: { subject: 'Randevunuz onaylandı', intro: 'Randevunuz onaylandı. Sizi görmek için sabırsızlanıyoruz.' },
    change: { subject: 'Randevunuz değişti', intro: 'Randevunuz değiştirildi. Yeni bilgiler aşağıda.' },
    cancellation: { subject: 'Randevunuz iptal edildi', intro: 'Bu randevu iptal edildi.' },
    reminder: { subject: 'Randevu hatırlatması', intro: 'Yaklaşan randevunuzu hatırlatmak isteriz.' },
    service: 'Hizmet',
    specialist: 'Uzman',
    when: 'Tarih',
    price: 'Ücret',
    atVenue: 'stüdyoda ödenir',
    address: 'Adres',
    phone: 'Telefon',
    code: 'Randevu kodu',
    see: 'Randevunuzu görün:',
    changeUntil: (until: string) => `Bu bağlantıyla değiştirebilir veya iptal edebilirsiniz. Son zaman: ${until}`,
  },
};

function formatPrice(kurus: number, lang: Lang): string {
  const digits = kurus % 100 === 0 ? 0 : 2;
  const amount = new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `₺${amount.format(kurus / 100)}`;
}

const formatTime = (at: Date, lang: Lang): string =>
  new Intl.DateTimeFormat(LOCALE[lang], { timeZone: TIMEZONE, dateStyle: 'full', timeStyle: 'short' }).format(at);

/**
 * Anyone can book with someone else's address, so a name is repeated only
 * when it reads as one: never a link or a message of its own.
 */
const greeting = (hello: string, name: string): string =>
  /^[\p{L}\p{M}'’ -]{1,60}$/u.test(name) ? `${hello} ${name},` : `${hello},`;

/** The email about a visit, in the language it was booked in. */
export function visitEmail(visit: VisitEmail): EmailText {
  const { kind, lang, studio } = visit;
  const words = WORDS[lang];
  const details = [
    `${words.service}: ${visit.serviceName}`,
    `${words.specialist}: ${visit.staffName}`,
    `${words.when}: ${formatTime(visit.startsAt, lang)}`,
  ];
  if (kind !== 'cancellation') {
    details.push(`${words.price}: ${formatPrice(visit.priceKurus, lang)} (${words.atVenue})`);
    details.push(`${words.address}: ${studio.address}`);
  }
  if (studio.phone) details.push(`${words.phone}: ${studio.phone}`);
  details.push(`${words.code}: ${visit.code}`);

  const parts = [greeting(words.hello, visit.clientName), words[kind].intro, details.join('\n')];
  if (kind !== 'cancellation') {
    const lead = visit.changeUntil ? words.changeUntil(formatTime(visit.changeUntil, lang)) : words.see;
    parts.push(`${lead}\n${visit.manageUrl}`);
  }
  return { subject: `${studio.name}: ${words[kind].subject}`, text: [...parts, studio.name].join('\n\n') };
}

const RESET_WORDS = {
  en: {
    subject: 'Choose a new password',
    intro: 'A new password was requested for your studio sign-in. Choose one with this link. It works once, for 1 hour:',
    ignore: 'If you did not ask for this, ignore this email. Your password stays as it is.',
  },
  tr: {
    subject: 'Yeni parola belirleyin',
    intro: 'Stüdyo girişiniz için yeni bir parola istendi. Bu bağlantıyla belirleyebilirsiniz. Bağlantı 1 saat içinde, yalnızca bir kez çalışır:',
    ignore: 'Bunu siz istemediyseniz bu e-postayı dikkate almayın. Parolanız olduğu gibi kalır.',
  },
};

/** The link for a forgotten password. */
export function resetEmail(studio: string, lang: Lang, url: string): EmailText {
  const words = RESET_WORDS[lang];
  return { subject: `${studio}: ${words.subject}`, text: [`${words.intro}\n${url}`, words.ignore, studio].join('\n\n') };
}

/** Goes to an administrator, whose language is not known, so it is in both. */
export function testEmail(studio: string): EmailText {
  return {
    subject: `${studio}: test email / deneme e-postası`,
    text: [
      `The mail account of ${studio} works. Clients will get their confirmations and reminders from this address.`,
      `${studio} e-posta hesabı çalışıyor. Müşteriler onay ve hatırlatmalarını bu adresten alacak.`,
    ].join('\n\n'),
  };
}
