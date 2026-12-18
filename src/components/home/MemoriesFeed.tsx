import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from '@/lib/router-compat';
import { Camera, Check, ChevronLeft, ChevronRight, Download, Loader2, X } from 'lucide-react';
import JSZip from 'jszip';
import { supabase } from '@/integrations/supabase/client';
import type { DbEventWithCreator } from '@/hooks/useEvents';
import { AvatarGroup } from '@/components/AvatarGroup';
import { CalMascot } from '@/components/CalMascot';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { deliverFile } from '@/lib/download';
import { personName } from '@/lib/personName';
import { cn } from '@/lib/utils';

const stickers = ['bg-lilac', 'bg-secondary', 'bg-peach', 'bg-accent'];
type Photo = { id: string; event_id: string; url: string };

function Collage({ photos, variant, title, onFail }: { photos: Photo[]; variant: number; title: string; onFail: (id: string) => void }) {
  const img = (p: Photo, cls: string, rot = 0) => (
    <img key={p.id} src={p.url} alt={`Photo from ${title}`} loading="lazy" onError={() => onFail(p.id)}
      style={{ transform: `rotate(${rot}deg)` }}
      className={cn('absolute rounded-2xl object-cover shadow-sticker ring-4 ring-card bg-muted', cls)} />
  );
  const [a, b, c] = photos;
  if (!a) return null;
  if (photos.length === 1 || !b) return <div className="relative aspect-[4/3]">{img(a, 'inset-0 h-full w-full ring-0')}</div>;
  if (photos.length === 2 || !c) return (
    <div className="relative aspect-[4/3]">
      {img(a, variant % 2 ? 'right-0 top-0 h-[85%] w-[68%]' : 'left-0 top-0 h-[85%] w-[68%]', variant % 2 ? 2 : -2)}
      {img(b, variant % 2 ? 'bottom-0 left-2 h-[55%] w-[42%]' : 'bottom-0 right-2 h-[55%] w-[42%]', variant % 2 ? -5 : 5)}
    </div>
  );
  const allLayouts = [
    ['left-0 top-0 h-full w-[64%]', 'right-0 top-0 h-[48%] w-[38%]', 'right-1 bottom-0 h-[48%] w-[38%]'],
    ['right-0 top-0 h-[78%] w-[70%]', 'left-0 top-[8%] h-[46%] w-[36%]', 'left-[14%] bottom-0 h-[40%] w-[34%]'],
    ['left-[6%] top-0 h-[72%] w-[60%]', 'right-0 top-[18%] h-[50%] w-[40%]', 'left-0 bottom-0 h-[34%] w-[42%]'],
  ] as const;
  const allRots = [[-2, 4, -3], [2, -5, 6], [-1, 5, -6]] as const;
  const layouts = allLayouts[variant % 3] ?? allLayouts[0];
  const rots = allRots[variant % 3] ?? allRots[0];
  return (
    <div className="relative aspect-[4/3]">
      {img(a, layouts[0], rots[0])}{img(b, layouts[1], rots[1])}{img(c, layouts[2], rots[2])}
    </div>
  );
}

