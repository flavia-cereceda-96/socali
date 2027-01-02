import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mascotSuccessToast } from '@/components/MascotToast';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { MAX_DATE_OPTIONS, MAX_IDEAS, MAX_TIME_OPTIONS, leaders, voteShare, worksFor, type Ballot } from '@/lib/api-schemas/poll';
import { cn } from '@/lib/utils';

type Kind = 'date' | 'time' | 'what';
type Option = { id: string; kind: Kind; label: string; yesCount: number; mine: boolean; addedByMe: boolean };
type Pick = { ids: string[]; none: boolean };
type Progress = { myMissing?: string[]; partial?: number; none?: Partial<Record<Kind, number>>; partialVoters?: { userId?: string | null; missing?: string[] }[]; voted?: number; people?: number; iVoted?: boolean; missingIds?: string[]; ballots?: { d?: string[]; t?: string[]; w?: string[] }[] };

interface Props {
  eventId: string;
  userId: string | null;
  canManage: boolean;
  isCreator: boolean;
  organiserName: string;
  /** open: the group votes. set: the organisers settled it and people say if they're going. */
  status: 'open' | 'set';
  deadline: string | null;
  guestsCanAdd: boolean;
  ideasMulti: boolean;
  dateOpen: boolean;
  timeOpen: boolean;
  ideaOpen: boolean;
  /** The caller's own answer to the plan. */
  myStatus: string;
  names: Record<string, string>;
  onRsvp: (value: 'confirmed' | 'declined') => void;
}

const day = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);
const votes = (n: number) => (n === 1 ? '1 vote' : `${n} votes`);
const QUESTIONS: Record<Kind, { title: string; heading: string; add: string; limit: number }> = {
  date: { title: 'Which days work for you?', heading: 'The day', add: '+ Add a day', limit: MAX_DATE_OPTIONS },
  time: { title: 'What time works for you?', heading: 'The time', add: '+ Add a time', limit: MAX_TIME_OPTIONS },
  what: { title: 'What should we do?', heading: 'What to do', add: '+ Add an idea', limit: MAX_IDEAS },
};

