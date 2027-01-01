import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { FriendChips } from "@/components/FriendChips";
import { HeaderActions, Toggle } from "@/components/native";
import { PersonLine } from "@/components/PersonLine";
import { PlanPoll } from "@/components/poll/PlanPoll";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  addPlanComment,
  addPlanPhoto,
  confirmPlanDate,
  confirmPlanIdea,
  confirmPlanTime,
  deletePlan,
  stopPlanRepeat,
  deletePlanComment,
  getPlan,
  getPlanLink,
  invitePeopleToPlan,
  listFriends,
  listPlanComments,
  listPlanPhotos,
  nudgePlanGuests,
  removePlanGuest,
  removePlanOutsideGuest,
  removePollOption,
  respondToPlan,
  sharePlanLink,
  turnOffPlanLink,
  voteOnPlanDate,
  voteOnPlanIdea,
  voteOnPlanTime,
  type GetPlanOutput,
  type ListPlanCommentsOutput,
} from "@/lib/api.gen";
import { copyingAvailable, copyText } from "@/lib/clipboard";
import { confirm } from "@/lib/confirm";
import { rangeLabel, shortDate, timeAgo, timeLabel } from "@/lib/dates";
import { repeatSentence } from "@/lib/repeat";
import { withVote, type Question } from "@/lib/polls";
import { linkTitle } from "@/lib/links";
import { mapUrl } from "@/lib/maps";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { track, trackInvites, trackRsvp } from "@/lib/analytics";
import { byRsvp, nudgeable, RSVP_PAPER, rsvpCounts, rsvpOf, type Rsvp } from "@/lib/rsvp";
import { photoPickingAvailable, pickPhoto } from "@/lib/pickPhoto";
import { pollShareWords } from "@/lib/poll-share";
import { shareLink } from "@/lib/share-link";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { sampleFriends, samplePlan, useSampleData } from "@/lib/sample-data";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";
import { msg, t, useT } from "@/lib/i18n";

type Comment = ListPlanCommentsOutput["comments"][number];
type Guest = GetPlanOutput["guests"][number];
type OutsideGuest = NonNullable<GetPlanOutput["outsideGuests"]>[number];

// Store screenshots: a link that goes nowhere stands in for a real one.
const SAMPLE_LINK = "https://socali.lovable.app/invite/event/sample";

const STATUS: Record<Rsvp, string> = { confirmed: msg("Going"), declined: msg("Can't go"), pending: msg("Invited") };
// While the group votes nobody is going yet; once the plan is set, people who haven't said are "to answer".
const TO_VOTE = msg("To vote");
const VOTED = msg("Voted");
const TO_ANSWER = msg("To answer");

/** Their part in the plan, when they have one; their answer is the coloured label beside them. */
function guestNote(guest: Guest): string | undefined {
  return guest.role === "organiser" ? t("Organiser") : guest.role === "co-organiser" ? t("Co-organiser") : undefined;
}

/** A coloured label: green for going, red for can't go, yellow for no answer yet. */
function RsvpLabel({ status, children }: { status: Rsvp; children: string }) {
  return (
    <View className={cn("min-h-[28px] justify-center rounded-full px-item", RSVP_PAPER[status])}>
      <Text className="font-strong text-[13px] leading-[18px] text-ink">{children}</Text>
    </View>
  );
}

/** One line of a poll: what is proposed, how many said yes, and the person's own yes. */
function PollLine({
  title,
  detail,
  yesCount,
  mine,
  chosen,
  closed,
  pickOne,
  onVote,
  onPick,
}: {
  title: string;
  detail?: string | undefined;
  yesCount: number;
  mine: boolean;
  chosen?: boolean;
  /** Voting is over: the count stays, the tick goes. */
  closed?: boolean;
  /** Only one of the choices can be picked. */
  pickOne?: boolean;
  onVote: () => void;
  onPick?: (() => void) | undefined;
}) {
  const t = useT();
  return (
    <View className="min-h-[52px] flex-row items-center gap-item py-stack">
      <View className="flex-1">
        <Text className="font-display text-[17px] leading-[22px]">{title}</Text>
        <Text className="text-[13px] leading-[18px] text-muted-foreground">
          {chosen ? t("Chosen") : [detail, yesCount === 1 ? t("1 yes") : t("{yesCount} yes", { yesCount })].filter(Boolean).join(", ")}
        </Text>
      </View>
      {onPick ? (
        <Button variant="ghost" onPress={onPick}>
          {t("Pick")}
        </Button>
      ) : null}
      {closed ? null : (
        <Pressable
          accessibilityRole={pickOne ? "radio" : "checkbox"}
          accessibilityState={{ checked: mine }}
          accessibilityLabel={t("Works for me: {title}", { title })}
          onPress={onVote}
          className={cn(
            "min-h-[44px] min-w-[64px] items-center justify-center rounded-full px-inset",
            mine ? "bg-primary" : "bg-secondary active:bg-muted",
          )}
        >
          <Text className={cn("font-strong text-[15px]", mine && "text-primary-foreground")}>{mine ? t("Voted yes") : t("Yes")}</Text>
        </Pressable>
      )}
    </View>
  );
}

