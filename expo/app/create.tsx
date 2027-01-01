import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, Toggle } from "@/components/native";
import { PollPrompt, PollSummary } from "@/components/poll/PollBox";
import { PollLiveSheet, type LivePoll } from "@/components/poll/PollLiveSheet";
import { PollSetup } from "@/components/poll/PollSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { InvitePicker } from "@/components/InvitePicker";
import { PlaceField, type Spot } from "@/components/PlaceField";
import { RepeatField } from "@/components/RepeatField";
import { RepeatVoteBox } from "@/components/RepeatVoteBox";
import { track, trackInvites } from "@/lib/analytics";
import { ApiError, createPlan, getGroup, getPlan, listFriends, listGroups, updatePlan } from "@/lib/api.gen";
import { addDays, dayKey, parseDay } from "@/lib/dates";
import { normalizeLink } from "@/lib/links";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { emptyVote, votePayload, type Repeat, type VoteDraft } from "@/lib/repeat";
import { clock, emptyPoll, optionCount, pollPayload, type PollDraft } from "@/lib/polls";
import { space } from "@/lib/theme";
import { sampleFriends, sampleGroupMemberIds, sampleGroups, useSampleData } from "@/lib/sample-data";
import { useLoad } from "@/lib/useLoad";
import { useT } from "@/lib/i18n";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HOUR = /^([01]\d|2[0-3]):00$/;

const atTime = (hours: number) => new Date(2000, 0, 1, hours, 0);