function Bar({ yes, voted, label }: { yes: number; voted: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(voted, yes, 1)}
      aria-valuenow={yes}
      className="h-1.5 flex-1 overflow-hidden rounded-full bg-primary/15"
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(voteShare(yes, voted) * 100)}%` }} />
    </div>
  );
}

/**
 * The poll on a plan's page, in two phases. While it is open the group votes, all questions sent together, and
 * nobody is asked if they're going. Once the organisers set the plan, people who haven't answered are asked.
 */
export function PlanPoll(props: Props) {
  const { eventId, userId, canManage, status } = props;
  const queryClient = useQueryClient();
  const [picks, setPicks] = useState<Record<Kind, Pick>>({ date: { ids: [], none: false }, time: { ids: [], none: false }, what: { ids: [], none: false } });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState<Kind | null>(null);
  const [form, setForm] = useState({ date: '', endDate: '', start: '18:00', end: '', title: '' });
  const [picking, setPicking] = useState(false);
  const [winner, setWinner] = useState<Record<Kind, string | null>>({ date: null, time: null, what: null });

  const { data, refetch } = useQuery({
    queryKey: ['plan-poll', eventId, userId],
    enabled: !!userId,
    queryFn: async () => {
      const [dates, times, ideas, counts, progress, closed] = await Promise.all([
        supabase.from('event_date_options').select('id, proposed_date, end_date, start_time, end_time, suggested_by').eq('event_id', eventId).order('proposed_date').order('id'),
        supabase.from('event_time_options').select('id, start_time, end_time, suggested_by').eq('event_id', eventId).order('start_time').order('id'),
        supabase.from('event_what_options').select('id, title, suggested_by, suggested_by_guest').eq('event_id', eventId).order('created_at').order('id'),
        supabase.rpc('plan_poll_votes', { _event_id: eventId }),
        supabase.rpc('plan_poll_progress', { _event_id: eventId }),
        supabase.rpc('plan_polls_closed', { _event_id: eventId }),
      ]);
      const dateIds = (dates.data ?? []).map(o => o.id);
      const timeIds = (times.data ?? []).map(o => o.id);
      const whatIds = (ideas.data ?? []).map(o => o.id);
      const [myDates, myTimes, myIdeas] = await Promise.all([
        dateIds.length ? supabase.from('event_date_votes').select('date_option_id').eq('user_id', userId ?? '').eq('vote', 'yes').in('date_option_id', dateIds) : { data: [] },
        timeIds.length ? supabase.from('event_time_votes').select('time_option_id').eq('user_id', userId ?? '').eq('vote', 'yes').in('time_option_id', timeIds) : { data: [] },
        whatIds.length ? supabase.from('event_what_votes').select('what_option_id').eq('user_id', userId ?? '').eq('vote', 'yes').in('what_option_id', whatIds) : { data: [] },
      ]);
      const mine = new Set([
        ...(myDates.data ?? []).map(v => v.date_option_id),
        ...(myTimes.data ?? []).map(v => v.time_option_id),
        ...(myIdeas.data ?? []).map(v => v.what_option_id),
      ]);
      const count = new Map((counts.data ?? []).map(c => [`${c.kind}:${c.option_id}`, c.votes]));
      const option = (kind: Kind, id: string, label: string, by: string | null, byGuest = false): Option => ({
        id,
        kind,
        label,
        yesCount: count.get(`${kind}:${id}`) ?? 0,
        mine: mine.has(id),
        addedByMe: !byGuest && !!by && by === userId && !props.isCreator,
      });
      return {
        date: (dates.data ?? []).map(o => {
          const days = o.end_date && o.end_date > o.proposed_date ? `${day(o.proposed_date)} – ${day(o.end_date)}` : day(o.proposed_date);
          return option('date', o.id, o.start_time ? `${days}, ${hhmm(o.start_time)}` : days, o.suggested_by);
        }),
        time: (times.data ?? []).map(o => option('time', o.id, o.end_time ? `${hhmm(o.start_time)} – ${hhmm(o.end_time)}` : (hhmm(o.start_time) ?? ''), o.suggested_by)),
        what: (ideas.data ?? []).map(o => option('what', o.id, o.title, o.suggested_by, !!o.suggested_by_guest)),
        progress: (progress.data ?? {}) as Progress,
        closed: closed.data === true,
      };
    },
  });

  // The ticks start from the votes already sent, once.
  const seeded = useRef(false);
  useEffect(() => {
    if (!data || seeded.current) return;
    seeded.current = true;
    // A question they passed last time stays empty; one they answered without a tick was "None of these".
    const from = (kind: Kind, options: Option[]): Pick => {
      const ids = options.filter(o => o.mine).map(o => o.id);
      return { ids, none: !!data.progress.iVoted && ids.length === 0 && !(data.progress.myMissing ?? []).includes(kind) };
    };
    setPicks({ date: from('date', data.date), time: from('time', data.time), what: from('what', data.what) });
  }, [data]);

  if (!data || !userId) return null;

  const kinds: Kind[] =
    status === 'open'
      ? (['date', 'time', 'what'] as const).filter(k => (k === 'date' ? props.dateOpen : k === 'time' ? props.timeOpen : props.ideaOpen) && data[k].length > 0)
      : [];
  const voted = data.progress.voted ?? 0;
  const people = data.progress.people ?? 0;
  const iVoted = data.progress.iVoted === true;
  const declined = !props.isCreator && props.myStatus === 'declined';
  const refresh = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ['events'] });
  };
  const WORDS: Record<Kind, string> = { date: 'the day', time: 'the time', what: 'what to do' };
  const words = (list: string[] | undefined) => {
    const named = kinds.filter(kind => (list ?? []).includes(kind)).map(kind => WORDS[kind]);
    return named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : (named[0] ?? '');
  };
  // Questions the caller passed without an answer when they voted.
  const myLeft = data.closed ? '' : words(data.progress.myMissing);
  // Organisers see who voted on some questions only. People who voted by link show as a count.
  const partialLines = (data.progress.partialVoters ?? []).flatMap(v =>
    v.userId && words(v.missing) ? [`${props.names[v.userId] ?? 'Someone'} hasn't voted on ${words(v.missing)} yet.`] : [],
  );
  const card = 'rounded-3xl bg-card p-5 shadow-card';

  // Once the plan is set: the question comes back to people who haven't answered.
  if (status === 'set') {
    if (props.isCreator || props.myStatus === 'confirmed' || props.myStatus === 'declined') return null;
    return (
      <section className="rounded-3xl p-5" style={{ backgroundColor: 'hsl(var(--accent-soft))' }}>
        <h2 className="text-xl font-bold">The date is set. Are you going?</h2>
        <div className="mt-3 flex gap-3">
          <Button className="h-12 flex-1 rounded-2xl font-bold" onClick={() => props.onRsvp('confirmed')}>
            Going
          </Button>
          <Button variant="outline" className="h-12 flex-1 rounded-2xl border-0 bg-card font-bold" onClick={() => props.onRsvp('declined')}>
            Can't go
          </Button>
        </div>
      </section>
    );
  }

  const results = (
    <div>
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold">{canManage ? 'Votes so far' : 'So far'}</h3>
        <p className="text-xs text-muted-foreground">
          {voted} of {people} voted
        </p>
      </div>
      {kinds.map(kind => {
        const sorted = data[kind].map((o, at) => ({ o, at })).sort((a, b) => b.o.yesCount - a.o.yesCount || a.at - b.at);
        return (
          <div key={kind} className="mt-3">
            <p className="text-xs text-muted-foreground">{QUESTIONS[kind].heading}</p>
            {sorted.map(({ o }, i) => (
              <div key={o.id} className="mt-1.5 flex items-center gap-3">
                <span className={cn('flex-1 text-sm', i === 0 && o.yesCount > 0 && 'font-bold')}>{o.label}</span>
                <Bar yes={o.yesCount} voted={voted} label={`${o.label}, ${votes(o.yesCount)}`} />
                <span className="w-5 text-right text-sm">{o.yesCount}</span>
                {canManage && data[kind].length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Remove ${o.label}`}
                    className="flex h-11 w-11 items-center justify-center text-muted-foreground"
                    onClick={() => void removeOption(o)}
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            ))}
            {(data.progress.none?.[kind] ?? 0) > 0 ? (
              <div className="mt-1.5 flex items-center gap-3 text-sm text-muted-foreground" aria-label={`None of these, ${votes(data.progress.none?.[kind] ?? 0)}`}>
                <span className="flex-1">None of these</span>
                <span className="w-5 text-right">{data.progress.none?.[kind]}</span>
              </div>
            ) : null}
          </div>
        );
      })}
      {!data.closed && (data.progress.partial ?? 0) > 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">
          {canManage && partialLines.length > 0
            ? partialLines.join(' ')
            : data.progress.partial === 1
              ? '1 person still has a question left.'
              : `${data.progress.partial} people still have questions left.`}
        </p>
      ) : null}
    </div>
  );

  async function removeOption(option: Option) {
    if (!window.confirm(`Remove "${option.label}" from the vote, with the votes it got?`)) return;
    const { error } = await supabase.rpc('remove_poll_option', { _kind: option.kind, _option_id: option.id });
    if (error) {
      toast.error(`${error.code === 'P0001' ? error.message : "That didn't go through. Try again."} 😕`);
      return;
    }
    setPicks(all => ({ ...all, [option.kind]: { ...all[option.kind], ids: all[option.kind].ids.filter(id => id !== option.id) } }));
    toast.success('Option removed 🗑️');
    await refresh();
  }

  const send = async () => {
    setBusy(true);
    setProblem(null);
    const still = (kind: Kind) => picks[kind].ids.filter(id => data[kind].some(o => o.id === id));
    const { error } = await supabase.rpc('send_poll_answers', {
      _event_id: eventId,
      _date_ids: still('date'),
      _time_ids: still('time'),
      _what_ids: still('what'),
      // A question left untouched is not answered; "None of these" is.
      _answered: kinds.filter(kind => still(kind).length > 0 || picks[kind].none),
    });
    setBusy(false);
    if (error) {
      // The ticks stay, ready to send again.
      setProblem(error.code === 'P0001' ? error.message : "Your votes weren't sent. Check your connection and try again.");
      if (error.code === 'P0001') await refresh();
      return;
    }
    setEditing(false);
    mascotSuccessToast('Your votes are in! 🗳️');
    await refresh();
  };

  const addOption = async (kind: Kind) => {
    setProblem(null);
    const { data: id, error } = await supabase.rpc('add_poll_option', {
      _event_id: eventId,
      _kind: kind,
      ...(kind === 'date' ? { _date: form.date, ...(form.endDate && form.endDate > form.date ? { _end_date: form.endDate } : {}) } : {}),
      ...(kind === 'time' ? { _start_time: form.start, ...(form.end ? { _end_time: form.end } : {}) } : {}),
      ...(kind === 'what' ? { _title: form.title.trim() } : {}),
    });
    if (error || !id) {
      setProblem(error?.code === 'P0001' ? error.message : "That option wasn't added. Try again.");
      return;
    }
    // What someone adds works for them: it comes ticked.
    const single = kind === 'what' && !props.ideasMulti;
    setPicks(all => ({ ...all, [kind]: { ids: single ? [id] : [...all[kind].ids, id], none: false } }));
    setAdding(null);
    setForm({ date: '', endDate: '', start: '18:00', end: '', title: '' });
    await refresh();
  };

  const openPicker = () => {
    setWinner({ date: leaders(data.date).preselect, time: leaders(data.time).preselect, what: leaders(data.what).preselect });
    setPicking(true);
  };
  const complete = kinds.every(kind => !!winner[kind]);
  const ballots: Ballot[] = (data.progress.ballots ?? []).map(b => ({ dateIds: b.d ?? [], timeIds: b.t ?? [], ideaIds: b.w ?? [] }));
  const setPlan = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('set_plan_from_poll', {
      _event_id: eventId,
      ...(kinds.includes('date') && winner.date ? { _date_option_id: winner.date } : {}),
      ...(kinds.includes('time') && winner.time ? { _time_option_id: winner.time } : {}),
      ...(kinds.includes('what') && winner.what ? { _what_option_id: winner.what } : {}),
    });
    setBusy(false);
    if (error) {
      toast.error(`${error.code === 'P0001' ? error.message : "The plan wasn't set. Try again."} 😕`);
      return;
    }
    setPicking(false);
    mascotSuccessToast("It's set! Everyone is asked if they're going 🎉");
    await refresh();
  };

  const missing = (data.progress.missingIds ?? []).map(id => props.names[id] ?? 'Someone');
  const deadlineLine = props.deadline ? `Voting closes ${day(props.deadline)}` : 'Voting is open';
  const showVote = !data.closed && !declined && (!iVoted || editing);
  const field = 'h-11 w-full rounded-xl bg-secondary/60 px-3 text-base';

  return (
    <section className="space-y-4">
      {canManage ? (
        <div className={cn(card, 'bg-primary/10')}>
          <h2 className="text-lg font-bold">
            {voted} of {people} voted
          </h2>
          <p className="mt-1 text-sm">
            {data.closed
              ? 'Voting is closed. Pick the winners to set the plan.'
              : missing.length > 0
                ? `Waiting for ${missing.join(', ')}. ${deadlineLine}.`
                : people > 0
                  ? `${(data.progress.partial ?? 0) > 0 ? 'Everyone has voted, but not on everything' : 'Everyone has voted'}. ${deadlineLine}.`
                  : `${deadlineLine}.`}
          </p>
          <Button className="mt-3 h-12 w-full rounded-2xl font-bold" onClick={openPicker}>
            Pick the winners
          </Button>
        </div>
      ) : data.closed ? (
        <div className={card} role="status">
          <p className="font-bold">Voting is closed. {props.organiserName} is picking the plan.</p>
        </div>
      ) : declined ? (
        <div className={card}>
          <p className="font-bold">You said you can't make it.</p>
          <p className="mt-1 text-sm text-muted-foreground">Changed your mind? Your vote brings you back in.</p>
          <Button className="mt-3 h-12 w-full rounded-2xl font-bold" onClick={() => props.onRsvp('confirmed')}>
            Vote after all
          </Button>
        </div>
      ) : iVoted && !editing ? (
        <div className="rounded-3xl bg-secondary p-5" role="status">
          <p className="flex items-center gap-2 font-bold">
            <Check className="h-4 w-4" /> {myLeft ? 'You still have a vote to give' : 'Your votes are in'}
          </p>
          <p className="mt-1 text-sm">
            {myLeft
              ? `You haven't voted on ${myLeft} yet. Use "Change my votes" to finish.`
              : `When voting closes and ${props.organiserName} sets the plan, you say if you're going.`}
          </p>
        </div>
      ) : (
        <div className="rounded-3xl p-5" style={{ backgroundColor: 'hsl(var(--accent-soft))' }}>
          <h2 className="text-xl font-bold">Your vote is needed</h2>
          <p className="mt-1 text-sm">
            {props.organiserName} is asking the group. {deadlineLine}. You say if you're going once the plan is set.
          </p>
        </div>
      )}

      {showVote ? (
        <div className={cn(card, 'space-y-5')}>
          {kinds.map(kind => {
            const multi = kind !== 'what' || props.ideasMulti;
            const pick = picks[kind];
            const set = (next: Pick) => {
              setProblem(null);
              setPicks(all => ({ ...all, [kind]: next }));
            };
            const canAdd =
              data[kind].length < QUESTIONS[kind].limit && (canManage || (props.guestsCanAdd && !data[kind].some(o => o.addedByMe)));
            return (
              <fieldset key={kind}>
                <legend className="text-lg font-bold">{QUESTIONS[kind].title}</legend>
                <p className="text-xs text-muted-foreground">
                  {multi ? (kind === 'what' ? 'Pick as many as you like.' : 'Tick every one that works.') : 'Pick the one you like best.'}
                </p>
                <div className="mt-2 space-y-2">
                  {data[kind].map(o => {
                    const on = pick.ids.includes(o.id);
                    return (
                      <div key={o.id} className={cn('rounded-2xl ring-2', on ? 'bg-primary/10 ring-primary' : 'bg-secondary/60 ring-transparent')}>
                        <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
                          <span className="flex-1">
                            <span className="block font-semibold">{o.label}</span>
                            <span className="mt-1.5 flex items-center gap-3">
                              <Bar yes={o.yesCount} voted={voted} label={votes(o.yesCount)} />
                              <span className="text-xs text-muted-foreground">{votes(o.yesCount)}</span>
                            </span>
                          </span>
                          <input
                            type={multi ? 'checkbox' : 'radio'}
                            name={`poll-${kind}`}
                            checked={on}
                            onChange={() =>
                              set(multi ? { ids: on ? pick.ids.filter(id => id !== o.id) : [...pick.ids, o.id], none: false } : { ids: [o.id], none: false })
                            }
                            className="h-6 w-6 accent-primary"
                          />
                        </label>
                        {o.addedByMe ? (
                          <button type="button" className="min-h-11 px-3 text-sm font-semibold text-primary" onClick={() => void removeOption(o)}>
                            Remove my option
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                  <label className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 ring-2', pick.none ? 'bg-primary/10 ring-primary' : 'bg-secondary/60 ring-transparent')}>
                    <span className="flex-1 font-semibold">None of these</span>
                    <input
                      type={multi ? 'checkbox' : 'radio'}
                      name={`poll-${kind}`}
                      checked={pick.none}
                      onChange={() => set({ ids: [], none: multi ? !pick.none : true })}
                      className="h-6 w-6 accent-primary"
                    />
                  </label>
                </div>
                {canAdd && adding !== kind ? (
                  <button type="button" className="mt-2 min-h-11 w-full font-bold text-primary" onClick={() => { setProblem(null); setAdding(kind); }}>
                    {QUESTIONS[kind].add}
                  </button>
                ) : null}
                {canAdd && adding === kind ? (
                  <div className="mt-2 space-y-2 rounded-2xl bg-secondary/40 p-3">
                    {kind === 'date' ? (
                      <>
                        <label className="block text-sm font-semibold">
                          Day
                          <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className={field} />
                        </label>
                        <label className="block text-sm font-semibold">
                          Last day (for a trip, optional)
                          <input type="date" min={form.date} value={form.endDate} onChange={e => setForm({ ...form, endDate: e.target.value })} className={field} />
                        </label>
                      </>
                    ) : kind === 'time' ? (
                      <>
                        <label className="block text-sm font-semibold">
                          Starts
                          <input type="time" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} className={field} />
                        </label>
                        <label className="block text-sm font-semibold">
                          Ends (optional)
                          <input type="time" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} className={field} />
                        </label>
                      </>
                    ) : (
                      <label className="block text-sm font-semibold">
                        Your idea
                        <Input value={form.title} maxLength={80} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Picnic in the park" />
                      </label>
                    )}
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" className="h-11 flex-1 rounded-xl" onClick={() => setAdding(null)}>
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        className="h-11 flex-1 rounded-xl"
                        disabled={kind === 'date' ? !form.date : kind === 'time' ? !form.start : !form.title.trim()}
                        onClick={() => void addOption(kind)}
                      >
                        Add
                      </Button>
                    </div>
                  </div>
                ) : null}
              </fieldset>
            );
          })}
          {problem ? (
            <p role="alert" className="text-sm text-danger">
              {problem}
            </p>
          ) : null}
          <Button className="h-12 w-full rounded-2xl font-bold" disabled={busy} onClick={() => void send()}>
            {busy ? 'Sending…' : 'Send votes'}
          </Button>
          {!props.isCreator ? (
            <button type="button" className="min-h-11 w-full font-bold text-primary" onClick={() => props.onRsvp('declined')}>
              Can't make it at all
            </button>
          ) : null}
        </div>
      ) : null}

      {!showVote || canManage ? <div className={card}>{results}</div> : null}
      {iVoted && !editing && !data.closed && !declined ? (
        <Button variant="outline" className="h-12 w-full rounded-2xl border-0 bg-card font-bold text-primary" onClick={() => setEditing(true)}>
          Change my votes
        </Button>
      ) : null}

      <AlertDialog open={picking} onOpenChange={setPicking}>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Pick the winners</AlertDialogTitle>
            <AlertDialogDescription>One choice per question. Voting closes and everyone is asked if they're going.</AlertDialogDescription>
          </AlertDialogHeader>
          {kinds.map(kind => {
            const lead = leaders(data[kind]).leadIds;
            return (
              <fieldset key={kind}>
                <legend className="text-xs text-muted-foreground">{QUESTIONS[kind].heading}</legend>
                <div className="mt-1 space-y-2">
                  {data[kind].map(o => {
                    const on = winner[kind] === o.id;
                    return (
                      <label key={o.id} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 ring-2', on ? 'bg-primary/10 ring-primary' : 'bg-secondary/60 ring-transparent')}>
                        <span className={cn('flex-1', on && 'font-bold')}>{o.label}</span>
                        {lead.includes(o.id) ? (
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">{lead.length > 1 ? 'Tied' : 'Most votes'}</span>
                        ) : null}
                        <span className="text-sm" aria-label={votes(o.yesCount)}>{o.yesCount}</span>
                        <input type="radio" name={`winner-${kind}`} checked={on} onChange={() => setWinner(w => ({ ...w, [kind]: o.id }))} className="h-6 w-6 accent-primary" />
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
          <p className="rounded-2xl bg-secondary p-3 text-sm" role="status">
            {!complete
              ? 'Choose one option for each question.'
              : ballots.length > 0
                ? `Works for ${worksFor(ballots, { dateId: winner.date, timeId: winner.time, ideaId: winner.what })} of the ${ballots.length} who voted.`
                : 'Nobody voted yet.'}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <Button disabled={!complete || busy} onClick={() => void setPlan()}>
              Set the plan
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