export default function PlanScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const colors = useThemeColors();
  const { id, set: setParam } = useLocalSearchParams<{ id: string; set?: string }>();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [nudging, setNudging] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [editingGuests, setEditingGuests] = useState(false);
  const sample = useSampleData();
  const { data, setData, failed, loading, reload } = useLoad(`plan-${id}${sample ? "-sample" : ""}`, async () => {
    // Store screenshots: a made-up plan in place of a real one.
    if (sample) return samplePlan(id);
    const [detail, comments, photos] = await Promise.all([
      getPlan({ id }),
      listPlanComments({ id }),
      listPlanPhotos({ id }),
    ]);
    return { ...detail, comments: comments.comments, photos: photos.photos };
  });
  const { data: friends } = useLoad(`plan-friends-${id}${sample ? "-sample" : ""}`, async () => (sample ? sampleFriends() : listFriends()));

  // The join link is for the organisers only; nobody else asks the server for it.
  const canManage = data?.canManage ?? false;
  const { data: link, setData: setLink } = useLoad(`plan-link-${id}-${canManage ? "on" : "off"}${sample ? "-sample" : ""}`, async () =>
    !canManage ? { url: null } : sample ? { url: SAMPLE_LINK } : getPlanLink({ id }),
  );

  const failedToast = () => toast.show({ message: t("That didn't go through. Try again. 😕") });
  const plan = data?.plan;

  const answer = async (status: "confirmed" | "declined") => {
    if (!data || !plan || plan.myStatus === status) return;
    const before = data;
    tick();
    setData({ ...data, plan: { ...plan, myStatus: status } });
    try {
      trackRsvp(await respondToPlan({ id, status }));
      if (status === "confirmed") success();
      await reload();
    } catch (error) {
      setData(before);
      // The server's own rule: nobody is going while the group still votes.
      if (error instanceof ApiError && error.status === 409) {
        toast.show({ message: t("The group is still voting. You can answer once the plan is set. 🗳️") });
        await reload();
        return;
      }
      failedToast();
    }
  };

  /** "Can't make it at all", possible at any time. Voting later brings the person back. */
  const declineAll = async () => {
    const sure = await confirm(
      t("Can't make it at all?"),
      t("Your votes stop counting and you won't be reminded. You can still change your mind."),
      t("Can't make it"),
    );
    if (sure) await answer("declined");
  };

  const removeOption = async (kind: Question, optionId: string, title: string) => {
    if (!(await confirm(t("Remove {title}?", { title }), t("It's taken out of the vote, with the votes it got."), t("Remove")))) return;
    try {
      await removePollOption({ id, kind, optionId });
      toast.show({ message: t("Option removed 🗑️") });
      await reload();
    } catch {
      failedToast();
    }
  };

  // Votes reach the server in the order they were tapped: where one idea may be picked, the last tap has to win.
  const voteQueue = useRef<Promise<unknown>>(Promise.resolve());
  const inOrder = <T,>(send: () => Promise<T>): Promise<T> => {
    const sent = voteQueue.current.then(send, send);
    voteQueue.current = sent.catch(() => undefined);
    return sent;
  };

  /** A vote that didn't save: after the deadline the screen shows the closed poll, otherwise the tap is undone. */
  const voteFailed = async (error: unknown, before: NonNullable<typeof data>) => {
    setData(before);
    if (error instanceof ApiError && error.status === 409) {
      toast.show({ message: t("Voting has closed ⏳") });
      await reload();
      return;
    }
    failedToast();
  };

  const voteDate = async (optionId: string) => {
    if (!data) return;
    const before = data;
    tick();
    setData({ ...data, dateOptions: withVote(data.dateOptions, optionId) });
    const current = before.dateOptions.find((o) => o.id === optionId);
    try {
      await inOrder(() => voteOnPlanDate({ id: optionId, vote: current?.myVote === "yes" ? null : "yes" }));
    } catch (error) {
      await voteFailed(error, before);
    }
  };

  const voteTime = async (optionId: string) => {
    if (!data?.timeOptions) return;
    const before = data;
    tick();
    setData({ ...data, timeOptions: withVote(data.timeOptions, optionId) });
    const current = before.timeOptions?.find((o) => o.id === optionId);
    try {
      await inOrder(() => voteOnPlanTime({ id: optionId, vote: current?.myVote === "yes" ? null : "yes" }));
    } catch (error) {
      await voteFailed(error, before);
    }
  };

  const voteIdea = async (optionId: string) => {
    if (!data) return;
    const before = data;
    tick();
    // Where each person picks one idea, a new pick replaces the old one, here and on the server.
    setData({ ...data, ideas: withVote(data.ideas, optionId, data.poll?.ideasPickOne ?? false) });
    const current = before.ideas.find((o) => o.id === optionId);
    try {
      await inOrder(() => voteOnPlanIdea({ id: optionId, vote: current?.myVote === "yes" ? null : "yes" }));
    } catch (error) {
      await voteFailed(error, before);
    }
  };

  const pickDate = async (optionId: string, label: string) => {
    if (!(await confirm(t("Set the date to {label}?", { label }), t("Everyone invited is told the date."), t("Set date")))) return;
    try {
      await confirmPlanDate({ id, optionId });
      success();
      toast.show({ message: t("Date set 📅") });
      await reload();
    } catch {
      failedToast();
    }
  };

  const pickTime = async (optionId: string, label: string) => {
    if (!(await confirm(t("Set the time to {label}?", { label }), t("Everyone invited is told the time."), t("Set time")))) return;
    try {
      await confirmPlanTime({ id, optionId });
      success();
      toast.show({ message: t("Time set ⏰") });
      await reload();
    } catch {
      failedToast();
    }
  };

  const pickIdea = async (optionId: string, label: string) => {
    if (!(await confirm(t("Go with {label}?", { label }), t("Everyone invited is told what you're doing."), t("Choose")))) return;
    try {
      await confirmPlanIdea({ id, optionId });
      success();
      toast.show({ message: t("That's settled 🎉") });
      await reload();
    } catch {
      failedToast();
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || !data) return;
    setSending(true);
    try {
      const comment = await addPlanComment({ id, text });
      setDraft("");
      setData({ ...data, comments: [...data.comments, comment] });
    } catch {
      toast.show({ message: t("Your comment wasn't sent. Try again. 😕") });
    } finally {
      setSending(false);
    }
  };

  const commentAction = async (comment: Comment) => {
    if (!data) return;
    if (!comment.isMine) {
      router.push({
        pathname: "/report",
        params: { type: "event_comment", id: comment.id, authorId: comment.author.userId, name: comment.author.name },
      });
      return;
    }
    if (!(await confirm(t("Delete your comment?"), t("It's removed for everyone on the plan."), t("Delete")))) return;
    const before = data;
    setData({ ...data, comments: data.comments.filter((c) => c.id !== comment.id) });
    try {
      await deletePlanComment({ id: comment.id });
    } catch {
      setData(before);
      failedToast();
    }
  };

  const addPhoto = async () => {
    if (!data) return;
    setUploading(true);
    try {
      const picked = await pickPhoto(1280);
      if (!picked) return;
      const photo = await addPlanPhoto({ id, imageBase64: picked.base64 });
      setData({ ...data, photos: [photo, ...data.photos] });
      toast.show({ message: t("Photo shared 📸") });
    } catch {
      toast.show({ message: t("Your photo wasn't shared. Try another one. 😕") });
    } finally {
      setUploading(false);
    }
  };

  const invite = async () => {
    try {
      const { invited } = await invitePeopleToPlan({ id, userIds: chosen });
      trackInvites(invited);
      toast.show({ message: chosen.length === 1 ? t("Invitation sent 💌") : t("Invitations sent 💌") });
      setChosen([]);
      setInviting(false);
      await reload();
    } catch {
      failedToast();
    }
  };

  /** Asks one guest, or everyone who hasn't answered, to reply. Each person can be asked once an hour. */
  const nudge = async (userIds?: string[]) => {
    if (!data || nudging) return;
    setNudging(true);
    tick();
    try {
      const asked = sample
        ? (userIds ?? waiting.map((g) => g.person.userId))
        : (await nudgePlanGuests(userIds ? { id, userIds } : { id })).nudged;
      const done = new Set(asked);
      setData({ ...data, guests: data.guests.map((g) => (done.has(g.person.userId) ? { ...g, nudged: true } : g)) });
      toast.show({
        message:
          asked.length === 0
            ? t("They were already nudged in the last hour. ⏳")
            : asked.length === 1
              ? t("Nudge sent 👋")
              : t("Nudge sent to {count} people 👋", { count: asked.length }),
      });
      if (asked.length > 0) success();
    } catch {
      failedToast();
    } finally {
      setNudging(false);
    }
  };

  /** The plan's link, made now when it has none. */
  const ensureLink = async (): Promise<string> => {
    if (link?.url) return link.url;
    const made = sample ? { url: SAMPLE_LINK } : await sharePlanLink({ id });
    setLink(made);
    return made.url;
  };

  /** One tap: the invitation and its link go to the clipboard, ready to paste in any chat. */
  const share = async (kind: "join" | "vote" | "set" = "join") => {
    if (!plan || linkBusy) return;
    setLinkBusy(true);
    try {
      const url = await ensureLink();
      const words =
        kind === "vote"
          ? pollShareWords(plan.title, data?.poll?.deadline)
          : kind === "set"
            ? t("{name} is set: {when}. Are you going?", { name: plan.title, when })
            : t("Join me for {name}!", { name: plan.title });
      if (copyingAvailable) {
        if (!(await copyText(`${words}\n${url}`))) {
          failedToast();
          return;
        }
        tick();
        if (!sample) track("plan_link_shared");
        toast.show({ message: t("Link copied. Paste it in any chat 🔗") });
        return;
      }
      // An installed version from before copying existed: the phone's share sheet stands in.
      const outcome = await shareLink(words, url);
      if (outcome === "shared" && !sample) track("plan_link_shared");
      if (outcome === "failed") failedToast();
    } catch {
      failedToast();
    } finally {
      setLinkBusy(false);
    }
  };

  /** The switch: on makes a link, off deletes it for good after asking. A link made later is a new one. */
  const setLinkOn = async (on: boolean) => {
    if (linkBusy) return;
    if (on) {
      setLinkBusy(true);
      try {
        await ensureLink();
      } catch {
        failedToast();
      } finally {
        setLinkBusy(false);
      }
      return;
    }
    const before = link;
    setLink({ url: null });
    const sure = await confirm(
      t("Turn off the link?"),
      t("The link you shared will stop working. People who already joined stay in the plan."),
      t("Turn off"),
    );
    if (!sure) {
      setLink(before);
      return;
    }
    try {
      if (!sample) await turnOffPlanLink({ id });
    } catch {
      setLink(before);
      failedToast();
    }
  };

  const removeGuest = async (guest: Guest) => {
    if (!data) return;
    const name = guest.person.name;
    const sure = await confirm(
      t("Remove {name} from this plan?", { name }),
      t("They're taken off the guest list. You can invite them again."),
      t("Remove"),
    );
    if (!sure) return;
    const before = data;
    setData({ ...data, guests: data.guests.filter((g) => g.person.userId !== guest.person.userId) });
    try {
      if (!sample) await removePlanGuest({ id, userId: guest.person.userId });
      toast.show({ message: t("{name} was removed 👋", { name }) });
    } catch {
      setData(before);
      failedToast();
    }
  };

  const removeOutside = async (guest: OutsideGuest) => {
    if (!data) return;
    const sure = await confirm(
      t("Remove {name} from this plan?", { name: guest.name }),
      t("They answered through the link. They can answer again while the link is on."),
      t("Remove"),
    );
    if (!sure) return;
    const before = data;
    setData({ ...data, outsideGuests: outside.filter((g) => g.id !== guest.id) });
    try {
      if (!sample) await removePlanOutsideGuest({ id, guestId: guest.id });
      toast.show({ message: t("{name} was removed 👋", { name: guest.name }) });
    } catch {
      setData(before);
      failedToast();
    }
  };

  const remove = async () => {
    if (!plan) return;
    const body = repeatSentence(plan.repeat)
      ? t("Only this date is removed, for everyone invited. The other dates stay. This can't be undone.")
      : t("The plan is removed for everyone invited. This can't be undone.");
    if (!(await confirm(t("Delete {name}?", { name: plan.title }), body, t("Delete")))) return;
    try {
      await deletePlan({ id });
      toast.show({ message: t("Plan deleted 🗑️") });
      router.back();
    } catch {
      failedToast();
    }
  };

  // Ends a repeating plan from this date on: the later dates go, this one stays as a plan of its own.
  const stopRepeat = async () => {
    if (!plan || !data) return;
    const sure = await confirm(
      t("Stop repeating {name}?", { name: plan.title }),
      t("Every later date is removed for everyone invited. This date and earlier ones stay."),
      t("Stop repeating"),
    );
    if (!sure) return;
    try {
      await stopPlanRepeat({ id });
      setData({ ...data, plan: { ...data.plan, repeat: null } });
      toast.show({ message: t("This plan no longer repeats ✅") });
    } catch {
      failedToast();
    }
  };

  // People who answered the link with a name only: listed and counted with everyone else.
  const outside = data?.outsideGuests ?? [];
  const counts = rsvpCounts([
    ...(data?.guests ?? []),
    ...outside.map((g) => ({ status: g.status ?? (g.going ? "confirmed" : "declined") })),
  ]);
  // A plan with a poll has two phases: while it is open the group votes, once it is set people say if they're going.
  const pollStatus = data?.poll?.status === "open" || data?.poll?.status === "set" ? data.poll.status : null;
  const pollOpen = pollStatus === "open";
  const voterIds = new Set((data?.poll?.voters ?? []).map((p) => p.userId));
  // Who an organiser can nudge: during the vote people who haven't voted, otherwise people who haven't answered.
  const waiting = !data?.canManage
    ? []
    : pollOpen
      ? data.poll?.closed
        ? []
        : nudgeable(data.guests).filter((g) => !voterIds.has(g.person.userId))
      : nudgeable(data.guests);
  const pendingWord = (voted: boolean) => (pollOpen ? (voted ? VOTED : TO_VOTE) : pollStatus === "set" ? TO_ANSWER : STATUS.pending);
  // Ordinary guests only: the organiser and co-organisers always stay on the plan.
  const removable = canManage && ((data?.guests ?? []).some((g) => g.role === "guest") || outside.length > 0);
  const removing = removable && editingGuests;
  const onPlan = new Set(data?.guests.map((g) => g.person.userId) ?? []);
  const invitable = (friends?.friends ?? []).filter((f) => !onPlan.has(f.userId));
  const timeOptions = data?.timeOptions ?? [];
  const when = [
    plan?.date ? rangeLabel(plan.date, plan.endDate) : pollOpen ? null : t("Date to be decided"),
    timeOptions.length > 0 ? t("time to be decided") : plan?.date && plan.time ? timeLabel(plan.time) : null,
    timeOptions.length === 0 && plan?.date && plan.time && plan.endTime ? t("to {time}", { time: timeLabel(plan.endTime) }) : null,
  ]
    .filter(Boolean)
    .join(", ");
  // During the vote the line under the name says who is asking or when voting closes.
  const votingNote = !pollOpen
    ? null
    : !data?.canManage && !data?.poll?.iVoted && !data?.poll?.closed
      ? t("{name} is asking the group", { name: data?.organiser.name ?? "" })
      : data?.poll?.deadline
        ? t("Voting closes {day}", { day: shortDate(data.poll.deadline) })
        : t("Voting is open");
  const chosenIdea = pollStatus === "set" ? (data?.ideas ?? []).find((idea) => idea.chosen)?.title : undefined;
  // Voting is over once the deadline day has passed; an idea poll also ends when the organiser chose.
  const votingClosed = data?.poll?.closed ?? false;
  const ideaChosen = (data?.ideas ?? []).some((idea) => idea.chosen);
  const ideasOpen = (data?.ideas.length ?? 0) > 0 && !ideaChosen;
  const anyOpenPoll = (data?.dateOptions.length ?? 0) > 0 || timeOptions.length > 0 || ideasOpen;
  const votingLine = !anyOpenPoll
    ? null
    : votingClosed
      ? data?.canManage
        ? t("Voting has closed. Pick the winners. 🗳️")
        : t("Voting has closed. The organiser picks the winners. 🗳️")
      : data?.poll?.deadline
        ? t("Vote by the end of {day} 🗳️", { day: shortDate(data.poll.deadline) })
        : null;

  const menu = data
    ? [
        ...(data.canManage
          ? [{ label: t("Edit plan"), icon: "pencil" as const, onPress: () => router.push({ pathname: "/create", params: { id } }) }]
          : []),
        ...(plan?.isMine && repeatSentence(plan.repeat)
          ? [{ label: t("Stop repeating"), icon: "repeat" as const, onPress: () => void stopRepeat() }]
          : []),
        ...(plan?.isMine
          ? [{ label: t("Delete plan"), icon: "trash" as const, destructive: true, onPress: () => void remove() }]
          : [
              {
                label: t("Report plan"),
                icon: "flag" as const,
                onPress: () =>
                  router.push({
                    pathname: "/report",
                    params: { type: "event", id, authorId: data.organiser.userId, name: data.organiser.name },
                  }),
              },
            ]),
      ]
    : [];

  const header = (
    <View>
      {menu.length > 0 ? <HeaderActions actions={[{ icon: "ellipsis.circle", label: t("More"), menu }]} /> : null}
      {loading && !data ? (
        <View>
          <View className="h-[34px] w-3/4 rounded-full bg-muted" />
          <View className="mb-group mt-item h-[18px] w-1/2 rounded-full bg-muted" />
          <RowsSkeleton />
        </View>
      ) : null}
      {failed && !data ? <LoadFailed what={t("this plan")} onRetry={() => void reload()} /> : null}

      {data && plan ? (
        <View>
          <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
            {plan.title}
          </Text>
          <Text className="mt-stack text-[17px] leading-[22px]">{[when, repeatSentence(plan.repeat) ? t(repeatSentence(plan.repeat) ?? "") : null, votingNote].filter(Boolean).join(" · ")}</Text>
          {chosenIdea ? (
            <View className="mt-stack self-start rounded-full bg-primary/10 px-item py-[4px]">
              <Text className="text-[13px] leading-[18px]">{chosenIdea}</Text>
            </View>
          ) : null}
          {plan.location ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t("Open {place} in Maps", { place: plan.location })}
              onPress={() =>
                void Linking.openURL(
                  mapUrl(Platform.OS, { label: plan.location ?? "", latitude: data.latitude, longitude: data.longitude }),
                ).catch(() => toast.show({ message: t("The map couldn't be opened. 😕") }))
              }
              className="mt-inline min-h-[44px] flex-row items-center gap-stack active:opacity-60"
            >
              <SymbolView {...symbolProps("mappin")} size={18} tintColor={colors.primary} />
              <Text className="flex-1 text-[17px] leading-[22px] text-primary">{plan.location}</Text>
            </Pressable>
          ) : null}
          {data.notes ? <Text className="mt-item text-[17px] leading-[22px]">{data.notes}</Text> : null}
          {data.linkUrl ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={linkTitle(data.linkLabel, data.linkUrl)}
              onPress={() =>
                void Linking.openURL(data.linkUrl ?? "").catch(() =>
                  toast.show({ message: t("That link couldn't be opened. 😕") }),
                )
              }
              className="mt-item min-h-[44px] flex-row items-center justify-center gap-stack self-start rounded-full bg-secondary px-margin active:opacity-60"
            >
              <SymbolView {...symbolProps("link")} size={16} tintColor={colors.primary} />
              <Text className="font-strong text-[15px] leading-[20px] text-primary" numberOfLines={1}>
                {linkTitle(data.linkLabel, data.linkUrl)}
              </Text>
            </Pressable>
          ) : null}

          {pollStatus ? (
            <PlanPoll
              id={id}
              data={data}
              justSet={setParam === "1"}
              nudging={nudging}
              linkBusy={linkBusy}
              onDecline={() => void declineAll()}
              onAnswer={(status) => void answer(status)}
              onNudgeAll={() => void nudge()}
              onShare={(kind) => void share(kind)}
              onRemoveOption={(kind, optionId, title) => void removeOption(kind, optionId, title)}
            />
          ) : null}

          {pollOpen || (pollStatus === "set" && !data.canManage && plan.myStatus === "pending") ? null : (
          <View className="mt-group flex-row gap-stack" accessibilityRole="radiogroup" accessibilityLabel={t("Are you going?")}>
            {(["confirmed", "declined"] as const).map((status) => {
              const on = plan.myStatus === status;
              return (
                <Pressable
                  key={status}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => void answer(status)}
                  className={cn(
                    "min-h-[48px] flex-1 items-center justify-center rounded-control px-inset",
                    on ? "bg-primary" : "bg-primary/15 active:bg-primary/20",
                  )}
                >
                  <Text className={cn("font-display text-[17px]", on ? "text-primary-foreground" : "text-primary")}>
                    {status === "confirmed" ? (on ? t("You're going") : t("Going")) : t("Can't go")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          )}

          {pollStatus ? null : votingLine ? (
            <View className="mt-group rounded-control bg-secondary px-inset py-item">
              <Text className="font-strong text-[15px] leading-[20px]">{votingLine}</Text>
            </View>
          ) : null}

          {!pollStatus && data.dateOptions.length > 0 ? (
            <View className={votingLine ? "mt-inset" : "mt-group"}>
              <Text accessibilityRole="header" className="mb-stack font-display text-[17px] leading-[22px]">
                {t("Which day works?")}
              </Text>
              {votingClosed ? null : (
                <Text className="mb-stack text-[13px] leading-[18px] text-muted-foreground">{t("Tick every one that works for you.")}</Text>
              )}
              {data.dateOptions.map((option) => {
                const label = rangeLabel(option.date, option.endDate ?? null);
                return (
                  <PollLine
                    key={option.id}
                    title={label}
                    detail={option.startTime ? timeLabel(option.startTime) : undefined}
                    yesCount={option.yesCount}
                    mine={option.myVote === "yes"}
                    closed={votingClosed}
                    onVote={() => void voteDate(option.id)}
                    onPick={data.canManage ? () => void pickDate(option.id, label) : undefined}
                  />
                );
              })}
            </View>
          ) : null}

          {!pollStatus && timeOptions.length > 0 ? (
            <View className="mt-group">
              <Text accessibilityRole="header" className="mb-stack font-display text-[17px] leading-[22px]">
                {t("What time works?")}
              </Text>
              {timeOptions.map((option) => {
                const label = option.endTime
                  ? `${timeLabel(option.startTime)} – ${timeLabel(option.endTime)}`
                  : timeLabel(option.startTime);
                return (
                  <PollLine
                    key={option.id}
                    title={label}
                    yesCount={option.yesCount}
                    mine={option.myVote === "yes"}
                    closed={votingClosed}
                    onVote={() => void voteTime(option.id)}
                    onPick={data.canManage ? () => void pickTime(option.id, label) : undefined}
                  />
                );
              })}
            </View>
          ) : null}

          {!pollStatus && data.ideas.length > 0 ? (
            <View className="mt-group">
              <Text accessibilityRole="header" className="mb-stack font-display text-[17px] leading-[22px]">
                {t("What should we do?")}
              </Text>
              {ideasOpen && !votingClosed && data.poll?.ideasPickOne ? (
                <Text className="mb-stack text-[13px] leading-[18px] text-muted-foreground">{t("Pick the one you like best.")}</Text>
              ) : null}
              {data.ideas.map((idea) => (
                <PollLine
                  key={idea.id}
                  title={idea.title}
                  yesCount={idea.yesCount}
                  mine={idea.myVote === "yes"}
                  chosen={idea.chosen}
                  closed={votingClosed || ideaChosen}
                  pickOne={data.poll?.ideasPickOne ?? false}
                  onVote={() => void voteIdea(idea.id)}
                  onPick={data.canManage && !ideaChosen ? () => void pickIdea(idea.id, idea.title) : undefined}
                />
              ))}
            </View>
          ) : null}

          <View className="mb-stack mt-group flex-row items-center gap-item">
            <Text accessibilityRole="header" className="flex-1 font-display text-[17px] leading-[22px]">
              {t("Who's in")}
            </Text>
            {removable ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditingGuests(!editingGuests)}
                className="-my-[11px] min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
              >
                <Text className="font-strong text-[15px] leading-[20px] text-primary">
                  {removing ? t("Done") : t("Edit guests")}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View className="mb-stack flex-row flex-wrap gap-stack">
            {pollOpen ? (
              <RsvpLabel status="confirmed">{t("{count} voted", { count: data.poll?.votedCount ?? 0 })}</RsvpLabel>
            ) : (
              <RsvpLabel status="confirmed">{t("{count} going", { count: counts.confirmed })}</RsvpLabel>
            )}
            {pollOpen ? (
              (data.poll?.peopleCount ?? 0) > (data.poll?.votedCount ?? 0) ? (
                <RsvpLabel status="pending">{t("{count} to vote", { count: (data.poll?.peopleCount ?? 0) - (data.poll?.votedCount ?? 0) })}</RsvpLabel>
              ) : null
            ) : counts.pending > 0 ? (
              <RsvpLabel status="pending">
                {pollStatus === "set" ? t("{count} to answer", { count: counts.pending }) : t("{count} not answered", { count: counts.pending })}
              </RsvpLabel>
            ) : null}
            {counts.declined > 0 ? <RsvpLabel status="declined">{t("{count} can't go", { count: counts.declined })}</RsvpLabel> : null}
          </View>
          {byRsvp(data.guests).map((guest) => {
            const status = rsvpOf(guest);
            const hasVoted = voterIds.has(guest.person.userId);
            const canNudge =
              data.canManage && guest.role !== "organiser" && status === "pending" && !(pollOpen && (hasVoted || data.poll?.closed));
            // Organisers see, once the plan is set, whether each person voted for what was chosen.
            const voteNote =
              guest.votedForThis === undefined ? undefined : guest.votedForThis ? t("Voted for this") : t("Voted for another option");
            // During the vote the organiser's own "going" isn't shown: nobody is going yet.
            const shown: Rsvp = pollOpen && status === "confirmed" ? "pending" : status;
            return (
              <PersonLine key={guest.person.userId} person={guest.person} note={guestNote(guest) ?? voteNote}>
                <RsvpLabel status={pollOpen && shown === "pending" && hasVoted ? "confirmed" : shown}>
                  {shown === "pending" ? t(pendingWord(hasVoted)) : t(STATUS[shown])}
                </RsvpLabel>
                {removing && guest.role === "guest" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("Remove {name} from the plan", { name: guest.person.name })}
                    onPress={() => void removeGuest(guest)}
                    className="min-h-[44px] min-w-[72px] items-center justify-center rounded-full bg-destructive/15 px-item active:bg-destructive/20"
                  >
                    <Text className="font-strong text-[15px] text-destructive">{t("Remove")}</Text>
                  </Pressable>
                ) : canNudge ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      guest.nudged
                        ? t("{name} was nudged", { name: guest.person.name })
                        : pollOpen
                          ? t("Nudge {name} to vote", { name: guest.person.name })
                          : t("Nudge {name} to reply", { name: guest.person.name })
                    }
                    accessibilityState={{ disabled: !!guest.nudged || nudging }}
                    disabled={!!guest.nudged || nudging}
                    onPress={() => void nudge([guest.person.userId])}
                    className={cn(
                      "min-h-[44px] min-w-[72px] items-center justify-center rounded-full px-item",
                      guest.nudged ? "bg-muted" : "bg-primary/15 active:bg-primary/20",
                    )}
                  >
                    <Text className={cn("font-strong text-[15px]", guest.nudged ? "text-muted-foreground" : "text-primary")}>
                      {guest.nudged ? t("Nudged") : t("Nudge")}
                    </Text>
                  </Pressable>
                ) : null}
              </PersonLine>
            );
          })}
          {outside.map((guest) => (
            <View key={guest.id} className="min-h-[60px] flex-row items-center gap-item py-stack">
              <Avatar person={{ name: guest.name, avatarUrl: null }} />
              <View className="flex-1">
                <Text className="font-display text-[17px] leading-[22px]" numberOfLines={1}>
                  {guest.name}
                </Text>
                <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
                  {guest.status === "pending" ? t("Voted by link") : t("Answered by link")}
                </Text>
              </View>
              {(() => {
                const status: Rsvp = guest.status === "pending" ? "pending" : guest.going ? "confirmed" : "declined";
                // Someone "to answer" by link has voted: that is how they got on the plan.
                return (
                  <RsvpLabel status={pollOpen && status === "pending" ? "confirmed" : status}>
                    {status === "pending" ? t(pendingWord(true)) : t(STATUS[status])}
                  </RsvpLabel>
                );
              })()}
              {removing ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("Remove {name} from the plan", { name: guest.name })}
                  onPress={() => void removeOutside(guest)}
                  className="min-h-[44px] min-w-[72px] items-center justify-center rounded-full bg-destructive/15 px-item active:bg-destructive/20"
                >
                  <Text className="font-strong text-[15px] text-destructive">{t("Remove")}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {waiting.length > 1 && !pollOpen ? (
            <Button className="mt-item" disabled={nudging} onPress={() => void nudge()}>
              {t("Nudge all {count} who haven't answered", { count: waiting.length })}
            </Button>
          ) : null}
          {data.canManage && inviting ? (
            <View className="mt-item">
              {invitable.length === 0 ? (
                <Text className="text-[17px] leading-[22px] text-muted-foreground">{t("All your friends are already invited.")}</Text>
              ) : (
                <FriendChips friends={invitable} chosen={chosen} onChange={setChosen} />
              )}
              <View className="mt-inset flex-row gap-stack">
                <Button className="flex-1" variant="tinted" onPress={() => setInviting(false)}>
                  {t("Cancel")}
                </Button>
                <Button className="flex-1" disabled={chosen.length === 0} onPress={() => void invite()}>
                  {t("Send invitations")}
                </Button>
              </View>
            </View>
          ) : data.canManage ? (
            <View className="mt-item flex-row gap-stack">
              <Button className="flex-1" variant="tinted" onPress={() => setInviting(true)}>
                {t("Invite friends")}
              </Button>
              <Button className="flex-1" disabled={linkBusy} onPress={() => void share(pollOpen ? "vote" : "join")}>
                {t("Share link")}
              </Button>
            </View>
          ) : null}
          {data.canManage ? (
            <View className="mt-stack">
              <Toggle
                label={t("Anyone with the link can join")}
                value={!!link?.url}
                disabled={linkBusy}
                onChange={(on) => void setLinkOn(on)}
              />
            </View>
          ) : null}

          <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
            {t("Photos")}
          </Text>
          {data.photos.length > 0 ? (
            <FlatList
              horizontal
              data={data.photos}
              keyExtractor={(photo) => photo.id}
              showsHorizontalScrollIndicator={false}
              ItemSeparatorComponent={() => <View style={{ width: space.stack }} />}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="imagebutton"
                  accessibilityLabel={t("Photo shared by {name}", { name: item.by.name })}
                  onPress={() =>
                    router.push({
                      pathname: "/photo",
                      params: { id: item.id, url: item.url, authorId: item.by.userId, name: item.by.name, mine: item.isMine ? "1" : "0" },
                    })
                  }
                  className="active:opacity-80"
                >
                  <Image
                    source={{ uri: item.url }}
                    contentFit="cover"
                    transition={200}
                    style={{ width: 120, height: 120, borderRadius: 14, backgroundColor: colors.muted }}
                  />
                </Pressable>
              )}
            />
          ) : (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">{t("Photos from the day will show up here.")}</Text>
          )}
          {photoPickingAvailable ? (
            <Button className="mt-item" variant="tinted" disabled={uploading} onPress={() => void addPhoto()}>
              {uploading ? t("Sharing…") : t("Add a photo")}
            </Button>
          ) : (
            <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{t("Update Cali to add photos here.")}</Text>
          )}

          <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
            {t("Comments")}
          </Text>
          {data.comments.length === 0 ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">{t("Say something to get it going.")}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}
      className="bg-background"
    >
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={data?.comments ?? []}
        keyExtractor={(comment) => comment.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: space.group }]}
        renderItem={({ item }) => (
          <View className="flex-row items-start gap-item py-stack">
            <Avatar person={item.author} size={36} />
            <View className="flex-1">
              <Text className="text-[13px] leading-[18px] text-muted-foreground">
                {item.author.name}, {timeAgo(item.createdAt)}
              </Text>
              <Text className="text-[17px] leading-[22px]">{item.text}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.isMine ? t("Delete your comment") : t("Report {name}'s comment", { name: item.author.name })}
              onPress={() => void commentAction(item)}
              className="h-[44px] w-[44px] items-center justify-center active:opacity-60"
            >
              <SymbolView {...symbolProps(item.isMine ? "trash" : "flag")} size={18} tintColor={colors.mutedForeground} />
            </Pressable>
          </View>
        )}
      />
      {data ? (
        <View
          className="flex-row items-end gap-stack bg-background px-margin pt-stack"
          style={{ paddingBottom: insets.bottom + space.stack }}
        >
          <Input
            className="max-h-[120px] flex-1"
            value={draft}
            onChangeText={setDraft}
            accessibilityLabel={t("Add a comment")}
            placeholder={t("Add a comment")}
            multiline
            maxLength={1000}
          />
          <Button disabled={sending || !draft.trim()} onPress={() => void send()}>
            {sending ? t("Sending…") : t("Send")}
          </Button>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
