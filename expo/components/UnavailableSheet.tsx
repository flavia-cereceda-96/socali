import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { OwnBlock } from "@/components/DayTimeline";
import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { createUnavailable, deleteUnavailable } from "@/lib/api.gen";
import { shortDate, timeLabel } from "@/lib/dates";
import { success } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const at = (hours: number) => new Date(2000, 0, 1, hours, 0);
const clock = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * Marks a day, or some of its hours, as unavailable, with a label only the person sees. Opened on a block that
 * exists, it shows that block and frees the time again. `day` closed is null.
 */
export function UnavailableSheet({
  day,
  block,
  onClose,
  onSaved,
  onRemoved,
}: {
  day: string | null;
  block: OwnBlock | null;
  onClose: () => void;
  onSaved: (block: OwnBlock) => void;
  onRemoved: (id: string) => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState(() => at(9));
  const [end, setEnd] = useState(() => at(12));
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Each opening starts clean.
  useEffect(() => {
    if (!day) return;
    setAllDay(true);
    setStart(at(9));
    setEnd(at(12));
    setLabel("");
    setProblem(null);
    setBusy(false);
  }, [day, block]);

  const save = async () => {
    if (!day || busy) return;
    if (!allDay && clock(end) <= clock(start)) {
      setProblem(t("The end must be after the start."));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const name = label.trim();
      const saved = await createUnavailable({
        date: day,
        ...(allDay ? {} : { start: clock(start), end: clock(end) }),
        ...(name ? { label: name } : {}),
      });
      success();
      onSaved(saved);
    } catch {
      setProblem(t("That didn't go through. Try again. 😕"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!block || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await deleteUnavailable({ id: block.id });
      success();
      onRemoved(block.id);
    } catch {
      setProblem(t("That didn't go through. Try again. 😕"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={day !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        className="bg-background"
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            readable,
            {
              paddingHorizontal: space.margin,
              paddingTop: (Platform.OS === "ios" ? 0 : insets.top) + space.group,
              paddingBottom: space.group,
            },
          ]}
        >
          <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
            {block ? (block.label ?? t("Unavailable")) : t("Mark unavailable")}
          </Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
            {block
              ? `${day ? shortDate(day) : ""} · ${
                  block.start && block.end ? `${timeLabel(block.start)} – ${timeLabel(block.end)}` : t("All day")
                }`
              : day
                ? shortDate(day)
                : ""}
          </Text>
          <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">
            {t("Friends only see that you're busy for this time. They never see why.")}
          </Text>

          {block ? null : (
            <View className="mt-group gap-item">
              <Toggle label={t("All day")} value={allDay} onChange={setAllDay} />
              {allDay ? null : <DateField label={t("Starts")} value={start} onChange={setStart} mode="time" />}
              {allDay ? null : <DateField label={t("Ends")} value={end} onChange={setEnd} mode="time" />}
              <View>
                <Text className="mb-stack font-strong text-[13px] leading-[18px]">{t("Private label (optional)")}</Text>
                <Input
                  value={label}
                  onChangeText={setLabel}
                  accessibilityLabel={t("Private label (optional)")}
                  placeholder={t("Admin day, rest, family…")}
                  maxLength={60}
                  returnKeyType="done"
                />
                <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{t("Only you see this label.")}</Text>
              </View>
            </View>
          )}

          {problem ? (
            <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
        </ScrollView>

        <View className="gap-stack bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
          {block ? (
            <Button disabled={busy} onPress={() => void remove()}>
              {t("Available again")}
            </Button>
          ) : (
            <Button disabled={busy} onPress={() => void save()}>
              {t("Mark unavailable")}
            </Button>
          )}
          <Button variant="tinted" onPress={onClose}>
            {block ? t("Close") : t("Cancel")}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
