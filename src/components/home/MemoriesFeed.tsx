import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, MapPin, ArrowUpRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { DbEventWithCreator } from '@/hooks/useEvents';
import { AvatarGroup } from '@/components/AvatarGroup';
import { CalMascot } from '@/components/CalMascot';
import { personName } from '@/lib/personName';
import { cn } from '@/lib/utils';

const stickers = ['bg-lilac', 'bg-secondary', 'bg-peach', 'bg-accent'];

export function MemoriesFeed({ events, userId, friendRank }: {
  events: DbEventWithCreator[]; userId: string | null; friendRank: Record<string, number>;
}) {
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(new Set());
  const recent = events.slice(0, 8);
  const ids = recent.map(e => e.id);
  const { data: photos = [], isLoading, isError } = useQuery({
    queryKey: ['home-memory-photos', ids],
    enabled: ids.length > 0 && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('event_photos').select('id, event_id, storage_path')
        .in('event_id', ids).order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(photo => ({ ...photo,
        url: supabase.storage.from('event-photos').getPublicUrl(photo.storage_path).data.publicUrl,
      }));
    },
  });

  return (
    <section aria-labelledby="memories-heading" className="mt-8">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="memories-heading" className="text-xl font-bold">Memories</h2>
        <Camera className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      </div>
      {recent.length === 0 ? (
        <div className="py-6 text-center">
          <CalMascot mood="sleepy" size={96} className="mx-auto mb-3" />
          <p className="font-semibold">Good times go here.</p>
          <p className="mt-1 text-sm text-muted-foreground">Your past hangouts and shared photos will show up here.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {isError && <p role="status" className="text-sm text-muted-foreground">Photos couldn’t load. Your hangouts are still here.</p>}
          {recent.map((event, index) => {
            const eventPhotos = photos.filter(p => p.event_id === event.id && !failedPhotos.has(p.id));
            const date = new Date(event.date + 'T00:00:00');
            const people = [
              { id: event.created_by, name: personName(event.creator_profile), avatarUrl: event.creator_profile?.avatar_url, status: event.creator_rsvp || 'confirmed' },
              ...event.participants.map(p => ({ id: p.user_id, name: personName(p.profile), avatarUrl: p.profile?.avatar_url, status: p.status })),
            ].filter(p => p.status === 'confirmed');
            return (
              <article key={event.id} className="overflow-hidden rounded-3xl border border-border bg-card shadow-card">
                <Link to={`/event/${event.id}`} aria-label={`Open memory: ${event.title}`} className="block">
                  {eventPhotos.length > 0 ? (
                    <div className="relative aspect-[4/3] bg-muted">
                      <img src={eventPhotos[0].url} alt={`${event.title} shared memory`} loading="lazy" className="h-full w-full object-cover"
                        onError={() => { const id = eventPhotos[0]?.id; if (id) setFailedPhotos(current => new Set([...current, id])); }} />
                      <span className="absolute left-4 top-4 rounded-full bg-card px-3 py-1.5 text-xs font-bold text-card-foreground shadow-card">
                        {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      {eventPhotos.length > 1 && <span className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-card-foreground"><Camera className="h-3.5 w-3.5" />{eventPhotos.length} photos</span>}
                    </div>
                  ) : (
                    <div className={cn('flex items-center gap-4 px-5 py-7 text-foreground', stickers[index % stickers.length])}>
                      <span className="text-5xl" aria-hidden="true">{event.emoji || '🎉'}</span>
                      <div>
                        <p className="text-xs font-bold uppercase">{date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
                        <p className="mt-1 text-2xl font-bold leading-tight break-words">{event.title}</p>
                      </div>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-3 px-4 pt-4">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold break-words">{event.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
                      {event.location && <p className="mt-1 flex items-start gap-1 text-sm text-muted-foreground"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{event.location}</p>}
                    </div>
                    <ArrowUpRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </div>
                </Link>
                <div className="px-4 pb-4 pt-3">
                  <AvatarGroup people={people} size="sm" showSummary viewerIsOrganiser={false} friendRank={friendRank} title={event.title} />
                  {isLoading && <p className="mt-2 text-xs text-muted-foreground">Loading photos…</p>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}