export default function CreatePlanScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const params = useLocalSearchParams<{ date?: string; time?: string; id?: string; invite?: string }>();
  const editing = params.id;
  const [title, setTitle] = useState("");
  const [place, setPlace] = useState("");
  const [day, setDay] = useState(() => (params.date && DAY.test(params.date) ? parseDay(params.date) : new Date()));
  // A plan over several days ends on a later day than it starts.
  const [severalDays, setSeveralDays] = useState(false);
  const [lastDay, setLastDay] = useState(() => addDays(day, 1));
  const [spot, setSpot] = useState<Spot | null>(null);
  const [link, setLink] = useState("");
  const [linkName, setLinkName] = useState("");
  // An hour tapped in the calendar's day view comes along as the start time.
  const startHour = params.time && HOUR.test(params.time) && !params.id ? Number(params.time.slice(0, 2)) : null;
  const [timed, setTimed] = useState(startHour !== null);
  const [time, setTime] = useState(() => atTime(startHour ?? 19));
  const [ends, setEnds] = useState(false);
  const [endTime, setEndTime] = useState(() => (startHour !== null && startHour >= 22 ? new Date(2000, 0, 1, 23, 59) : atTime((startHour ?? 19) + 2)));
  // What friends vote on. The poll is set up in its own steps and kept here, so leaving them loses nothing.
  const [poll, setPoll] = useState<PollDraft>(emptyPoll);
  const [pollReady, setPollReady] = useState(false);
  const [pollSteps, setPollSteps] = useState(false);
  // A plan that repeats: how often, until when, and the vote that opens before each of its dates.
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [repeatUntil, setRepeatUntil] = useState<string | null>(null);
  const [vote, setVote] = useState<VoteDraft>(emptyVote);
  // Editing a plan whose day or time is still being voted on leaves that part to the vote.
  const [dayOpen, setDayOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  // "Suggest a plan" on a friend opens this screen with that friend already ticked.
  const [invited, setInvited] = useState<string[]>(() => (params.invite && !params.id ? [params.invite] : []));
  // A poll that just started: its sheet offers the link before the screen closes.
  const [live, setLive] = useState<LivePoll | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const sample = useSampleData();
  // Store screenshots: made-up friends in place of the signed-in account's.
  const { data: friends } = useLoad(sample ? "create-friends-sample" : "create-friends", async () =>
    sample ? sampleFriends() : listFriends(),
  );
  const { data: groups } = useLoad(sample ? "create-groups-sample" : "create-groups", async () =>
    sample ? sampleGroups() : listGroups(),
  );
  const groupMemberIds = async (id: string) =>
    sample ? sampleGroupMemberIds(id) : (await getGroup({ id })).members.map((member) => member.person.userId);

  // Editing starts from the plan as it is saved.
  const [loaded, setLoaded] = useState(!editing);
  useEffect(() => {
    if (!editing) return;
    let current = true;
    getPlan({ id: editing })
      .then(({ plan, notes: saved, linkUrl, linkLabel, latitude, longitude, timeOptions: openTimes }) => {
        if (!current) return;
        setTitle(plan.title);
        setPlace(plan.location ?? "");
        setNotes(saved ?? "");
        setLink(linkUrl ?? "");
        setLinkName(linkLabel ?? "");
        if (latitude !== null && longitude !== null) setSpot({ latitude, longitude });
        if (plan.date) setDay(parseDay(plan.date));
        if (plan.date && plan.endDate && plan.endDate > plan.date) {
          setSeveralDays(true);
          setLastDay(parseDay(plan.endDate));
        } else if (plan.date) {
          setLastDay(addDays(parseDay(plan.date), 1));
        }
        if (plan.time) {
          const [h, m] = plan.time.split(":").map(Number);
          setTimed(true);
          setTime(new Date(2000, 0, 1, h ?? 19, m ?? 0));
        }
        if (plan.time && plan.endTime) {
          const [h, m] = plan.endTime.split(":").map(Number);
          setEnds(true);
          setEndTime(new Date(2000, 0, 1, h ?? 21, m ?? 0));
        }
        setDayOpen(!plan.dateConfirmed);
        setTimeOpen((openTimes ?? []).length > 0);
        setLoaded(true);
      })
      .catch(() => {
        if (current) setProblem(t("This plan couldn't be loaded. Go back and try again."));
      });
    return () => {
      current = false;
    };
  }, [editing]);

  const anyPoll = !editing && pollReady;
  const datePoll = anyPoll && poll.parts.includes("date");
  const timePoll = anyPoll && poll.parts.includes("time");
  // A plan with a vote at the start has no fixed day to repeat from.
  const repeating = !editing && !anyPoll ? repeat : null;

  const submit = async () => {
    const name = title.trim();
    if (!name) {
      setProblem(t("Give your plan a name."));
      return;
    }
    const endDate = severalDays && !datePoll ? dayKey(lastDay) : null;
    if (endDate !== null && endDate <= dayKey(day)) {
      setProblem(t("The last day has to be after the first day."));
      return;
    }
    const linkUrl = normalizeLink(link);
    if (link.trim() && !linkUrl) {
      setProblem(t("That link doesn't look like a web address. Try something like tickets.example.com."));
      return;
    }
    const linkLabel = linkUrl ? linkName.trim() || null : null;
    const voteEachTime = repeating ? votePayload(vote, timed) : undefined;
    if (repeating && vote.on && !voteEachTime) {
      setProblem(t("Choose at least one thing to vote on."));
      return;
    }
    const where = place.trim();
    setBusy(true);
    setProblem(null);
    const startsAt = clock(time);
    const endsAt = timed && ends ? clock(endTime) : null;
    try {
      if (editing) {
        await updatePlan({
          id: editing,
          title: name,
          // A day or time still being voted on is left to the vote.
          ...(dayOpen ? {} : { date: dayKey(day), endDate }),
          ...(timeOpen ? {} : { time: timed ? startsAt : null, endTime: endsAt }),
          location: where || null,
          latitude: where && spot ? spot.latitude : null,
          longitude: where && spot ? spot.longitude : null,
          linkUrl,
          linkLabel,
          notes: notes.trim() || null,
        });
        toast.show({ message: t("Plan saved ✅") });
        router.back();
        return;
      }
      const made = await createPlan({
        title: name,
        ...(datePoll ? {} : { date: dayKey(day) }),
        ...(timed && !timePoll ? { time: startsAt } : {}),
        ...(endsAt && !timePoll ? { endTime: endsAt } : {}),
        ...(anyPoll ? { poll: pollPayload(poll) } : {}),
        ...(where ? { location: where } : {}),
        ...(where && spot ? { latitude: spot.latitude, longitude: spot.longitude } : {}),
        ...(endDate ? { endDate } : {}),
        ...(linkUrl ? { linkUrl } : {}),
        ...(linkUrl && linkLabel ? { linkLabel } : {}),
        inviteUserIds: invited,
        ...(repeating ? { repeat: repeating } : {}),
        ...(repeating && repeatUntil ? { repeatUntil: repeatUntil < dayKey(day) ? dayKey(day) : repeatUntil } : {}),
        ...(voteEachTime ? { voteEachTime } : {}),
      });
      track("plan_created", {
        plan_number: made.planNumber,
        invitee_count: made.invitedCount,
        is_multi_day: endDate !== null || (datePoll && poll.severalDays),
      });
      if (anyPoll) {
        track("poll_created", {
          has_day: poll.parts.includes("date"),
          has_time: poll.parts.includes("time"),
          has_idea: poll.parts.includes("what"),
          option_count: optionCount(poll),
          friends_can_add: poll.guestsCanAdd,
          has_deadline: poll.deadline !== null,
        });
      }
      trackInvites(made.invitedCount);
      success();
      if (anyPoll) {
        setLive({ id: made.id, title: name, deadline: poll.deadline });
        return;
      }
      toast.show({
        message: repeating
          ? t("Repeating plan made 🔁")
          : invited.length > 0
            ? t("Plan made and invitations sent 🎉")
            : t("Plan made 🎉"),
      });
      router.back();
    } catch (error) {
      // Refused for its days or its poll rather than lost on the way.
      setProblem(
        error instanceof ApiError && (error.status === 400 || error.status === 409)
          ? t("That didn't work with these days or this poll. Check them and try again.")
          : t("Your plan wasn't saved. Check your connection and try again."),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: space.group },
        ]}
      >
        {editing ? <Stack.Screen options={{ title: t("Edit plan") }} /> : null}
        <Text className="mb-stack font-strong text-[13px] leading-[18px]">
          What's the plan?<Text className="font-strong text-[13px] text-destructive"> *</Text>
        </Text>
        <Input
          value={title}
          onChangeText={setTitle}
          accessibilityLabel={t("What's the plan?")}
          placeholder={t("Brunch, a hike, movie night…")}
          maxLength={120}
          autoFocus={!editing}
          returnKeyType="done"
        />

        <View className="mt-group gap-item">
          {dayOpen ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">
              {t("The day is being voted on. Pick the winner on the plan.")}
            </Text>
          ) : datePoll ? null : (
            <>
              <DateField
                label={severalDays ? t("First day") : t("Day")}
                value={day}
                onChange={(next) => {
                  setDay(next);
                  // The last day keeps following a first day moved past it.
                  if (dayKey(lastDay) <= dayKey(next)) setLastDay(addDays(next, 1));
                }}
              />
              <Toggle label={t("More than one day")} value={severalDays} onChange={setSeveralDays} />
              {severalDays ? <DateField label={t("Last day")} value={lastDay} onChange={setLastDay} /> : null}
            </>
          )}

          {timeOpen ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">
              {t("The time is being voted on. Pick the winner on the plan.")}
            </Text>
          ) : timePoll ? null : (
            <>
              <Toggle label={t("Set a time")} value={timed} onChange={setTimed} />
              {timed ? <DateField label={t("Starts")} value={time} onChange={setTime} mode="time" /> : null}
              {timed ? <Toggle label={t("Set an end time")} value={ends} onChange={setEnds} /> : null}
              {timed && ends ? <DateField label={t("Ends")} value={endTime} onChange={setEndTime} mode="time" /> : null}
            </>
          )}
        </View>

        {editing || anyPoll ? null : (
          <View className="mt-group">
            <RepeatField
              value={repeat}
              until={repeatUntil}
              first={dayKey(day)}
              onChange={(next, last) => {
                setRepeat(next);
                setRepeatUntil(last);
              }}
            />
            {repeating ? (
              <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
                {t("Each date is its own plan: friends answer every time.")}
              </Text>
            ) : null}
          </View>
        )}

        {editing ? null : (
          <View className="mt-group">
            {repeating ? (
              <RepeatVoteBox draft={vote} hasTime={timed} onChange={setVote} />
            ) : anyPoll ? (
              <>
                <PollSummary draft={poll} onEdit={() => setPollSteps(true)} />
                <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
                  {t("A plan that starts with a poll can't repeat. Remove the poll to make it repeat, with a vote before each date.")}
                </Text>
              </>
            ) : (
              <PollPrompt onStart={() => setPollSteps(true)} />
            )}
          </View>
        )}

        {!editing && friends && friends.friends.length > 0 ? (
          <View className="mt-group">
            <Text className="mb-stack font-strong text-[13px] leading-[18px]">{t("Invite friends")}</Text>
            <InvitePicker
              friends={friends.friends}
              groups={groups?.groups ?? []}
              chosen={invited}
              onChange={setInvited}
              groupMemberIds={groupMemberIds}
            />
          </View>
        ) : null}

        <Text className="mb-stack mt-group font-strong text-[13px] leading-[18px]">Where (optional)</Text>
        <PlaceField
          value={place}
          search={!sample}
          onChange={(text, picked) => {
            setPlace(text);
            setSpot(picked);
          }}
        />

        <Text className="mb-stack mt-group font-strong text-[13px] leading-[18px]">{t("Link (optional)")}</Text>
        <Input
          value={link}
          onChangeText={setLink}
          accessibilityLabel={t("Link")}
          placeholder={t("Paste a web address")}
          maxLength={500}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="done"
        />
        {link.trim() ? (
          <Input
            className="mt-stack"
            value={linkName}
            onChangeText={setLinkName}
            accessibilityLabel={t("Name of the link")}
            placeholder={t("Name it, such as “Buy tickets here”")}
            maxLength={60}
            returnKeyType="done"
          />
        ) : null}

        {editing ? (
          <>
            <Text className="mb-stack mt-group font-strong text-[13px] leading-[18px]">Notes (optional)</Text>
            <Input
              value={notes}
              onChangeText={setNotes}
              accessibilityLabel={t("Notes")}
              placeholder={t("Anything guests should know")}
              multiline
              maxLength={1000}
              className="min-h-[88px]"
              textAlignVertical="top"
            />
          </>
        ) : null}

        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[13px] leading-[18px] text-destructive">
            {problem}
          </Text>
        ) : null}
      </ScrollView>

      <View
        className="flex-row gap-stack bg-background px-margin pt-item"
        style={{ paddingBottom: insets.bottom + space.item }}
      >
        <Button className="flex-1" variant="tinted" onPress={() => router.back()}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" disabled={busy || !loaded || live !== null} onPress={() => void submit()}>
          {busy ? t("Saving…") : editing ? t("Save") : anyPoll ? t("Start voting") : t("Make plan")}
        </Button>
      </View>
      <PollLiveSheet
        poll={live}
        onDone={() => {
          const id = live?.id;
          setLive(null);
          if (id) router.replace(`/plan/${id}`);
          else router.back();
        }}
      />
      <PollSetup
        visible={pollSteps}
        draft={poll}
        onChange={setPoll}
        invited={invited}
        onInvite={setInvited}
        friends={friends?.friends ?? []}
        groups={groups?.groups ?? []}
        groupMemberIds={groupMemberIds}
        sample={sample}
        onClose={() => setPollSteps(false)}
        onDone={() => {
          setPollReady(true);
          setPollSteps(false);
          setProblem(null);
        }}
        onRemove={
          pollReady
            ? () => {
                setPoll(emptyPoll());
                setPollReady(false);
                setPollSteps(false);
              }
            : undefined
        }
      />
    </KeyboardAvoidingView>
  );
}
