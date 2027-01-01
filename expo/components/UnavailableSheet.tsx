import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { OwnBlock } from "@/components/DayTimeline";
import { DateField, Toggle } from "@/components/native";
import { RepeatField } from "@/components/RepeatField";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { createUnavailable, deleteUnavailable } from "@/lib/api.gen";
import { shortDate, timeLabel } from "@/lib/dates";
import { success } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { repeatSentence, type Repeat } from "@/lib/repeat";
import { space } from "@/lib/theme";

const at = (hours: number) => new Date(2000, 0, 1, hours, 0);
const clock = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * Marks a day, or some of its hours, as unavailable, once or repeating, with a label only the person sees. Opened
 * on a block that exists, it shows that block and frees the time again: that one day, or every day it repeats on.
 * `day` closed is null.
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
  /** `date` is given when only that day of a repeating block was freed. */
  onRemoved: (id: string, date?: string) => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState(() => at(9));
  const [end, setEnd] = useState(() => at(12));
  const [label, setLabel] = useState("");
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [until, setUntil] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Each opening starts clean.
  useEffect(() => {
    if (!day) return;
    setAllDay(true);
    setStart(at(9));
    setEnd(at(12));
    setLabel("");
    setRepeat(null);
    setUntil(null);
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
        ...(repeat ? { repeat } : {}),
        ...(repeat && until ? { repeatUntil: until < day ? day : until } : {}),
      });
      success();
      onSaved(saved);
    } catch {
      setProblem(t("That didn't go through. Try again. 😕"));
    } finally {
      setBusy(false);
    }
  };

  // `onlyThisDay` frees one day of a repeating block and leaves the rest.
  const remove = async (onlyThisDay: boolean) => {
    if (!block || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await deleteUnavailable({ id: block.id, ...(onlyThisDay ? { date: block.date } : {}) });
      success();
      if (onlyThisDay) onRemoved(block.id, block.date);
      else onRemoved(block.id);
    } catch {
      setProblem(t("That didn't go through. Try again. 😕"));
    } finally {
      setBusy(false);
    }
  };

  const repeats = block ? repeatSentence(block.repeat) : null;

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
          {repeats ? (
            <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
              {block?.repeatUntil ? t("{repeats}, until {day}", { repeats: t(repeats), day: shortDate(block.repeatUntil) }) : t(repeats)}
            </Text>
          ) : null}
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
              {day ? (
                <RepeatField
                  value={repeat}
                  until={until}
                  first={day}
                  onChange={(next, last) => {
                    setRepeat(next);
                    setUntil(last);
                  }}
                />
              ) : null}
            </View>
          )}

          {problem ? (
            <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
        </ScrollView>

        <View className="gap-stack bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
          {block && repeats ? (
            <>
              <Button disabled={busy} onPress={() => void remove(true)}>
                {t("Free only this day")}
              </Button>
              <Button variant="tinted" disabled={busy} onPress={() => void remove(false)}>
                {t("Free every day it repeats")}
              </Button>
            </>
          ) : block ? (
            <Button disabled={busy} onPress={() => void remove(false)}>
              {t("Available again")}
            </Button>
          ) : (
            <Button disabled={busy} onPress={() => void save()}>
              {t("Mark unavailable")}
            </Button>
          )}
          <Button variant={block && repeats ? "ghost" : "tinted"} onPress={onClose}>
            {block ? t("Close") : t("Cancel")}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
