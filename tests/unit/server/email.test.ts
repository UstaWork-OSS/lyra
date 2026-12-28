import { randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildMessage, encodeHeader } from '@/lib/server/email-message';
import { decryptPassword, encryptPassword, readEmailSettings } from '@/lib/server/email-settings';
import { Input } from '@/lib/server/input';
import { isPublicAddress, takeReply } from '@/lib/server/smtp';

const secret = () => randomBytes(24).toString('hex');

beforeAll(() => {
  process.env.APP_SECRET = secret();
});

const decodeHeader = (value: string) =>
  value.split('\r\n ').map((word) => Buffer.from(word.slice(10, -2), 'base64').toString('utf8')).join('');

describe('an email', () => {
  const message = {
    id: randomUUID(),
    fromName: 'Lyra Studio',
    fromAddress: 'hello@lyra.example',
    to: 'ada@example.com',
    subject: 'Randevunuz onaylandı',
    text: 'Merhaba Şule,\n.\nGörüşmek üzere',
  };
  const at = new Date('2027-03-01T06:00:00Z');

  it('carries its headers and its text in any language', () => {
    const [head, body] = buildMessage(message, at).split('\r\n\r\n');
    expect(head).toContain('Date: Mon, 01 Mar 2027 06:00:00 +0000');
    expect(head).toContain(`Message-ID: <${message.id}@lyra.example>`);
    expect(head).toContain('To: <ada@example.com>');
    expect(Buffer.from(body, 'base64').toString('utf8')).toBe('Merhaba Şule,\r\n.\r\nGörüşmek üzere');
  });

  it('cannot be given a header of someone else', () => {
    const sent = buildMessage({ ...message, fromName: 'A\r\nBcc: x@evil.example', subject: 'Hi\nBcc: y@evil.example' }, at);
    expect(sent).not.toMatch(/^bcc:/im);
    expect(() => buildMessage({ ...message, to: 'a@b.co>\r\nBcc: x@evil.example' }, at)).toThrow('invalid_input');
    expect(() => buildMessage({ ...message, to: 'a@b.co, x@evil.example' }, at)).toThrow('invalid_input');
  });

  it('splits a long subject between letters, never inside one', () => {
    const subject = 'Şekillendirme ğüşiöç 💆 '.repeat(8).trim();
    const encoded = encodeHeader(subject);
    expect(encoded.split('\r\n ').every((word) => word.length <= 75)).toBe(true);
    expect(decodeHeader(encoded)).toBe(subject);
  });
});

describe('a mail server', () => {
  it('must have a public address', () => {
    for (const address of ['127.0.0.1', '10.1.2.3', '172.20.0.2', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0']) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    for (const address of ['::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', 'db']) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    expect(isPublicAddress('8.8.8.8')).toBe(true);
    expect(isPublicAddress('2606:4700:4700::1111')).toBe(true);
  });

  it('is read one whole reply at a time', () => {
    expect(takeReply('250-mail.example\r\n250-AUTH PLAIN')).toBeNull();
    expect(takeReply('250-mail.example\r\n250 AUTH PLAIN\r\n220 more')).toEqual({
      code: 250,
      lines: ['mail.example', 'AUTH PLAIN'],
      rest: '220 more',
    });
    expect(() => takeReply('HTTP/1.1 400\r\n')).toThrow('unexpected reply');
  });
});

describe('the mail account', () => {
  const settings = {
    host: 'smtp.example.com',
    port: 587,
    username: 'lyra',
    fromAddress: 'hello@lyra.example',
    reminderHours: 24,
  };

  it('keeps its password encrypted, and notices a change to it', () => {
    const password = secret();
    const stored = encryptPassword(password);
    expect(stored).not.toContain(password);
    expect(encryptPassword(password)).not.toBe(stored);
    expect(decryptPassword(stored)).toBe(password);
    const [version, iv, , text] = stored.split('.');
    expect(() => decryptPassword([version, iv, randomBytes(16).toString('base64url'), text].join('.'))).toThrow();
  });

  it('can be saved without typing the password again', () => {
    expect(readEmailSettings(new Input({ ...settings, hasPassword: true }))).toEqual(settings);
  });

  it('needs a server name and a port that encrypts', () => {
    for (const host of ['localhost', '127.0.0.1', 'mail', 'smtp.example.com:25', 'a b.example']) {
      expect(() => readEmailSettings(new Input({ ...settings, host })), host).toThrow('invalid_input');
    }
    expect(() => readEmailSettings(new Input({ ...settings, port: 25 }))).toThrow('invalid_input');
  });
});
