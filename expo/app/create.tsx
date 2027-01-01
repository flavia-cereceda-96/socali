import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { SymbolView } from "expo-symbols";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, SegmentedControl, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { InvitePicker } from "@/components/InvitePicker";
import { PlaceField, type Spot } from "@/components/PlaceField";
import { track, trackInvites } from "@/lib/analytics";
import { countFreeFriends, createPlan, getGroup, getPlan, listFriends, listGroups, updatePlan } from "@/lib/api.gen";
import { addDays, dayKey, parseDay } from "@/lib/dates";
import { normalizeLink } from "@/lib/links";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import {
  MAX_DAY_OPTIONS,
  MAX_IDEAS,
  MAX_TIME_OPTIONS,
  cleanIdeas,
  clock,
  pollDraftProblem,
  type PollDraftProblem,
  type PollPart,
} from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { sampleFriends, sampleGroupMemberIds, sampleGroups, useSampleData } from "@/lib/sample-data";
import { useLoad } from "@/lib/useLoad";
import { msg, useT } from "@/lib/i18n";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const POLL_PARTS: { part: PollPart; label: string }[] = [
  { part: "date", label: msg("The day") },
  { part: "time", label: msg("The time") },
  { part: "what", label: msg("What to do") },
];

const POLL_PROBLEMS: Record<Exclude<PollDraftProblem, null>, string> = {
  "last-before-first": msg("The last day has to be after the first day."),
  "same-days": msg("Two of the days to vote on are the same."),
  "same-times": msg("Two of the times to vote on are the same."),
  "few-ideas": msg("Add at least two ideas to vote on."),
  "same-ideas": msg("Two of the ideas are the same."),
  "deadline-past": msg("The voting deadline can't be in the past."),
};

type DayOption = { key: number; first: Date; last: Date };
type TimeOption = { key: number; at: Date };
type FreeCounts = { key: string; total: number; free: number[] };

const atTime = (hours: number) => new Date(2000, 0, 1, hours, 0);

