import { useState } from "react";
import { Modal, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { track } from "@/lib/analytics";
import { sharePlanLink } from "@/lib/api.gen";
import { copyingAvailable, copyText } from "@/lib/clipboard";
import { success } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { pollShareWords } from "@/lib/poll-share";
import { shareLink } from "@/lib/share-link";
import { space } from "@/lib/theme";

export type LivePoll = { id: string; title: string; deadline: string | null };

/**
 * Shown right after "Start voting": the poll exists now, so its link does too. One tap copies a line written for a
 * group chat plus the link, so people without the app can vote as well. Done opens the new poll.
 */
export function PollLiveSheet({ poll, onDone }: { poll: LivePoll | null; onDone: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const words = poll ? pollShareWords(poll.title, poll.deadline) : "";

  const copy = async () => {
    if (!poll || busy) return;
    setBusy(true);
    try {
      const { url } = await sharePlanLink({ id: poll.id });
      if (copyingAvailable) {
        if (!(await copyText(`${words}\n${url}`))) {
          setState("failed");
          return;
        }
        success();
        track("plan_link_shared");
        setState("copied");
        return;
      }
      // An installed version from before copying existed: the phone's share sheet stands in.
      const outcome = await shareLink(words, url);
      if (outcome === "shared") track("plan_link_shared");
      setState(outcome === "failed" ? "failed" : "idle");
    } catch {
      setState("failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={poll !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onDone}>
      <View className="flex-1 bg-background">
        <ScrollView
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
            {t("Your poll is live 🗳️")}
          </Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
            {t("Copy the link and paste it in your group chat. Everyone can vote, with or without the app.")}
          </Text>

          <Text className="mt-group text-[13px] leading-[18px] text-muted-foreground">{t("This gets copied with the link")}</Text>
          <View className="mt-inline rounded-card bg-secondary px-inset py-item">
            <Text className="text-[15px] leading-[21px]">{words}</Text>
          </View>

          {state !== "idle" ? (
            <Text
              accessibilityLiveRegion="polite"
              className={
                state === "copied"
                  ? "mt-inset text-[15px] leading-[20px] text-foreground"
                  : "mt-inset text-[15px] leading-[20px] text-destructive"
              }
            >
              {state === "copied"
                ? t("Link copied. Paste it in your group chat 🔗")
                : t("The link wasn't copied. Try again. 😕")}
            </Text>
          ) : null}
        </ScrollView>

        <View className="gap-stack bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
          <Button
            disabled={busy}
            accessibilityLabel={poll ? t("Copy the vote link for {name}", { name: poll.title }) : undefined}
            onPress={() => void copy()}
          >
            {state === "copied" ? t("Copy again") : t("Copy link")}
          </Button>
          <Button variant="tinted" onPress={onDone}>
            {t("Done")}
          </Button>
        </View>
      </View>
    </Modal>
  );
}
