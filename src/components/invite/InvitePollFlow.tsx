import { useState } from "react";
import { Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import CalMascot from "@/components/CalMascot";
import { GET_APP_URL } from "@/lib/appLinks";
import {
  byVotes,
  canAddInviteOption,
  closesLabel,
  guestName,
  inviteQuestions,
  newOptionLabel,
  newOptionProblem,
  type InvitePollOption,
  type InvitePolls,
  type InviteQuestion,
  type InviteQuestionKind,
  type NewInviteOption,
} from "@/lib/inviteDisplay";
import { cn } from "@/lib/utils";

type Pick = { ids: string[]; none: boolean };
type Picks = Record<InviteQuestionKind, Pick>;
const LOCAL = "new:";

const startPicks = (polls: InvitePolls): Picks => {
  const from = (kind: InviteQuestionKind, options: InvitePollOption[]): Pick => {
    const ids = options.filter((o) => o.mine).map((o) => o.id);
    // Someone who answered a question and ticked nothing said "none of these"; a question they passed stays empty.
    return { ids, none: !!polls.me?.voted && ids.length === 0 && !polls.me.missing?.includes(kind) };
  };
  return {
    date: from("date", polls.dates),
    time: from("time", polls.times),
    what: from("what", polls.ideas),
  };
};

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** A bar filled by the option's share of the people who voted, with the number beside it. */
function Bar({ yes, voted, label }: { yes: number; voted: number; label: string }) {
  const share = voted > 0 ? Math.min(1, yes / voted) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(voted, yes, 1)}
      aria-valuenow={yes}
      className="h-1.5 flex-1 overflow-hidden rounded-full bg-primary/15"
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(share * 100)}%` }} />
    </div>
  );
}

const votes = (n: number) => (n === 1 ? "1 vote" : `${n} votes`);

/** The votes so far: counts only, never who. */
export function InviteResults({ polls }: { polls: InvitePolls }) {
  const groups: [string, InvitePollOption[], number][] = [
    ["The day", polls.dates, polls.none?.date ?? 0],
    ["The time", polls.times, polls.none?.time ?? 0],
    ["What to do", polls.ideas, polls.none?.what ?? 0],
  ];
  const partial = polls.partial ?? 0;
  return (
    <div className="rounded-3xl bg-card p-5 text-left shadow-card">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">So far</h2>
        <p className="text-xs text-muted-foreground">{polls.voted} voted</p>
      </div>
      {groups.map(([heading, options, none]) =>
        options.length === 0 ? null : (
          <div key={heading} className="mt-3">
            <p className="text-xs text-muted-foreground">{heading}</p>
            {byVotes(options).map((o, i) => {
              const lead = i === 0 && o.yes > 0;
              return (
                <div key={o.id} className="mt-1.5 flex items-center gap-3">
                  <span className={cn("flex-1 text-sm", lead && "font-bold")}>{o.label}</span>
                  <Bar yes={o.yes} voted={polls.voted} label={`${o.label}, ${votes(o.yes)}`} />
                  <span className={cn("w-5 text-right text-sm", lead && "font-bold")}>{o.yes}</span>
                </div>
              );
            })}
            {none > 0 ? (
              <div className="mt-1.5 flex items-center gap-3 text-sm text-muted-foreground" aria-label={`None of these, ${votes(none)}`}>
                <span className="flex-1">None of these</span>
                <span className="w-5 text-right">{none}</span>
              </div>
            ) : null}
          </div>
        ),
      )}
      {partial > 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">
          {partial === 1 ? "1 person still has a question left." : `${partial} people still have questions left.`}
        </p>
      ) : null}
    </div>
  );
}

/** One option as a whole tappable card with its tick, its bar and its count. */
function OptionCard({
  label,
  checked,
  round,
  yes,
  voted,
  onPick,
  onRemove,
}: {
  label: string;
  checked: boolean;
  round: boolean;
  yes?: number;
  voted: number;
  onPick: () => void;
  onRemove?: () => void;
}) {
  return (
    <div className={cn("rounded-2xl bg-card ring-2", checked ? "ring-primary" : "ring-transparent")}>
      <button
        type="button"
        role={round ? "radio" : "checkbox"}
        aria-checked={checked}
        aria-label={yes === undefined ? label : `${label}, ${votes(yes)}`}
        onClick={onPick}
        className="block min-h-12 w-full rounded-2xl px-4 py-3 text-left"
      >
        <span className="flex items-center gap-3">
          <span className="flex-1 font-bold">{label}</span>
          <span
            aria-hidden
            className={cn(
              "flex h-7 w-7 items-center justify-center border-2",
              round ? "rounded-full" : "rounded-lg",
              checked ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
            )}
          >
            {checked ? <Check className="h-4 w-4" /> : null}
          </span>
        </span>
        {yes !== undefined ? (
          <span className="mt-3 flex items-center gap-3">
            <Bar yes={yes} voted={voted} label={votes(yes)} />
            <span className="text-xs text-muted-foreground">{votes(yes)}</span>
          </span>
        ) : null}
      </button>
      {onRemove ? (
        <button type="button" onClick={onRemove} className="min-h-11 px-4 text-sm font-semibold text-primary">
          Remove my option
        </button>
      ) : null}
    </div>
  );
}

/**
 * Voting through a plan's link without the app: one question per screen, the name only on the last one, and
 * everything sent together. A vote never says the visitor is going; that question comes once the plan is set.
 */
export function InvitePollFlow({
  token,
  title,
  inviter,
  polls,
  guestKey,
  savedName,
  onSaved,
}: {
  token: string;
  title: string;
  inviter: string;
  polls: InvitePolls;
  guestKey: string | null;
  savedName: string;
  /** After votes or "can't make it" are saved: the private key this browser keeps, and the name. */
  onSaved: (key: string, name: string, status: "pending" | "declined") => void;
}) {
  const questions = inviteQuestions(polls);
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<Picks>(() => startPicks(polls));
  const [added, setAdded] = useState<NewInviteOption[]>([]);
  const [name, setName] = useState(savedName);
  const [changing, setChanging] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The small form for adding one's own option.
  const [form, setForm] = useState<{ date: string; endDate: string; startTime: string; endTime: string; title: string } | null>(null);

  const me = polls.me;
  const question = questions[Math.min(at, questions.length - 1)];
  const last = at >= questions.length - 1;
  const closes = closesLabel(polls);

  const header = (
    <div>
      {closes ? <p className="-mt-5 text-right text-sm">{closes}</p> : null}
      <p className="mt-6 text-sm">{inviter} wants your vote</p>
      <h1 className="mt-1 text-[1.75rem] font-bold leading-tight">{title}</h1>
    </div>
  );

  const sayCantMakeIt = async () => {
    const clean = guestName(name);
    if (!clean) {
      setProblem("Add your name first.");
      return;
    }
    setBusy(true);
    setProblem(null);
    const { data, error } = await supabase.rpc("reply_to_invite_as_guest", {
      _token: token,
      _name: clean,
      _status: "declined",
      ...(guestKey ? { _guest_key: guestKey } : {}),
    });
    setBusy(false);
    if (error || !data) {
      setProblem("That didn't go through. Try again.");
      return;
    }
    setDeclining(false);
    setChanging(false);
    onSaved(data, clean, "declined");
  };

  const send = async () => {
    const clean = guestName(name);
    if (!clean) {
      setProblem("Add your name first.");
      return;
    }
    setBusy(true);
    setProblem(null);
    const real = (ids: string[]) => ids.filter((id) => !id.startsWith(LOCAL));
    const { data, error } = await supabase.rpc("send_invite_poll_answers", {
      _token: token,
      _name: clean,
      ...(guestKey ? { _guest_key: guestKey } : {}),
      _date_ids: real(picks.date.ids),
      _time_ids: real(picks.time.ids),
      _what_ids: real(picks.what.ids),
      // Options typed on this page are saved with the votes, in one go.
      _new_options: added.map(({ label: _label, ...option }) => option),
      // A question passed with "Next" and nothing chosen is not answered; "None of these" is.
      _answered: questions.filter((q) => picks[q.kind].ids.length > 0 || picks[q.kind].none).map((q) => q.kind),
    });
    setBusy(false);
    if (error || !data) {
      // The database's own refusals are written for people: voting closed, the vote is full, already an option.
      setProblem(
        error?.code === "P0001" && error.message
          ? `${error.message} Your choices are still here.`
          : "Your votes weren't sent. Check your connection and try again.",
      );
      return;
    }
    setAdded([]);
    setChanging(false);
    setAt(0);
    onSaved(data, clean, "pending");
  };

  // Someone who said they can't make it, until they change their mind.
  if (me?.status === "declined" && !changing) {
    return (
      <div className="space-y-5">
        {header}
        <div className="rounded-3xl bg-card p-5 text-center shadow-card" role="status">
          <p className="text-lg font-bold">Thanks, {me.name} 👋</p>
          <p className="mt-1 text-sm text-muted-foreground">{inviter} knows you can't make it.</p>
          <Button variant="ghost" className="mt-2 w-full text-primary" onClick={() => setChanging(true)}>
            I can vote after all
          </Button>
        </div>
      </div>
    );
  }

  // After voting: thank you, the results so far, and the way back in.
  if (me?.voted && !changing) {
    const left = questions.filter((q) => me.missing?.includes(q.kind));
    const leftWords = left.map((q) => (q.kind === "date" ? "the day" : q.kind === "time" ? "the time" : "what to do"));
    return (
      <div className="space-y-5 text-center" role="status">
        <div className="mx-auto mt-6 flex h-20 w-20 items-center justify-center rounded-full bg-card">
          <CalMascot mood="excited" size={56} animate />
        </div>
        <div>
          <h1 className="text-[1.75rem] font-bold leading-tight">Thanks, {me.name}!</h1>
          <p className="mt-2 text-sm">Your votes are in. Once the date is set, open this link again to say if you're coming.</p>
        </div>
        {left.length > 0 && !polls.closed ? (
          <div className="rounded-3xl bg-card p-5 text-left shadow-card">
            <p className="font-bold">You haven't voted on {leftWords.length > 1 ? `${leftWords.slice(0, -1).join(", ")} and ${leftWords.at(-1)}` : leftWords[0]} yet.</p>
            <Button
              className="mt-3 h-12 w-full rounded-2xl font-bold"
              onClick={() => {
                setAt(Math.max(0, questions.findIndex((q) => q.kind === left[0]?.kind)));
                setChanging(true);
              }}
            >
              Finish voting
            </Button>
          </div>
        ) : null}
        <InviteResults polls={polls} />
        <Button asChild className="h-12 w-full rounded-2xl font-bold">
          <a href={GET_APP_URL} target="_blank" rel="noopener noreferrer">
            Get the app
          </a>
        </Button>
        <p className="text-sm">Get a message when the date is set.</p>
        <Button variant="ghost" className="w-full font-bold text-primary" onClick={() => setChanging(true)}>
          Change my votes
        </Button>
      </div>
    );
  }

  if (!question) return header;

  const pick = picks[question.kind];
  const mine = added.filter((o) => o.kind === question.kind);
  const setPick = (next: Pick) => {
    setProblem(null);
    setPicks((all) => ({ ...all, [question.kind]: next }));
  };
  const tap = (id: string) =>
    setPick(
      question.multi
        ? { ids: pick.ids.includes(id) ? pick.ids.filter((x) => x !== id) : [...pick.ids, id], none: false }
        : { ids: pick.ids.includes(id) ? [] : [id], none: false },
    );

  const addOption = () => {
    if (!form) return;
    const draft = {
      kind: question.kind,
      ...(question.kind === "date" ? { date: form.date, ...(form.endDate && form.endDate > form.date ? { endDate: form.endDate } : {}) } : {}),
      ...(question.kind === "time" ? { startTime: form.startTime, ...(form.endTime ? { endTime: form.endTime } : {}) } : {}),
      ...(question.kind === "what" ? { title: form.title.trim() } : {}),
    };
    const option: NewInviteOption = { ...draft, label: newOptionLabel(draft) };
    const found = newOptionProblem(option, question, today());
    if (found) {
      setProblem(found);
      return;
    }
    setAdded((all) => [...all, option]);
    // What someone adds works for them: it comes ticked.
    const id = `${LOCAL}${question.kind}`;
    setPick(question.multi ? { ids: [...pick.ids, id], none: false } : { ids: [id], none: false });
    setForm(null);
  };

  const field = "h-12 w-full rounded-2xl border-0 bg-card px-4 text-base";

  return (
    <div className="space-y-4">
      {header}
      {questions.length > 1 ? (
        <div
          role="progressbar"
          aria-label={`Question ${at + 1} of ${questions.length}`}
          aria-valuemin={1}
          aria-valuemax={questions.length}
          aria-valuenow={at + 1}
          className="flex gap-2"
        >
          {questions.map((q, i) => (
            <span key={q.kind} className={cn("h-1 flex-1 rounded-full", i <= at ? "bg-primary" : "bg-card")} />
          ))}
        </div>
      ) : null}
      <div>
        <h2 className="text-2xl font-bold leading-tight">{question.title}</h2>
        <p className="mt-1 text-sm">{question.hint}</p>
      </div>

      <div role={question.multi ? "group" : "radiogroup"} aria-label={question.title} className="space-y-3">
        {question.options.map((o) => (
          <OptionCard
            key={o.id}
            label={o.label}
            checked={pick.ids.includes(o.id)}
            round={!question.multi}
            yes={o.yes}
            voted={polls.voted}
            onPick={() => tap(o.id)}
          />
        ))}
        {mine.map((o) => (
          <OptionCard
            key={o.label}
            label={o.label}
            checked={pick.ids.includes(`${LOCAL}${o.kind}`)}
            round={!question.multi}
            yes={0}
            voted={polls.voted}
            onPick={() => tap(`${LOCAL}${o.kind}`)}
            onRemove={() => {
              setAdded((all) => all.filter((x) => x !== o));
              setPick({ ...pick, ids: pick.ids.filter((x) => x !== `${LOCAL}${o.kind}`) });
            }}
          />
        ))}
        <OptionCard
          label="None of these"
          checked={pick.none}
          round={!question.multi}
          voted={polls.voted}
          onPick={() => setPick({ ids: [], none: !pick.none })}
        />
      </div>

      {canAddInviteOption(polls, question, added) ? (
        form ? (
          <div className="space-y-3 rounded-2xl bg-card/60 p-4">
            {question.kind === "date" ? (
              <>
                <label className="block text-sm font-bold">
                  Day
                  <input type="date" min={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={cn(field, "mt-1")} />
                </label>
                <label className="block text-sm font-bold">
                  Last day (for a trip, optional)
                  <input type="date" min={form.date || today()} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={cn(field, "mt-1")} />
                </label>
              </>
            ) : question.kind === "time" ? (
              <>
                <label className="block text-sm font-bold">
                  Starts
                  <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className={cn(field, "mt-1")} />
                </label>
                <label className="block text-sm font-bold">
                  Ends (optional)
                  <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className={cn(field, "mt-1")} />
                </label>
              </>
            ) : (
              <label className="block text-sm font-bold">
                Your idea
                <Input value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Picnic in the park" className={cn(field, "mt-1 md:text-base")} />
              </label>
            )}
            <div className="flex gap-3">
              <Button type="button" variant="outline" className="h-12 flex-1 rounded-2xl border-0 bg-card font-bold text-primary" onClick={() => setForm(null)}>
                Cancel
              </Button>
              <Button type="button" className="h-12 flex-1 rounded-2xl font-bold" onClick={addOption}>
                Add
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="block min-h-11 w-full text-center font-bold text-primary"
            onClick={() => {
              setProblem(null);
              setForm({ date: "", endDate: "", startTime: "18:00", endTime: "", title: "" });
            }}
          >
            {question.addLabel}
          </button>
        )
      ) : null}

      {last || declining ? (
        <div>
          <label htmlFor="guest-name" className="text-sm font-bold">
            Your name
          </label>
          <Input
            id="guest-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setProblem(null);
            }}
            maxLength={40}
            autoComplete="name"
            placeholder={declining ? `So ${inviter} knows who can't make it` : `So ${inviter} knows who voted`}
            className="mt-2 h-12 rounded-2xl border-0 bg-card px-4 md:text-base"
          />
        </div>
      ) : null}

      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}

      {declining ? (
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="h-12 flex-1 rounded-2xl border-0 bg-card font-bold text-primary" onClick={() => setDeclining(false)}>
            Back
          </Button>
          <Button type="button" className="h-12 flex-1 rounded-2xl font-bold" disabled={busy} onClick={() => void sayCantMakeIt()}>
            I can't make it
          </Button>
        </div>
      ) : (
        <div className="flex gap-3">
          {at > 0 ? (
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-2xl border-0 bg-card px-8 font-bold text-primary"
              onClick={() => {
                setProblem(null);
                setForm(null);
                setAt(at - 1);
              }}
            >
              Back
            </Button>
          ) : null}
          <Button
            type="button"
            className="h-12 flex-1 rounded-2xl font-bold"
            disabled={busy}
            onClick={() => {
              setForm(null);
              if (last) void send();
              else {
                setProblem(null);
                setAt(at + 1);
              }
            }}
          >
            {last ? (busy ? "Sending…" : "Send my votes") : "Next"}
          </Button>
        </div>
      )}

      {at === 0 && !declining ? (
        <div className="pt-4 text-center">
          <button type="button" className="min-h-11 font-bold text-primary" onClick={() => setDeclining(true)}>
            I can't make it at all
          </button>
          <p className="text-sm">No app or account needed.</p>
        </div>
      ) : null}
    </div>
  );
}
