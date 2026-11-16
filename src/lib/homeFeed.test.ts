import { describe, expect, it } from 'vitest';
import type { DbEventWithCreator } from '@/hooks/useEvents';
import { homeFeedEvents, nextPlanEvent } from './homeFeed';

const event = (id: string, date: string, extra: Partial<DbEventWithCreator> = {}) =>
  ({ id, date, created_by: 'me', participants: [], ...extra }) as DbEventWithCreator;
const now = new Date(2026, 10, 16, 20, 34);

describe('people-first Home feed', () => {
  it('shows seven local calendar days including today, not day eight', () => {
    expect(homeFeedEvents([event('today', '2026-11-16'), event('seventh', '2026-11-22'), event('eighth', '2026-11-23')], 'me', now).upcoming.map(e => e.id))
      .toEqual(['today', 'seventh']);
  });
  it('excludes declined plans and unconfirmed date polls', () => {
    expect(homeFeedEvents([event('no', '2026-11-17', { creator_rsvp: 'declined' }), event('poll', '2026-11-17', { date_confirmed: false })], 'me', now).upcoming).toEqual([]);
  });
  it('only includes attended, completed plans in memories, newest first', () => {
    const participant = (status: string) => ({ user_id: 'me', status, id: 'p', decline_note: null });
    expect(homeFeedEvents([
      event('old', '2026-11-12'), event('recent', '2026-11-15'),
      event('invited', '2026-11-14', { created_by: 'friend', participants: [participant('pending')] }),
      event('attended', '2026-11-14', { created_by: 'friend', participants: [participant('confirmed')] }),
      event('ongoing', '2026-11-13', { end_date: '2026-11-16' }),
    ], 'me', now).memories.map(e => e.id)).toEqual(['recent', 'attended', 'old']);
  });
  it('hero is the soonest plan the viewer is still in, even past day seven', () => {
    const participant = (status: string) => ({ user_id: 'me', status, id: 'p', decline_note: null });
    const plans = [
      event('later', '2026-12-05'),
      event('soonest', '2026-11-18', { time: '19:00' }),
      event('earlier-today', '2026-11-18', { time: '09:00' }),
      event('past', '2026-11-15'),
      event('declined', '2026-11-17', { creator_rsvp: 'declined' }),
      event('poll', '2026-11-19', { date_confirmed: false }),
      event('not-invited', '2026-11-20', { created_by: 'friend', participants: [participant('declined')] }),
    ];
    expect(nextPlanEvent(plans, 'me', now)?.id).toEqual('earlier-today');
    expect(nextPlanEvent(plans.filter(e => e.id !== 'earlier-today'), 'me', now)?.id).toEqual('soonest');
    expect(nextPlanEvent([event('far', '2027-01-04')], 'me', now)?.id).toEqual('far');
    expect(nextPlanEvent([event('declined', '2026-11-17', { creator_rsvp: 'declined' })], 'me', now)).toBeUndefined();
  });
});