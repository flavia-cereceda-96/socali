import { addDays } from 'date-fns';
import type { DbEventWithCreator } from '@/hooks/useEvents';
import { calendarDateKey } from './calendarDisplay';

export function homeFeedEvents(events: DbEventWithCreator[], userId: string | null, now = new Date()) {
  const today = calendarDateKey(now);
  const lastDay = calendarDateKey(addDays(now, 6));
  const visible = events.filter(event => event.date && event.date_confirmed !== false &&
    (event.created_by === userId ? event.creator_rsvp !== 'declined' :
      event.participants.some(p => p.user_id === userId && p.status !== 'declined')));
  const upcoming = visible.filter(event => event.date <= lastDay && (event.end_date || event.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  const memories = visible.filter(event => (event.end_date || event.date) < today &&
    (event.created_by === userId ? (event.creator_rsvp || 'confirmed') === 'confirmed' :
      event.participants.some(p => p.user_id === userId && p.status === 'confirmed')))
    .sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, memories };
}