import { useEffect, useState } from "react";
import { useParams, useNavigate } from "@/lib/router-compat";
import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { mascotSuccessToast } from "@/components/MascotToast";
import CalMascot from "@/components/CalMascot";
import { GET_APP_URL } from "@/lib/appLinks";
import {
  goingLabel,
  guestName,
  inviteWhenLabel,
  inviterName,
} from "@/lib/inviteDisplay";

interface InviteInfo {
  event_id: string;
  title: string;
  emoji: string;
  event_date: string | null;
  event_end_date: string | null;
  event_time: string | null;
  event_end_time: string | null;
  location: string | null;
  cover_image: string | null;
  inviter_id: string;
  inviter_username: string | null;
  inviter_display_name?: string | null;
  inviter_avatar: string | null;
  date_confirmed: boolean | null;
  going_count: number | null;
}

type Answer = "confirmed" | "declined";
/** What this browser remembers about an answer given without an account, so it can be changed later. */
type SavedReply = { key: string; name: string; status: Answer };

const PENDING_KEY = "pending_event_invite_token";
const replyKey = (token: string) => `cali_invite_reply_${token}`;

function readSavedReply(token: string): SavedReply | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(replyKey(token)) ?? "null",
    ) as Partial<SavedReply> | null;
    if (
      !saved ||
      typeof saved.key !== "string" ||
      typeof saved.name !== "string"
    )
      return null;
    return {
      key: saved.key,
      name: saved.name,
      status: saved.status === "declined" ? "declined" : "confirmed",
    };
  } catch {
    return null;
  }
}

export const consumePendingInvite = async (): Promise<string | null> => {
  const token = localStorage.getItem(PENDING_KEY);
  if (!token) return null;
  localStorage.removeItem(PENDING_KEY);
  return token;
};

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-screen bg-secondary text-foreground">
    <div className="mx-auto max-w-md px-5 pb-12 pt-6">
      <p className="text-sm font-bold tracking-[0.3em]">CALI</p>
      {children}
    </div>
  </div>
);

const GetTheApp = () => (
  <a
    href={GET_APP_URL}
    target="_blank"
    rel="noopener noreferrer"
    className="font-semibold text-primary underline underline-offset-2"
  >
    Get the app
  </a>
);

