import { AppError } from './errors';

export type Message = {
  /** Stays the same when a message is tried again, so a mail program can tell it is one and the same. */
  id: string;
  fromName: string;
  fromAddress: string;
  to: string;
  subject: string;
  text: string;
};

const ADDRESS = /^[^\s<>"(),:;\\[\]@\u0000-\u001f\u007f-￿]+@[A-Za-z0-9.-]+$/;
// 45 bytes are 60 characters in base64, which keeps an encoded word under its limit of 75.
const WORD_BYTES = 45;

function safeAddress(address: string): string {
  if (!ADDRESS.test(address)) throw new AppError('invalid_input');
  return address;
}

/**
 * A header value as encoded words (RFC 2047). It is always encoded, so no
 * name or subject can end the line and add a header of its own.
 */
export function encodeHeader(value: string): string {
  const words: string[] = [];
  let word = '';
  for (const character of value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()) {
    if (Buffer.byteLength(word + character) > WORD_BYTES) {
      words.push(word);
      word = '';
    }
    word += character;
  }
  words.push(word);
  return words.map((part) => `=?UTF-8?B?${Buffer.from(part).toString('base64')}?=`).join('\r\n ');
}

/** The whole message as it is sent. The base64 body has no line that starts with a dot. */
export function buildMessage(message: Message, at: Date): string {
  const from = safeAddress(message.fromAddress);
  const body = Buffer.from(message.text.replace(/\r?\n/g, '\r\n')).toString('base64');
  return [
    `From: ${encodeHeader(message.fromName)} <${from}>`,
    `To: <${safeAddress(message.to)}>`,
    `Subject: ${encodeHeader(message.subject)}`,
    `Date: ${at.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${safeAddress(`${message.id}@${from.split('@')[1]}`)}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    'Auto-Submitted: auto-generated',
    '',
    ...(body.match(/.{1,76}/g) ?? []),
    '',
  ].join('\r\n');
}
