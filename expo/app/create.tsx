import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createPlan, listFriends } from "@/lib/api.gen";
import { dayKey, parseDay } from "@/lib/dates";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default function CreatePlanScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const params = useLocalSearchParams<{ date?: string }>();
  const [title, setTitle] = useState("");
  const [place, setPlace] = useState("");
  const [day, setDay] = useState(() => (params.date && DAY.test(params.date) ? parseDay(params.date) : new Date()));
  const [timed, setTimed] = useState(false);
  const [time, setTime] = useState(() => new Date(2000, 0, 1, 19, 0));
  const [invited, setInvited] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { data: friends } = useLoad("create-friends", listFriends);

  const submit = async () => {
    const name = title.trim();
    if (!name) {
      setProblem("Give your plan a name.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await createPlan({
        title: name,
        date: dayKey(day),
        ...(timed
          ? { time: `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}` }
          : {}),
        ...(place.trim() ? { location: place.trim() } : {}),
        inviteUserIds: invited,
      });
      success();
      toast.show({ message: invited.length > 0 ? "Plan made and invitations sent" : "Plan made" });
      router.back();
    } catch {
      setProblem("Your plan wasn't saved. Check your connection and try again.");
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
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: space.group },
        ]}
      >
        <Text className="mb-stack font-strong text-[13px] leading-[18px]">What's the plan?</Text>
        <Input
          value={title}
          onChangeText={setTitle}
          accessibilityLabel="What's the plan?"
          placeholder="Brunch, a hike, movie night…"
          maxLength={120}
          autoFocus
          returnKeyType="done"
        />

        <View className="mt-group gap-item">
          <DateField label="Day" value={day} onChange={setDay} />
          <Toggle label="Set a time" value={timed} onChange={setTimed} />
          {timed ? <DateField label="Time" value={time} onChange={setTime} mode="time" /> : null}
        </View>

        <Text className="mb-stack mt-group font-strong text-[13px] leading-[18px]">Where (optional)</Text>
        <Input
          value={place}
          onChangeText={setPlace}
          accessibilityLabel="Where"
          placeholder="A place or address"
          maxLength={200}
          returnKeyType="done"
        />

        {friends && friends.friends.length > 0 ? (
          <View className="mt-group">
            <Text className="mb-stack font-strong text-[13px] leading-[18px]">Invite friends</Text>
            <View className="flex-row flex-wrap gap-stack">
              {friends.friends.map((friend) => {
                const on = invited.includes(friend.userId);
                return (
                  <Pressable
                    key={friend.userId}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={friend.name}
                    onPress={() => {
                      tick();
                      setInvited((ids) => (on ? ids.filter((id) => id !== friend.userId) : [...ids, friend.userId]));
                    }}
                    className={cn(
                      "min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-inset",
                      on ? "bg-primary" : "bg-secondary active:bg-muted",
                    )}
                  >
                    <Text
                      className={cn("font-strong text-[17px] leading-[22px]", on && "text-primary-foreground")}
                      numberOfLines={1}
                    >
                      {friend.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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
          Cancel
        </Button>
        <Button className="flex-1" disabled={busy} onPress={() => void submit()}>
          {busy ? "Saving…" : "Make plan"}
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}
