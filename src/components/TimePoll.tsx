import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Check, Clock, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { mascotSuccessToast } from '@/components/MascotToast';
import { cn } from '@/lib/utils';
import { pollClosed } from '@/lib/api-schemas/poll';
import { useLinkVotes, yesLabel } from '@/hooks/useLinkVotes';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface TimeOption {
  id: string;
  start_time: string;
  end_time: string | null;
}

interface Props {
  eventId: string;
  userId: string | null;
  canManage: boolean;
  pollDeadline?: string | null;
  /** Everyone on the plan, told when the time is set. */
  participantIds: string[];
}

function fmtTime(t: string) {
  const [h, m] = t.split(':');
  const hour = parseInt(h ?? '0');
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
}
const label = (o: TimeOption) => (o.end_time ? `${fmtTime(o.start_time)} – ${fmtTime(o.end_time)}` : fmtTime(o.start_time));
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The times put to a vote while a plan's time is still open: tick what works, the organisers pick the winner. */
export function TimePoll({ eventId, userId, canManage, pollDeadline, participantIds }: Props) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState<TimeOption | null>(null);
  const [busy, setBusy] = useState(false);
  const linkVotes = useLinkVotes(eventId);
  const closed = pollClosed(pollDeadline, localToday());

  const { data: options = [] } = useQuery({
    queryKey: ['time-options', eventId],
    queryFn: async () => {
      const { data } = await supabase
        .from('event_time_options')
        .select('id, start_time, end_time')
        .eq('event_id', eventId)
        .order('start_time');
      return (data || []) as TimeOption[];
    },
  });
  const { data: votes = [] } = useQuery({
    queryKey: ['time-votes', eventId, options.map(o => o.id).join(',')],
    queryFn: async () => {
      const { data } = await supabase
        .from('event_time_votes')
        .select('id, time_option_id, user_id, vote')
        .in('time_option_id', options.map(o => o.id));
      return data || [];
    },
    enabled: options.length > 0,
  });

  if (options.length === 0) return null;

  const toggle = async (optionId: string) => {
    if (!userId || closed) return;
    const mine = votes.find(v => v.time_option_id === optionId && v.user_id === userId);
    const { error } = mine
      ? await supabase.from('event_time_votes').delete().eq('id', mine.id)
      : await supabase.from('event_time_votes').insert({ time_option_id: optionId, user_id: userId, vote: 'yes' });
    if (error) { toast.error(`${error.message} 😕`); return; }
    queryClient.invalidateQueries({ queryKey: ['time-votes', eventId] });
  };

  const confirm = async () => {
    if (!confirming) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from('events')
        .update({ time: confirming.start_time, end_time: confirming.end_time, time_confirmed: true })
        .eq('id', eventId);
      if (error) { toast.error(`${error.message} 😕`); return; }
      const others = participantIds.filter(id => id !== userId);
      if (others.length > 0) {
        await supabase.from('activity_feed').insert(
          others.map(uid => ({ user_id: uid, type: 'time_confirmed', event_id: eventId, source_user_id: userId }))
        );
      }
      mascotSuccessToast('Time confirmed! 🎉');
      queryClient.invalidateQueries({ queryKey: ['events'] });
      setConfirming(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Vote on a time</h2>
        {closed && (
          <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
            <Lock className="h-3 w-3" /> Closed
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {options.map(opt => {
          const yes = votes.filter(v => v.time_option_id === opt.id && v.vote === 'yes');
          const mine = yes.some(v => v.user_id === userId);
          return (
            <div key={opt.id} className="flex items-center justify-between gap-2 rounded-2xl bg-card p-3 shadow-card">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" /> {label(opt)}
                </p>
                <p className="text-xs text-muted-foreground">{yesLabel(yes.length, linkVotes('time', opt.id))}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {canManage && (
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setConfirming(opt)}>
                    Confirm
                  </Button>
                )}
                <button
                  type="button"
                  disabled={closed || !userId}
                  aria-pressed={mine}
                  onClick={() => toggle(opt.id)}
                  className={cn(
                    'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all disabled:opacity-50',
                    mine
                      ? 'bg-status-confirmed/15 text-status-confirmed ring-2 ring-status-confirmed/40'
                      : 'bg-secondary text-muted-foreground hover:bg-status-confirmed/10 hover:text-status-confirmed',
                  )}
                >
                  <Check className="h-3 w-3" /> Works
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <AlertDialog open={!!confirming} onOpenChange={o => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Set {confirming && label(confirming)} as the time?</AlertDialogTitle>
            <AlertDialogDescription>This closes the time poll and notifies everyone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirm(); }} disabled={busy}>
              {busy ? 'Confirming...' : 'Confirm time'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