export function MemoriesFeed({ events, userId, friendRank }: {
  events: DbEventWithCreator[]; userId: string | null; friendRank: Record<string, number>;
}) {
  const [viewer, setViewer] = useState<{ photos: Photo[]; index: number; title: string } | null>(null);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState(false);

  const closeViewer = () => { setViewer(null); setSelecting(false); setSelected(new Set()); };

  const downloadSelected = async () => {
    if (!viewer || selected.size === 0 || downloading) return;
    setDownloading(true);
    try {
      const picks = viewer.photos.filter(p => selected.has(p.id));
      const blobs = await Promise.all(picks.map(async p => {
        const res = await fetch(p.url);
        if (!res.ok) throw new Error('fetch failed');
        return res.blob();
      }));
      const slug = viewer.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'memories';
      const only = blobs[0];
      if (blobs.length === 1 && only) {
        const ext = only.type.split('/')[1] || 'jpg';
        await deliverFile(only, `${slug}-photo.${ext}`);
      } else {
        const zip = new JSZip();
        blobs.forEach((b, i) => {
          const ext = b.type.split('/')[1] || 'jpg';
          zip.file(`${slug}-${String(i + 1).padStart(2, '0')}.${ext}`, b);
        });
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        await deliverFile(blob, `${slug}-photos.zip`);
      }
      closeViewer();
    } catch {
      // keep the viewer open so the user can retry
    } finally {
      setDownloading(false);
    }
  };
  const recent = events.slice(0, 8);
  const ids = recent.map(e => e.id);
  const { data: allPhotos = [], isError } = useQuery({
    queryKey: ['home-memory-photos', ids],
    enabled: ids.length > 0 && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('event_photos').select('id, event_id, storage_path')
        .in('event_id', ids).order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(p => ({ id: p.id, event_id: p.event_id,
        url: supabase.storage.from('event-photos').getPublicUrl(p.storage_path).data.publicUrl }));
    },
  });

  const photos = allPhotos.filter(p => !failed.has(p.id));
  const withPhotos = recent.filter(e => photos.some(p => p.event_id === e.id));
  const prompt = recent.find(e => !photos.some(p => p.event_id === e.id));
  const cur = viewer?.photos[viewer.index];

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
          <p className="mt-1 text-sm text-muted-foreground">Photos from your hangouts will show up here.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {isError && <p role="status" className="text-sm text-muted-foreground">Photos couldn’t load right now.</p>}
          {withPhotos.map((event, index) => {
            const ep = photos.filter(p => p.event_id === event.id);
            const date = new Date(event.date + 'T00:00:00');
            const people = [
              { id: event.created_by, name: personName(event.creator_profile), avatarUrl: event.creator_profile?.avatar_url, status: event.creator_rsvp || 'confirmed' },
              ...event.participants.map(p => ({ id: p.user_id, name: personName(p.profile), avatarUrl: p.profile?.avatar_url, status: p.status })),
            ].filter(p => p.status === 'confirmed');
            return (
              <article key={event.id}>
                <button type="button" className="block w-full text-left" aria-label={`View photos from ${event.title}`}
                  onClick={() => setViewer({ photos: ep, index: 0, title: event.title })}>
                  <div className="relative">
                    <Collage photos={ep.slice(0, 3)} variant={index} title={event.title} onFail={id => setFailed(f => new Set([...f, id]))} />
                    {ep.length > 3 && <span className="absolute bottom-3 right-3 z-10 rounded-full bg-foreground px-3 py-1 text-xs font-bold text-background">+{ep.length - 3}</span>}
                  </div>
                </button>
                <div className="mt-3 flex items-center gap-3">
                  <span className={cn('shrink-0 rounded-full px-3 py-1 text-xs font-bold uppercase text-foreground', stickers[index % 4])}>
                    {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                  <Link to={`/event/${event.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold">{event.title}</Link>
                  <AvatarGroup people={people} size="sm" viewerIsOrganiser={false} friendRank={friendRank} title={event.title} />
                </div>
              </article>
            );
          })}
          {prompt && (
            <Link to={`/event/${prompt.id}`} className="flex items-center gap-4 rounded-3xl border-2 border-dashed border-border p-5">
              <div className="relative shrink-0">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted"><Camera className="h-6 w-6" /></span>
                <CalMascot mood="wink" size={36} className="absolute -right-3 -top-3" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold">Got photos from {prompt.title}?</p>
                <p className="mt-0.5 text-sm text-muted-foreground">Tap to add the first memory.</p>
              </div>
            </Link>
          )}
        </div>
      )}
      <Dialog open={!!viewer} onOpenChange={o => !o && closeViewer()}>
        <DialogContent className="max-w-lg border-0 bg-foreground p-0 text-background [&>button]:hidden">
          <DialogTitle className="sr-only">{viewer?.title}</DialogTitle>
          {viewer && selecting ? (
            <div className="flex max-h-[85vh] flex-col">
              <div className="flex items-center justify-between p-3">
                <button onClick={() => { setSelecting(false); setSelected(new Set()); }} className="rounded-full bg-background/15 px-4 py-2 text-sm font-semibold">Cancel</button>
                <p className="text-sm font-semibold">{selected.size} selected</p>
                <button
                  onClick={() => setSelected(selected.size === viewer.photos.length ? new Set() : new Set(viewer.photos.map(p => p.id)))}
                  className="rounded-full bg-background/15 px-4 py-2 text-sm font-semibold">
                  {selected.size === viewer.photos.length ? 'None' : 'All'}
                </button>
              </div>
              <div className="grid flex-1 grid-cols-3 gap-1 overflow-y-auto px-3">
                {viewer.photos.map(p => {
                  const on = selected.has(p.id);
                  return (
                    <button key={p.id} type="button" aria-pressed={on} aria-label={`Select photo from ${viewer.title}`}
                      onClick={() => setSelected(s => { const n = new Set(s); on ? n.delete(p.id) : n.add(p.id); return n; })}
                      className="relative aspect-square overflow-hidden rounded-xl">
                      <img src={p.url} alt="" className={cn('h-full w-full object-cover transition', on && 'opacity-60')} />
                      <span className={cn('absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-background',
                        on ? 'bg-secondary text-foreground' : 'bg-foreground/40')}>
                        {on && <Check className="h-4 w-4" />}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="p-3">
                <button disabled={selected.size === 0 || downloading} onClick={downloadSelected}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-secondary font-bold text-foreground disabled:opacity-40">
                  {downloading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
                  {downloading ? 'Preparing…' : `Download ${selected.size > 0 ? `(${selected.size})` : ''}`}
                </button>
              </div>
            </div>
          ) : cur && viewer && (
            <div className="relative">
              <img src={cur.url} alt={`Photo from ${viewer.title}`} className="max-h-[80vh] w-full rounded-lg object-contain" />
              <button aria-label="Close" onClick={closeViewer} className="absolute right-2 top-2 rounded-full bg-foreground/70 p-2"><X className="h-5 w-5" /></button>
              <button aria-label="Select photos to download" onClick={() => setSelecting(true)}
                className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-foreground/70 px-3 py-2 text-sm font-semibold">
                <Download className="h-4 w-4" /> Select
              </button>
              {viewer.photos.length > 1 && <>
                <button aria-label="Previous photo" onClick={() => setViewer({ ...viewer, index: (viewer.index - 1 + viewer.photos.length) % viewer.photos.length })} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-foreground/70 p-2"><ChevronLeft className="h-5 w-5" /></button>
                <button aria-label="Next photo" onClick={() => setViewer({ ...viewer, index: (viewer.index + 1) % viewer.photos.length })} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-foreground/70 p-2"><ChevronRight className="h-5 w-5" /></button>
              </>}
              <p className="p-3 text-center text-sm">{viewer.title} · {viewer.index + 1}/{viewer.photos.length}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
