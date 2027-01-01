import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useT } from "@/lib/i18n";
import { MAX_IDEAS, MAX_IDEA_LENGTH, type PollDraft } from "@/lib/polls";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** What could you do: a list of ideas, and whether each friend picks several or just one. */
export function PollIdeasStep({ draft, onChange }: { draft: PollDraft; onChange: (next: PollDraft) => void }) {
  const t = useT();
  const colors = useThemeColors();
  const [text, setText] = useState("");
  const idea = text.trim();
  const full = draft.ideas.length >= MAX_IDEAS;
  const twice = draft.ideas.some((other) => other.toLowerCase() === idea.toLowerCase());

  const add = () => {
    if (!idea || full || twice) return;
    onChange({ ...draft, ideas: [...draft.ideas, idea] });
    setText("");
  };

  return (
    <View>
      <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px]">
        {t("What could you do?")}
      </Text>
      <View className="mt-inset gap-stack">
        {draft.ideas.map((item) => (
          <View key={item} className="min-h-[52px] flex-row items-center rounded-control bg-secondary pl-inset">
            <Text className="flex-1 py-stack font-display text-[17px] leading-[22px]">{item}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Remove {title}", { title: item })}
              onPress={() => onChange({ ...draft, ideas: draft.ideas.filter((other) => other !== item) })}
              className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
            >
              <SymbolView {...symbolProps("xmark")} size={16} tintColor={colors.foreground} />
            </Pressable>
          </View>
        ))}
      </View>

      {full ? (
        <Text accessibilityLiveRegion="polite" className="mt-item text-[13px] leading-[18px] text-muted-foreground">
          {t("That's 8, the most a vote can have.")}
        </Text>
      ) : (
        <>
          <Text className="mb-stack mt-inset text-[13px] leading-[18px] text-muted-foreground">{t("Add an idea")}</Text>
          <View className="flex-row items-center gap-stack">
            <Input
              className="flex-1"
              value={text}
              onChangeText={setText}
              accessibilityLabel={t("Add an idea")}
              placeholder={t("Picnic in the park")}
              maxLength={MAX_IDEA_LENGTH}
              returnKeyType="done"
              onSubmitEditing={add}
            />
            <Button variant="tinted" disabled={!idea || twice} onPress={add}>
              {t("Add")}
            </Button>
          </View>
          {twice ? (
            <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-destructive">
              {t("That idea is already on the list.")}
            </Text>
          ) : null}
        </>
      )}

      <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
        {t("Each friend can pick")}
      </Text>
      <SegmentedControl
        options={[
          { label: t("Several"), value: "several" },
          { label: t("Just one"), value: "one" },
        ]}
        value={draft.pickOne ? "one" : "several"}
        onChange={(value) => onChange({ ...draft, pickOne: value === "one" })}
      />
    </View>
  );
}
