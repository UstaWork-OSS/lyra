import { lookup } from 'node:dns/promises';
import { once } from 'node:events';
import { BlockList, connect as connectTcp, isIP, type Socket } from 'node:net';
import { connect as connectTls } from 'node:tls';
import { appUrl } from '@/lib/env';
import { buildMessage, type Message } from './email-message';

export type MailAccount = { host: string; port: number; username: string; password: string };

const TIMEOUT_MS = 30_000;
const MAX_REPLY = 64 * 1024;

/** Says at which point sending failed, never what was sent. */
export class SmtpError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'SmtpError';
  }
}

/** A short reason for the log and the outbox, without addresses or secrets. */
export function failureReason(error: unknown): string {
  if (error instanceof SmtpError) return error.message;
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  return typeof code === 'string' ? code : typeof name === 'string' ? name : 'unknown';
}

const PRIVATE_V4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];
// IPv6 is public only inside 2000::/3, less the ranges that carry an IPv4 address or are examples.
const CARRIER_V6: [string, number][] = [
  ['2001::', 32],
  ['2001:db8::', 32],
  ['2002::', 16],
];

const blocked = new BlockList();
for (const [network, prefix] of PRIVATE_V4) blocked.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of CARRIER_V6) blocked.addSubnet(network, prefix, 'ipv6');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !blocked.check(address, 'ipv4');
  return version === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

/** The address to connect to. It is looked up once and used as it is, so it cannot change after the check. */
async function publicAddress(host: string): Promise<string> {
  const found = await lookup(host, { all: true });
  if (found.length === 0 || !found.every(({ address }) => isPublicAddress(address))) {
    throw new SmtpError('host is not public');
  }
  return (found.find(({ family }) => family === 4) ?? found[0]).address;
}

type Reply = { code: number; lines: string[] };

/** Takes one whole reply off the front of what was received, or null while it is incomplete. */
export function takeReply(text: string): (Reply & { rest: string }) | null {
  const lines: string[] = [];
  let from = 0;
  for (;;) {
    const end = text.indexOf('\n', from);
    if (end < 0) return null;
    const match = /^(\d{3})([ -]?)(.*)$/.exec(text.slice(from, end).replace(/\r$/, ''));
    if (!match) throw new SmtpError('unexpected reply');
    lines.push(match[3]);
    from = end + 1;
    if (match[2] !== '-') return { code: Number(match[1]), lines, rest: text.slice(from) };
  }
}

/** One side of the conversation: sends a line and waits for the reply to it. */
class Conversation {
  private readonly socket: Socket;
  private received = '';
  private failure: Error | null = null;
  private wake: () => void = () => {};

  constructor(socket: Socket, signal: AbortSignal) {
    this.socket = socket;
    socket.on('data', this.onData);
    socket.on('error', this.fail);
    socket.on('close', this.onClose);
    signal.addEventListener('abort', () => this.fail(new SmtpError('timeout')), { once: true });
  }

  private readonly fail = (error: Error): void => {
    this.failure ??= error;
    this.wake();
  };

  private readonly onClose = (): void => this.fail(new SmtpError('connection closed'));

  private readonly onData = (chunk: Buffer): void => {
    this.received += chunk.toString('latin1');
    if (this.received.length > MAX_REPLY) this.fail(new SmtpError('reply too long'));
    this.wake();
  };

  async expect(step: string, code: number): Promise<Reply> {
    for (;;) {
      if (this.failure) throw this.failure;
      const reply = takeReply(this.received);
      if (reply) {
        this.received = reply.rest;
        if (reply.code !== code) throw new SmtpError(`${step} ${reply.code}`);
        return reply;
      }
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
  }

  async command(step: string, line: string, code: number): Promise<Reply> {
    if (/[\r\n]/.test(line)) throw new SmtpError(`${step} refused`);
    return this.write(step, line, code);
  }

  async write(step: string, text: string, code: number): Promise<Reply> {
    this.socket.write(`${text}\r\n`);
    return this.expect(step, code);
  }

  /** Hands the socket over to be encrypted. Anything received before that was not protected, so it is refused. */
  release(): Socket {
    if (this.received) throw new SmtpError('unexpected reply');
    this.socket.off('data', this.onData);
    this.socket.off('close', this.onClose);
    return this.socket;
  }
}

async function signIn(talk: Conversation, features: string[], { username, password }: MailAccount): Promise<void> {
  const offered = features.find((line) => /^AUTH[ =]/i.test(line)) ?? '';
  const methods = offered.slice(5).toUpperCase().split(' ');
  const base64 = (text: string) => Buffer.from(text).toString('base64');
  if (methods.includes('PLAIN')) {
    await talk.command('AUTH', `AUTH PLAIN ${base64(`\0${username}\0${password}`)}`, 235);
  } else if (methods.includes('LOGIN')) {
    await talk.command('AUTH', 'AUTH LOGIN', 334);
    await talk.command('AUTH', base64(username), 334);
    await talk.command('AUTH', base64(password), 235);
  } else {
    throw new SmtpError('AUTH not offered');
  }
}

/**
 * Sends one message. The connection is encrypted and the server's certificate
 * checked before the password leaves: at once on 465, by STARTTLS on 587.
 */
export async function sendMail(account: MailAccount, message: Message): Promise<void> {
  const data = buildMessage(message, new Date());
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const host = await publicAddress(account.host);
  const secure = { servername: account.host, rejectUnauthorized: true, minVersion: 'TLSv1.2' } as const;
  const hello = `EHLO ${appUrl().hostname}`;
  const direct = account.port === 465;

  let socket: Socket = direct
    ? connectTls({ ...secure, host, port: account.port })
    : connectTcp({ host, port: account.port });
  const first = socket;
  try {
    await once(socket, direct ? 'secureConnect' : 'connect', { signal });
    let talk = new Conversation(socket, signal);
    await talk.expect('greeting', 220);
    if (!direct) {
      await talk.command('EHLO', hello, 250);
      await talk.command('STARTTLS', 'STARTTLS', 220);
      socket = connectTls({ ...secure, socket: talk.release() });
      await once(socket, 'secureConnect', { signal });
      talk = new Conversation(socket, signal);
    }
    const { lines } = await talk.command('EHLO', hello, 250);
    await signIn(talk, lines, account);
    await talk.command('MAIL', `MAIL FROM:<${message.fromAddress}>`, 250);
    await talk.command('RCPT', `RCPT TO:<${message.to}>`, 250);
    await talk.command('DATA', 'DATA', 354);
    await talk.write('DATA', `${data}.`, 250);
    // It is delivered now, whatever the goodbye brings.
    await talk.command('QUIT', 'QUIT', 221).catch(() => {});
  } finally {
    socket.destroy();
    first.destroy();
  }
}
