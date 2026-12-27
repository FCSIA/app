import { beforeEach, describe, expect, it } from 'vitest';
import {
  getLastFeedbackRoute,
  matchRoutePattern,
  recordFeedbackRoute,
  resetLastFeedbackRouteForTest,
} from './route-patterns';

const SAMPLE_PATTERNS = [
  '/',
  '/admin/[section]',
  '/admin/feedback',
  '/admin/feedback/[reportId]',
  '/clubs',
  '/clubs/[clubId]',
  '/clubs/[clubId]/channels/[channelId]',
  '/clubs/discover',
  '/courses/[slug]',
  '/docs/[...slug]',
  '/help/[[...path]]',
  '/report',
  '/schedule/friends/join/[token]',
];

beforeEach(() => {
  resetLastFeedbackRouteForTest();
});

describe('matchRoutePattern', () => {
  it('prefers static routes over dynamic routes and strips runtime segments', () => {
    expect(matchRoutePattern('/clubs/discover', SAMPLE_PATTERNS)).toBe('/clubs/discover');
    expect(matchRoutePattern('/clubs/k97abc123/channels/m12xyz', SAMPLE_PATTERNS)).toBe(
      '/clubs/[clubId]/channels/[channelId]',
    );
    expect(matchRoutePattern('/courses/ap-computer-science', SAMPLE_PATTERNS)).toBe(
      '/courses/[slug]',
    );
    expect(matchRoutePattern('/schedule/friends/join/secret-token-value?ref=mail#top', SAMPLE_PATTERNS)).toBe(
      '/schedule/friends/join/[token]',
    );
    expect(matchRoutePattern('/admin/feedback/p57abc', SAMPLE_PATTERNS)).toBe(
      '/admin/feedback/[reportId]',
    );
    expect(matchRoutePattern('/admin/users', SAMPLE_PATTERNS)).toBe('/admin/[section]');
    expect(matchRoutePattern('/', SAMPLE_PATTERNS)).toBe('/');
  });

  it('handles catch-all and optional catch-all patterns safely', () => {
    expect(matchRoutePattern('/docs/a/b/c', SAMPLE_PATTERNS)).toBe('/docs/[...slug]');
    expect(matchRoutePattern('/docs', SAMPLE_PATTERNS)).toBeUndefined();
    expect(matchRoutePattern('/help', SAMPLE_PATTERNS)).toBe('/help/[[...path]]');
    expect(matchRoutePattern('/help/topic/subtopic', SAMPLE_PATTERNS)).toBe('/help/[[...path]]');
  });

  it('fails closed on unknown or malformed paths', () => {
    expect(matchRoutePattern('/unknown/private-name', SAMPLE_PATTERNS)).toBeUndefined();
    expect(matchRoutePattern('/clubs//settings', SAMPLE_PATTERNS)).toBeUndefined();
    expect(matchRoutePattern('clubs/abc', SAMPLE_PATTERNS)).toBeUndefined();
  });
});

describe('recordFeedbackRoute', () => {
  it('keeps the last non-report route template in memory', () => {
    expect(recordFeedbackRoute('/clubs/private-id/channels/chan-id', SAMPLE_PATTERNS)).toBe(
      '/clubs/[clubId]/channels/[channelId]',
    );
    expect(recordFeedbackRoute('/report', SAMPLE_PATTERNS)).toBeUndefined();
    expect(getLastFeedbackRoute()).toBe('/clubs/[clubId]/channels/[channelId]');
  });

  it('does not overwrite the previous route with an unknown path', () => {
    recordFeedbackRoute('/clubs/abc', SAMPLE_PATTERNS);
    expect(recordFeedbackRoute('/does-not-exist/secret', SAMPLE_PATTERNS)).toBeUndefined();
    expect(getLastFeedbackRoute()).toBe('/clubs/[clubId]');
  });
});
