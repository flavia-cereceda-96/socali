import { useNavigate } from '@/lib/router-compat';
import { personName } from '@/lib/personName';
import type { DbEventWithCreator } from '@/hooks/useEvents';
import { AvatarGroup, Attendee } from '@/components/AvatarGroup';
import { orderAttendees } from '@/lib/avatarRules';
import { Link } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { dayColorSlots } from '@/lib/dayColors';

const STICKERS = ['bg-accent', 'bg-lilac', 'bg-secondary', 'bg-peach'];

type GroupHint = { id: string; name: string; emoji: string; avatar_url?: string | null | undefined } | null;

function fmtTime(t?: string | null) {
  if (!t) return '';
  const [h, m] = t.split(':');
  const hour = parseInt(h ?? '0');
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
}

export function ComingUp({
  events, userId, friendRank, groupHints,
}: {
  events: DbEventWithCreator[];
  userId: string | null;
  friendRank: Record<string, number>;
  groupHints: Record<string, GroupHint>;
}) {
  const navigate = useNavigate();
  // Plans on the same day share a sticker colour; a different day takes the next one.
  const slots = dayColorSlots(events.map(e => e.date), STICKERS.length);
  return (
    <section className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-foreground">Coming up <span className="block text-sm font-medium text-muted-foreground">in the next 7 days</span></h2>
        <Button asChild variant="ghost" size="icon" className="shrink-0 rounded-full bg-accent text-foreground" aria-label="Create a plan"><Link to="/create"><Plus /></Link></Button>
      </div>
      {events.length === 0 && <p className="py-4 text-sm text-muted-foreground">A little room for something spontaneous. No plans in the next 7 days.</p>}
      <ul className="divide-y divide-border">
        {events.map((e) => {
          const d = new Date(e.date + 'T00:00:00');
          const hosting = e.created_by === userId;
          const group = groupHints[e.id];
          const people: Attendee[] = [
            ...(!hosting ? [{ id: e.created_by, name: personName(e.creator_profile, 'organiser'), avatarUrl: e.creator_profile?.avatar_url, status: (e as any).creator_rsvp || 'confirmed' }] : []),
            ...e.participants.filter(p => p.user_id !== userId).map(p => ({ id: p.user_id, name: personName(p.profile, 'user'), avatarUrl: p.profile?.avatar_url, status: p.status })),
          ];
          let summary: string | undefined;
          if (group) {
            const vis = orderAttendees(people, { viewerIsOrganiser: hosting, friendRank });
            const names = vis.slice(0, 2).map(p => p.name).join(', ');
            summary = vis.length > 2 ? `${names} +${vis.length - 2}` : names;
          }
          const details = [fmtTime(e.time), e.location].filter(Boolean).join(' · ') + (hosting ? " · you're hosting" : '');
          return (
            <li key={e.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/event/${e.id}`)}
                onKeyDown={(k) => k.key === 'Enter' && navigate(`/event/${e.id}`)}
                className="flex cursor-pointer items-center gap-3 py-4"
              >
                <span
                  className={`flex w-[54px] shrink-0 flex-col items-center rounded-full py-2 text-foreground ${STICKERS[slots[e.date] ?? 0]}`}
                >
                  <span className="text-[10px] font-bold uppercase">{d.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                  <span className="text-base font-bold leading-none">{d.getDate()}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-base font-bold text-foreground">{e.title}</p>
                  <p className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
                    {group && (
                      <>
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[9px]">
                          {group.avatar_url ? <img src={group.avatar_url} alt="" className="h-full w-full object-cover" /> : group.emoji}
                        </span>
                        <span className="font-medium text-foreground">{group.name}</span>
                        {details && <span>·</span>}
                      </>
                    )}
                    <span className="break-words">{details}</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <AvatarGroup size="sm" people={people} viewerIsOrganiser={hosting} friendRank={friendRank} title={e.title} />
                  {summary && <span className="max-w-[110px] truncate text-[11px] text-muted-foreground">{summary}</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
