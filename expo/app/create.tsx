import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { InvitePicker } from "@/components/InvitePicker";
import { PlaceField, type Spot } from "@/components/PlaceField";
import { track, trackInvites } from "@/lib/analytics";
import { createPlan, getGroup, getPlan, listFriends, listGroups, updatePlan } from "@/lib/api.gen";
import { addDays, dayKey, parseDay } from "@/lib/dates";
import { normalizeLink } from "@/lib/links";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { sampleFriends, sampleGroupMemberIds, sampleGroups, useSampleData } from "@/lib/sample-data";
import { useLoad } from "@/lib/useLoad";
import { useT } from "@/lib/i18n";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default function CreatePlanScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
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
  const [time, setTime] = useState(() => new Date(2000, 0, 1, 19, 0));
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
      .then(({ plan, notes: saved, linkUrl, linkLabel, latitude, longitude }) => {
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
        setLoaded(true);
      })
      .catch(() => {
        if (current) setProblem(t("This plan couldn't be loaded. Go back and try again."));
      });
    return () => {
      current = false;
    };
  }, [editing]);

  const submit = async () => {
    const name = title.trim();
    if (!name) {
      setProblem(t("Give your plan a name."));
      return;
    }
    const endDate = severalDays ? dayKey(lastDay) : null;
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
    const where = place.trim();
    setBusy(true);
    setProblem(null);
    const clock = `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}`;
    try {
      if (editing) {
        await updatePlan({
          id: editing,
          title: name,
          date: dayKey(day),
          time: timed ? clock : null,
          location: where || null,
          latitude: where && spot ? spot.latitude : null,
          longitude: where && spot ? spot.longitude : null,
          endDate,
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
        date: dayKey(day),
        ...(timed ? { time: clock } : {}),
        ...(where ? { location: where } : {}),
        ...(where && spot ? { latitude: spot.latitude, longitude: spot.longitude } : {}),
        ...(endDate ? { endDate } : {}),
        ...(linkUrl ? { linkUrl } : {}),
        ...(linkUrl && linkLabel ? { linkLabel } : {}),
        inviteUserIds: invited,
      });
      track("plan_created", { plan_number: made.planNumber, invitee_count: made.invitedCount, is_multi_day: endDate !== null });
      trackInvites(made.invitedCount);
      success();
      toast.show({ message: invited.length > 0 ? t("Plan made and invitations sent 🎉") : t("Plan made 🎉") });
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

        <View className="mt-group gap-item">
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
          <Toggle label={t("Set a time")} value={timed} onChange={setTimed} />
          {timed ? <DateField label={t("Time")} value={time} onChange={setTime} mode="time" /> : null}
        </View>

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
