import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field } from "@/components/Field";
import { Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { blockPerson, reportContent, type ReportContentInput } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { msg, useT } from "@/lib/i18n";

type Reason = ReportContentInput["reason"];
const REASONS: { value: Reason; label: string }[] = [
  { value: "harassment", label: msg("Harassment") },
  { value: "inappropriate", label: msg("Inappropriate content") },
  { value: "spam", label: msg("Spam") },
  { value: "other", label: msg("Something else") },
];
const KINDS: ReportContentInput["contentType"][] = ["profile", "event_comment", "event_photo", "event", "group"];

export default function ReportScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const params = useLocalSearchParams<{ type?: string; id?: string; authorId?: string; name?: string }>();
  const [reason, setReason] = useState<Reason>("harassment");
  const [details, setDetails] = useState("");
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const kind = KINDS.find((k) => k === params.type);
  const who = params.name || t("this person");

  const submit = async () => {
    if (!kind || !params.id || !params.authorId) return;
    setBusy(true);
    setProblem(null);
    try {
      await reportContent({
        contentType: kind,
        contentId: params.id,
        authorId: params.authorId,
        reason,
        ...(details.trim() ? { details: details.trim() } : {}),
      });
      if (block) await blockPerson({ userId: params.authorId });
      toast.show({ message: block ? t("Reported and blocked 🚩") : t("Report sent. It's now hidden from you. 🚩") });
      router.back();
    } catch {
      setProblem(t("Your report wasn't sent. Check your connection and try again."));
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
        <Text className="text-[17px] leading-[22px] text-muted-foreground">
          {t("Your report goes to the review team. {who} isn't told who sent it.", { who })}
        </Text>
        <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
          {t("What's wrong?")}
        </Text>
        <View accessibilityRole="radiogroup">
          {REASONS.map((option) => {
            const on = option.value === reason;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(option.label)}
                onPress={() => {
                  tick();
                  setReason(option.value);
                }}
                className="min-h-[48px] flex-row items-center gap-item active:opacity-60"
              >
                <View
                  className={cn(
                    "h-[22px] w-[22px] items-center justify-center rounded-full border-2",
                    on ? "border-primary" : "border-muted-foreground",
                  )}
                >
                  {on ? <View className="h-[10px] w-[10px] rounded-full bg-primary" /> : null}
                </View>
                <Text className="flex-1 text-[17px] leading-[22px]">{t(option.label)}</Text>
              </Pressable>
            );
          })}
        </View>
        <Field label={t("Details (optional)")} problem={problem}>
          <Input
            value={details}
            onChangeText={setDetails}
            accessibilityLabel={t("Details")}
            placeholder={t("Anything the review team should know")}
            multiline
            maxLength={1000}
            className="min-h-[88px]"
            textAlignVertical="top"
          />
        </Field>
        <View className="mt-group">
          <Toggle
            label={t("Also block {who}", { who })}
            detail={t("Their profile and everything they post is hidden from you.")}
            value={block}
            onChange={setBlock}
          />
        </View>
      </ScrollView>
      <View
        className="flex-row gap-stack bg-background px-margin pt-item"
        style={{ paddingBottom: insets.bottom + space.item }}
      >
        <Button className="flex-1" variant="tinted" onPress={() => router.back()}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" disabled={busy || !kind} onPress={() => void submit()}>
          {busy ? t("Sending…") : t("Send report")}
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}