const InviteEventPage = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [responding, setResponding] = useState(false);
  const [name, setName] = useState("");
  const [nameMissing, setNameMissing] = useState(false);
  const [reply, setReply] = useState<SavedReply | null>(null);
  const [changing, setChanging] = useState(false);

  const load = async (inviteToken: string) => {
    const { data, error } = await supabase.rpc("get_invite_details", {
      _token: inviteToken,
    });
    setInfo(
      error || !data || data.length === 0 ? null : (data[0] as InviteInfo),
    );
  };

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      setAuthed(!!sess.session);
      const saved = readSavedReply(token);
      if (saved) {
        setReply(saved);
        setName(saved.name);
      }
      await load(token);
      setLoading(false);
    })();
  }, [token]);

  const handleLogin = () => {
    if (!token) return;
    localStorage.setItem(PENDING_KEY, token);
    navigate("/login");
  };

  const handleRespond = async (status: Answer) => {
    if (!token) return;
    setResponding(true);
    const { data, error } = await supabase.rpc("join_event_via_invite", {
      _token: token,
      _status: status,
    });
    setResponding(false);
    if (error) {
      toast.error(error.message || "Could not respond 😕");
      return;
    }
    if (status === "confirmed") mascotSuccessToast("You're in! 🎉");
    else toast.success("Declined 👋");
    navigate(`/event/${data}`, { replace: true });
  };

  /** Answering with a name only: no account, and the same browser can change the answer later. */
  const handleGuestReply = async (status: Answer) => {
    if (!token) return;
    const clean = guestName(name);
    if (!clean) {
      setNameMissing(true);
      return;
    }
    setNameMissing(false);
    setResponding(true);
    const { data, error } = await supabase.rpc("reply_to_invite_as_guest", {
      _token: token,
      _name: clean,
      _status: status,
      ...(reply ? { _guest_key: reply.key } : {}),
    });
    setResponding(false);
    if (error || !data) {
      // Our own refusals are written for people; anything else gets a plain line.
      const ours =
        error?.message && /invite|answers|name/i.test(error.message)
          ? error.message
          : null;
      toast.error(`${ours ?? "That didn't go through. Try again."} 😕`);
      return;
    }
    const saved: SavedReply = { key: data, name: clean, status };
    try {
      localStorage.setItem(replyKey(token), JSON.stringify(saved));
    } catch {
      // Private browsing: the answer is saved, it just can't be changed from here later.
    }
    setReply(saved);
    setName(clean);
    setChanging(false);
    if (status === "confirmed") mascotSuccessToast("You're in! 🎉");
    else toast.success("Thanks for letting them know 👋");
    void load(token);
  };

  if (loading || authed === null) {
    return (
      <Shell>
        <p className="mt-24 text-center text-sm text-on-mint">
          Loading invite...
        </p>
      </Shell>
    );
  }

  if (!info) {
    return (
      <Shell>
        <div className="mt-16 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-card">
            <CalMascot mood="sleepy" size={56} />
          </div>
          <h1 className="mt-4 text-2xl font-bold">
            This invite isn't available
          </h1>
          <p className="mt-2 text-sm text-on-mint">
            The link may have been turned off. Ask for a new one.
          </p>
          <Button className="mt-6 rounded-2xl" onClick={() => navigate("/")}>
            Go home
          </Button>
        </div>
      </Shell>
    );
  }

  const inviter = inviterName(info);
  const answered = reply && !changing;

  return (
    <Shell>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-6 space-y-5"
      >
        <div className="text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-card">
            <CalMascot
              mood={
                answered && reply.status === "confirmed" ? "excited" : "happy"
              }
              size={56}
              animate
            />
          </div>
          <p className="mt-3 text-sm">{inviter} invited you</p>
          <h1 className="mt-1 text-[1.75rem] font-bold leading-tight">
            {info.title}
          </h1>
        </div>

        <div className="rounded-3xl bg-card p-5 shadow-card">
          {/* Read as local days, so the day never shifts; an open date poll shows no date at all. */}
          <p className="font-bold">{inviteWhenLabel(info)}</p>
          {info.location ? (
            <p className="mt-2 text-sm">{info.location}</p>
          ) : null}
          {/* A number only: guest names stay hidden from someone who hasn't joined. */}
          <p className="mt-2 text-sm">{goingLabel(info.going_count)}</p>
        </div>

        {authed ? (
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="h-12 flex-1 rounded-2xl border-0 bg-card font-bold text-primary"
              onClick={() => handleRespond("declined")}
              disabled={responding}
            >
              <X className="mr-2 h-4 w-4" /> Decline
            </Button>
            <Button
              className="h-12 flex-1 rounded-2xl font-bold"
              onClick={() => handleRespond("confirmed")}
              disabled={responding}
            >
              <Check className="mr-2 h-4 w-4" /> Join
            </Button>
          </div>
        ) : answered ? (
          <div
            className="rounded-3xl bg-card p-5 text-center shadow-card"
            role="status"
          >
            <p className="text-lg font-bold">
              {reply.status === "confirmed"
                ? `You're in, ${reply.name}! 🎉`
                : `Thanks, ${reply.name} 👋`}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {reply.status === "confirmed"
                ? `${inviter} can see you're coming.`
                : `${inviter} knows you can't make it.`}
            </p>
            <Button asChild className="mt-4 h-12 w-full rounded-2xl font-bold">
              <a href={GET_APP_URL} target="_blank" rel="noopener noreferrer">
                Get the app
              </a>
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              For reminders, photos and the chat.
            </p>
            <Button
              variant="ghost"
              className="mt-2 w-full text-primary"
              onClick={() => setChanging(true)}
            >
              Change my answer
            </Button>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => e.preventDefault()}
            noValidate
          >
            <div>
              <label htmlFor="guest-name" className="text-sm font-bold">
                Your name
              </label>
              <Input
                id="guest-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameMissing(false);
                }}
                maxLength={40}
                autoComplete="name"
                placeholder={`So ${inviter} knows who's coming`}
                aria-invalid={nameMissing}
                aria-describedby={nameMissing ? "guest-name-error" : undefined}
                className="mt-2 h-12 rounded-2xl border-0 bg-card px-4 md:text-base"
              />
              {nameMissing ? (
                <p id="guest-name-error" className="mt-2 text-sm text-danger">
                  Add your name first.
                </p>
              ) : null}
            </div>
            <div className="flex gap-3">
              <Button
                type="button"
                className="h-12 flex-1 rounded-2xl font-bold"
                onClick={() => handleGuestReply("confirmed")}
                disabled={responding}
              >
                I'm in
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 flex-1 rounded-2xl border-0 bg-card font-bold text-primary"
                onClick={() => handleGuestReply("declined")}
                disabled={responding}
              >
                Can't go
              </Button>
            </div>
            <p className="pt-2 text-center text-sm">
              No account needed to answer.
              <br />
              Want reminders and photos? <GetTheApp />
            </p>
          </form>
        )}

        {!authed ? (
          <p className="text-center text-sm">
            <button
              type="button"
              className="text-on-mint underline underline-offset-2"
              onClick={handleLogin}
            >
              I already have an account
            </button>
          </p>
        ) : null}
      </motion.div>
    </Shell>
  );
};

export default InviteEventPage;