export default function CreatePlanScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const colors = useThemeColors();
  const params = useLocalSearchParams<{ date?: string; id?: string; invite?: string }>();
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
  const [timed, setTimed] = useState(false);
  const [time, setTime] = useState(() => atTime(19));
  const [ends, setEnds] = useState(false);
  const [endTime, setEndTime] = useState(() => atTime(21));
  // What the guests vote on. Polls are set up when the plan is made.
  const [parts, setParts] = useState<PollPart[]>([]);
  const [pollInfo, setPollInfo] = useState(false);
  const [dayOptions, setDayOptions] = useState<DayOption[]>(() => [
    { key: 1, first: day, last: addDays(day, 1) },
    { key: 2, first: addDays(day, 7), last: addDays(day, 8) },
  ]);
  const [timeOptions, setTimeOptions] = useState<TimeOption[]>(() => [
    { key: 1, at: atTime(18) },
    { key: 2, at: atTime(20) },
  ]);
  const [ideas, setIdeas] = useState<string[]>(["", ""]);
  const [pickOne, setPickOne] = useState(false);
  const [hasDeadline, setHasDeadline] = useState(false);
  const [deadline, setDeadline] = useState(() => addDays(new Date(), 3));
  const [free, setFree] = useState<FreeCounts | null>(null);
  // Editing a plan whose day or time is still being voted on leaves that part to the vote.
  const [dayOpen, setDayOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  // "Suggest a plan" on a friend opens this screen with that friend already ticked.
  const [invited, setInvited] = useState<string[]>(() => (params.invite && !params.id ? [params.invite] : []));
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

  const datePoll = !editing && parts.includes("date");
  const timePoll = !editing && parts.includes("time");
  const whatPoll = !editing && parts.includes("what");
  const anyPoll = datePoll || timePoll || whatPoll;
  const pollDays = dayOptions.map((o) => ({ first: dayKey(o.first), last: severalDays ? dayKey(o.last) : null }));

  const togglePart = (part: PollPart) => {
    const on = !parts.includes(part);
    // The first day to vote on starts from the day already picked.
    if (on && part === "date") {
      setDayOptions((options) => options.map((o, i) => (i === 0 ? { ...o, first: day, last: addDays(day, 1) } : o)));
    }
    setParts(on ? [...parts, part] : parts.filter((p) => p !== part));
  };

  // How many of the invited friends have nothing on for each day put to a vote. Numbers only.
  const freeKey = datePoll && !sample && invited.length > 0 ? `${pollDays.map((d) => `${d.first}|${d.last ?? ""}`).join(",")}#${invited.join(",")}` : "";
  useEffect(() => {
    if (!freeKey) return;
    let current = true;
    const timer = setTimeout(() => {
      countFreeFriends({
        friendIds: invited.slice(0, 50),
        options: pollDays.map((d) => ({ date: d.first, ...(d.last && d.last > d.first ? { endDate: d.last } : {}) })),
      })
        .then((counted) => {
          if (current) setFree({ key: freeKey, total: counted.total, free: counted.options.map((o) => o.free) });
        })
        // Not knowing who is free never stops the plan from being made.
        .catch(() => undefined);
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [freeKey]);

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
    const pollProblem = pollDraftProblem(
      {
        ...(datePoll ? { days: pollDays } : {}),
        ...(timePoll ? { times: timeOptions.map((o) => clock(o.at)) } : {}),
        ...(whatPoll ? { ideas } : {}),
        deadline: anyPoll && hasDeadline ? dayKey(deadline) : null,
      },
      dayKey(new Date()),
    );
    if (pollProblem) {
      setProblem(t(POLL_PROBLEMS[pollProblem]));
      return;
    }
    const linkUrl = normalizeLink(link);
    if (link.trim() && !linkUrl) {
      setProblem(t("That link doesn't look like a web address. Try something like tickets.example.com."));
      return;
    }
    const linkLabel = linkUrl ? linkName.trim() || null : null;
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
        ...(anyPoll
          ? {
              poll: {
                ...(datePoll
                  ? { dates: pollDays.map((d) => ({ date: d.first, ...(d.last ? { endDate: d.last } : {}) })) }
                  : {}),
                ...(timePoll ? { times: timeOptions.map((o) => ({ time: clock(o.at) })) } : {}),
                ...(whatPoll ? { ideas: cleanIdeas(ideas), ideasPickOne: pickOne } : {}),
                ...(hasDeadline ? { deadline: dayKey(deadline) } : {}),
              },
            }
          : {}),
        ...(where ? { location: where } : {}),
        ...(where && spot ? { latitude: spot.latitude, longitude: spot.longitude } : {}),
        ...(endDate ? { endDate } : {}),
        ...(linkUrl ? { linkUrl } : {}),
        ...(linkUrl && linkLabel ? { linkLabel } : {}),
        inviteUserIds: invited,
      });
      track("plan_created", {
        plan_number: made.planNumber,
        invitee_count: made.invitedCount,
        is_multi_day: endDate !== null || (datePoll && severalDays),
      });
      trackInvites(made.invitedCount);
      success();
      toast.show({
        message: anyPoll
          ? t("Plan made. Voting is open 🗳️")
          : invited.length > 0
            ? t("Plan made and invitations sent 🎉")
            : t("Plan made 🎉"),
      });
      router.back();
    } catch {
      setProblem(t("Your plan wasn't saved. Check your connection and try again."));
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

        {!editing ? (
          <View className="mt-group">
            <View className="flex-row items-center">
              <Text accessibilityRole="header" className="flex-1 font-strong text-[13px] leading-[18px]">
                {t("Need a poll?")}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("What a poll does")}
                accessibilityState={{ expanded: pollInfo }}
                onPress={() => setPollInfo(!pollInfo)}
                className="-my-[11px] min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
              >
                <SymbolView {...symbolProps("info.circle")} size={20} tintColor={colors.primary} />
              </Pressable>
            </View>
            {pollInfo ? (
              <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">
                {t(
                  "Not sure yet? Let your guests vote on the day, the time or what to do. Everyone ticks what works for them, you watch the votes come in and pick the winner. A deadline keeps it moving.",
                )}
              </Text>
            ) : null}
            <View className="mt-stack flex-row flex-wrap gap-stack">
              {POLL_PARTS.map(({ part, label }) => {
                const on = parts.includes(part);
                return (
                  <Pressable
                    key={part}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={t("Vote on: {what}", { what: t(label) })}
                    onPress={() => togglePart(part)}
                    className={cn(
                      "min-h-[44px] items-center justify-center rounded-full px-inset",
                      on ? "bg-primary" : "bg-secondary active:bg-muted",
                    )}
                  >
                    <Text className={cn("font-strong text-[15px] leading-[20px]", on && "text-primary-foreground")}>{t(label)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View className="mt-group gap-item">
          {dayOpen ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">
              {t("The day is being voted on. Pick the winner on the plan.")}
            </Text>
          ) : datePoll ? (
            <>
              <Text accessibilityRole="header" className="font-strong text-[13px] leading-[18px]">
                {t("Days to vote on")}
              </Text>
              {dayOptions.map((option, index) => {
                const update = (changes: Partial<DayOption>) =>
                  setDayOptions((options) => options.map((o) => (o.key === option.key ? { ...o, ...changes } : o)));
                const counted = free && free.key === freeKey ? free.free[index] : undefined;
                return (
                  <View key={option.key} className="gap-stack">
                    <DateField
                      label={severalDays ? t("Option {n}, first day", { n: index + 1 }) : t("Option {n}", { n: index + 1 })}
                      value={option.first}
                      onChange={(next) =>
                        update({ first: next, ...(dayKey(option.last) <= dayKey(next) ? { last: addDays(next, 1) } : {}) })
                      }
                    />
                    {severalDays ? (
                      <DateField label={t("Last day")} value={option.last} onChange={(next) => update({ last: next })} />
                    ) : null}
                    {counted !== undefined || dayOptions.length > 2 ? (
                      <View className="min-h-[28px] flex-row items-center gap-item">
                        <Text className="flex-1 text-[13px] leading-[18px] text-muted-foreground">
                          {counted !== undefined && free
                            ? t("{free} of {total} invited friends are free", { free: counted, total: free.total })
                            : ""}
                        </Text>
                        {dayOptions.length > 2 ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("Remove option {n}", { n: index + 1 })}
                            onPress={() => setDayOptions((options) => options.filter((o) => o.key !== option.key))}
                            className="-my-[8px] min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
                          >
                            <Text className="font-strong text-[15px] leading-[20px] text-destructive">{t("Remove")}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
              {dayOptions.length < MAX_DAY_OPTIONS ? (
                <Button
                  variant="tinted"
                  onPress={() =>
                    setDayOptions((options) => {
                      const last = options[options.length - 1];
                      const first = addDays(last?.first ?? day, 1);
                      return [...options, { key: Math.max(0, ...options.map((o) => o.key)) + 1, first, last: addDays(first, 1) }];
                    })
                  }
                >
                  {t("Add another day")}
                </Button>
              ) : null}
              <Toggle label={t("More than one day")} value={severalDays} onChange={setSeveralDays} />
            </>
          ) : (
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
          ) : timePoll ? (
            <>
              <Text accessibilityRole="header" className="mt-item font-strong text-[13px] leading-[18px]">
                {t("Times to vote on")}
              </Text>
              {timeOptions.map((option, index) => (
                <View key={option.key} className="flex-row items-center gap-item">
                  <View className="flex-1">
                    <DateField
                      label={t("Option {n}", { n: index + 1 })}
                      value={option.at}
                      mode="time"
                      onChange={(next) =>
                        setTimeOptions((options) => options.map((o) => (o.key === option.key ? { ...o, at: next } : o)))
                      }
                    />
                  </View>
                  {timeOptions.length > 2 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("Remove option {n}", { n: index + 1 })}
                      onPress={() => setTimeOptions((options) => options.filter((o) => o.key !== option.key))}
                      className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
                    >
                      <SymbolView {...symbolProps("xmark.circle")} size={22} tintColor={colors.mutedForeground} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
              {timeOptions.length < MAX_TIME_OPTIONS ? (
                <Button
                  variant="tinted"
                  onPress={() =>
                    setTimeOptions((options) => {
                      const last = options[options.length - 1]?.at ?? atTime(18);
                      const at = new Date(2000, 0, 1, Math.min(last.getHours() + 1, 23), last.getMinutes());
                      return [...options, { key: Math.max(0, ...options.map((o) => o.key)) + 1, at }];
                    })
                  }
                >
                  {t("Add another time")}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <Toggle label={t("Set a time")} value={timed} onChange={setTimed} />
              {timed ? <DateField label={t("Starts")} value={time} onChange={setTime} mode="time" /> : null}
              {timed ? <Toggle label={t("Set an end time")} value={ends} onChange={setEnds} /> : null}
              {timed && ends ? <DateField label={t("Ends")} value={endTime} onChange={setEndTime} mode="time" /> : null}
            </>
          )}
        </View>

        {whatPoll ? (
          <View className="mt-group gap-stack">
            <Text accessibilityRole="header" className="font-strong text-[13px] leading-[18px]">
              {t("Ideas to vote on")}
            </Text>
            {ideas.map((idea, index) => (
              <Input
                key={index}
                value={idea}
                onChangeText={(text) => setIdeas((all) => all.map((other, i) => (i === index ? text : other)))}
                accessibilityLabel={t("Idea {n}", { n: index + 1 })}
                placeholder={index === 0 ? t("Bowling") : index === 1 ? t("Dinner and drinks") : t("Another idea")}
                maxLength={120}
                returnKeyType="done"
              />
            ))}
            {ideas.length < MAX_IDEAS ? (
              <Button variant="tinted" onPress={() => setIdeas((all) => [...all, ""])}>
                {t("Add another idea")}
              </Button>
            ) : null}
            <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{t("Each guest can pick")}</Text>
            <SegmentedControl
              options={[
                { label: t("Several ideas"), value: "several" },
                { label: t("One idea"), value: "one" },
              ]}
              value={pickOne ? "one" : "several"}
              onChange={(value) => setPickOne(value === "one")}
            />
          </View>
        ) : null}

        {anyPoll ? (
          <View className="mt-group gap-item">
            <Toggle
              label={t("Set a voting deadline")}
              detail={t("Voting closes at the end of that day.")}
              value={hasDeadline}
              onChange={setHasDeadline}
            />
            {hasDeadline ? <DateField label={t("Last day to vote")} value={deadline} onChange={setDeadline} /> : null}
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
        ) : friends && friends.friends.length > 0 ? (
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
        <Button className="flex-1" disabled={busy || !loaded} onPress={() => void submit()}>
          {busy ? t("Saving…") : editing ? t("Save") : t("Make plan")}
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}
