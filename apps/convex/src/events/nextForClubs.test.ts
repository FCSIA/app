/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { expect, test, vi } from 'vitest';
import { insertUser } from '../../test/fixtures';
import { currentUserFromIdentity } from '../../test/auth';
import { api } from '../_generated/api';
import schema from '../schema';

vi.mock('../../lib/currentUser', async (original) => currentUserFromIdentity(await original()));
const modules = import.meta.glob('/src/**/*.*s');

test('finds the closest published club event beyond the latest 200 and checks access', async () => {
  const t = convexTest(schema, modules);
  const { user, other, clubId } = await t.run(async (ctx) => {
    const user = await insertUser(ctx, { uniqueId: 'EVENT-MEMBER' });
    const other = await insertUser(ctx, { uniqueId: 'EVENT-OUTSIDER' });
    const clubId = await ctx.db.insert('clubs', { name: 'Events', joinPolicy: 'OPEN', isActive: true, createdAt: 1, updatedAt: 1 });
    await ctx.db.insert('clubMembers', { clubId, userId: user, role: 'MEMBER', joinedAt: 1 });
    for (let i = 0; i < 202; i++) await ctx.db.insert('events', {
      authorId: user, clubId, status: 'PUBLISHED', type: 'CLUB', title: `Event ${i}`,
      startAt: 100 + i, allowedMajorPathways: [], allowedMinorPathways: [], requiredMajorWorkshopCount: 0,
      createdAt: 1, updatedAt: 1,
    });
    return { user, other, clubId };
  });
  const member = t.withIdentity({ subject: user });
  expect(await member.query(api.events.events.nextForClubs, { clubIds: [clubId], from: 100 })).toEqual([{ clubId, title: 'Event 0', startAt: 100 }]);
  await expect(t.withIdentity({ subject: other }).query(api.events.events.nextForClubs, { clubIds: [clubId], from: 100 })).resolves.toEqual([]);
  await expect(member.query(api.events.events.nextForClubs, { clubIds: Array(11).fill(clubId), from: 100 })).rejects.toThrow();
  await expect(t.query(api.events.events.nextForClubs, { clubIds: [clubId], from: 100 })).rejects.toThrow();
});
