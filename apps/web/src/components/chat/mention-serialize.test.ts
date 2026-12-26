import { describe, expect, test } from 'vitest';
import type { Value } from 'platejs';
import {
  serializeClubChannelMessageMarkdown,
  serializeClubChannelMessagePlainText,
  normalizeClubChannelMessageBody,
  isWhiteboardHref,
  canTriggerChannelCommand,
} from './mention-serialize';

const paragraph = (...children: unknown[]) => [{ type: 'p', children }] as unknown as Value;
const mention = (value: string) => ({ type: 'mention', value, key: value, children: [{ text: '' }] });

describe('mention serialization', () => {
  test('commands start only in an enabled empty composer', () => {
    expect(canTriggerChannelCommand(true, '')).toBe(true);
    expect(canTriggerChannelCommand(false, '')).toBe(false);
    expect(canTriggerChannelCommand(true, ' ')).toBe(false);
    expect(canTriggerChannelCommand(true, 'hello')).toBe(false);
  });
  test('whiteboard links keep their title and address in both formats', () => {
    const url = 'https://app.example/clubs/c/channels/ch?view=whiteboard&board=b';
    const value = paragraph({ type: 'whiteboard_link', value: 'Sketch', url, children: [{ text: '' }] });
    expect(serializeClubChannelMessagePlainText(value)).toBe(`Sketch (${url})`);
    expect(serializeClubChannelMessageMarkdown(value)).toBe(`[Sketch](${url})`);
    expect(serializeClubChannelMessageMarkdown(normalizeClubChannelMessageBody(value))).toBe(`[Sketch](${url})`);
    expect(isWhiteboardHref(url, 'https://app.example')).toBe(true);
    const path = '/clubs/c/channels/ch?view=whiteboard&board=b';
    expect(isWhiteboardHref(`https://app.fcsia.com${path}`)).toBe(true);
    for (const host of ['https://evil.com', 'https://app.fcsia.com.evil.com', 'https://app.fcsia.com:444', 'https://user@app.fcsia.com']) {
      expect(isWhiteboardHref(host + path, 'https://app.example')).toBe(false);
    }
    expect(isWhiteboardHref('https://app.example/clubs/c/channels/ch')).toBe(false);
  });
  test('a word typed straight after a mention is spaced from it', () => {
    const value = paragraph({ text: '' }, mention('all'), { text: 'We have a meeting' });
    expect(serializeClubChannelMessagePlainText(value)).toBe('@all We have a meeting');
    expect(serializeClubChannelMessageMarkdown(value)).toBe('[@all](user://all) We have a meeting');
  });

  test('formatted words are spaced too', () => {
    const value = paragraph(mention('all'), { text: 'today', bold: true });
    expect(serializeClubChannelMessageMarkdown(value)).toBe('[@all](user://all) **today**');
  });

  test('existing spaces and punctuation are left alone', () => {
    expect(
      serializeClubChannelMessagePlainText(
        paragraph({ text: 'hi ' }, mention('all'), { text: ', see you' }),
      ),
    ).toBe('hi @all, see you');
    expect(
      serializeClubChannelMessagePlainText(paragraph(mention('all'), { text: "'s turn" })),
    ).toBe("@all's turn");
  });

  test('a word right before a mention is spaced from it', () => {
    expect(
      serializeClubChannelMessagePlainText(paragraph({ text: 'thanks' }, mention('sam'))),
    ).toBe('thanks @sam');
  });
});
