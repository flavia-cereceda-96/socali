import { useRef, useState, useEffect } from 'react';
import { SafetyMenu } from '@/components/SafetyMenu';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { motion } from 'framer-motion';
import { Check, Download, ImagePlus, Trash2, X } from 'lucide-react';
import JSZip from 'jszip';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { deliverFile } from '@/lib/download';

interface EventPhotosProps {
  eventId: string;
  eventTitle?: string;
}

export const EventPhotos = ({ eventId, eventTitle }: EventPhotosProps) => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState(false);

  const { data: photos = [], isLoading } = useQuery({
    queryKey: ['event-photos', eventId],
    queryFn: async () => {
      const { data } = await supabase
        .from('event_photos')
        .select('*')
        .eq('event_id', eventId)
        .order('created_at', { ascending: false });

      if (!data || data.length === 0) return [];

      const userIds = [...new Set(data.map(p => p.user_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, username, display_name')
        .in('user_id', userIds);

      const profileMap = new Map((profiles || []).map(p => [p.user_id, p.username]));

      return data.map(p => ({
        ...p,
        username: profileMap.get(p.user_id) || 'Unknown',
        url: supabase.storage.from('event-photos').getPublicUrl(p.storage_path).data.publicUrl,
      }));
    },
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop();
        const path = `${user.id}/${eventId}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from('event-photos')
          .upload(path, file);

        if (uploadErr) { toast.error(uploadErr.message); continue; }

        const { error: insertErr } = await supabase.from('event_photos').insert({
          event_id: eventId,
          user_id: user.id,
          storage_path: path,
        });

        if (insertErr) toast.error(insertErr.message);
      }

      toast.success('Photos uploaded! 📸');
      queryClient.invalidateQueries({ queryKey: ['event-photos', eventId] });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (photoId: string, storagePath: string) => {
    await supabase.storage.from('event-photos').remove([storagePath]);
    const { error } = await supabase.from('event_photos').delete().eq('id', photoId);
    if (error) { toast.error(error.message); return; }
    queryClient.invalidateQueries({ queryKey: ['event-photos', eventId] });
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const exitSelect = () => { setSelecting(false); setSelected(new Set()); };

  const downloadSelected = async () => {
    if (selected.size === 0 || downloading) return;
    setDownloading(true);
    try {
      const picks = photos.filter(p => selected.has(p.id));
      const blobs: { blob: Blob; ext: string }[] = [];
      for (const p of picks) {
        const res = await fetch(p.url);
        if (!res.ok) throw new Error('fetch failed');
        blobs.push({ blob: await res.blob(), ext: p.storage_path.split('.').pop() || 'jpg' });
      }
      const slug = (eventTitle || 'plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plan';
      const only = blobs[0];
      if (blobs.length === 1 && only) {
        await deliverFile(only.blob, `${slug}-photo.${only.ext}`);
      } else {
        const zip = new JSZip();
        blobs.forEach((b, i) => zip.file(`${slug}-${String(i + 1).padStart(2, '0')}.${b.ext}`, b.blob));
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        await deliverFile(blob, `${slug}-photos.zip`);
      }
      exitSelect();
    } catch {
      toast.error("Couldn't download — try again 😕");
    } finally {
      setDownloading(false);
    }
  };

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id || null)); }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {selecting
            ? `${selected.size} selected`
            : <>Photos {photos.length > 0 && `(${photos.length})`}</>}
        </h2>
        <div className="flex items-center gap-2">
          {selecting ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelected(selected.size === photos.length ? new Set() : new Set(photos.map(p => p.id)))}
              >
                {selected.size === photos.length ? 'None' : 'All'}
              </Button>
              <Button size="sm" variant="outline" onClick={exitSelect}>Done</Button>
            </>
          ) : (
            <>
              {photos.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setSelecting(true)}>
                  Select
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="gap-1.5"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {uploading ? 'Uploading...' : 'Add'}
              </Button>
            </>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleUpload}
        />
      </div>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">Loading photos...</p>
      ) : photos.length === 0 ? (
        <p className="text-xs text-muted-foreground">No photos yet — add some memories!</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo, i) => {
            const on = selected.has(photo.id);
            return (
              <motion.div
                key={photo.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.05 }}
                className="group relative aspect-square overflow-hidden rounded-xl cursor-pointer"
                onClick={() => (selecting ? toggleSelect(photo.id) : setLightbox(photo.url))}
              >
                <img
                  src={photo.url}
                  alt={`Photo by ${photo.username}`}
                  className={`h-full w-full object-cover transition-all group-hover:scale-105 ${selecting && on ? 'opacity-60 scale-95' : ''}`}
                />
                {selecting ? (
                  <span
                    className={`absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-xs transition-colors ${
                      on ? 'border-primary bg-primary text-primary-foreground' : 'border-white bg-black/25'
                    }`}
                    aria-label={on ? 'Deselect photo' : 'Select photo'}
                  >
                    {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                ) : (
                  <>
                    <div className="absolute bottom-1 right-1 rounded-md bg-card"><SafetyMenu type="event_photo" contentId={photo.id} authorId={photo.user_id} currentUserId={currentUserId} /></div>
                    {currentUserId === photo.user_id && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(photo.id, photo.storage_path); }}
                        className="absolute top-1 right-1 rounded-full bg-black/50 p-1 opacity-0 group-hover:opacity-100 transition-opacity text-white hover:bg-destructive"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Select-mode action bar (iPhone Photos style) */}
      {selecting && (
        <div className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-full bg-foreground px-5 py-3 text-background shadow-xl">
          <span className="text-sm font-semibold">
            {selected.size === 0 ? 'Select photos' : `${selected.size} Photo${selected.size === 1 ? '' : 's'} Selected`}
          </span>
          <button
            disabled={selected.size === 0 || downloading}
            onClick={downloadSelected}
            className="flex h-11 items-center gap-2 rounded-full bg-mint-strong px-4 text-sm font-bold text-foreground disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            {downloading ? 'Preparing…' : 'Download'}
          </button>
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 text-white/80 hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightbox}
            alt="Full size"
            className="max-h-[85vh] max-w-full rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
};
