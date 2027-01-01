import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CalMascot } from "@/components/CalMascot";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { openOverHome } from "@/lib/after-sign-in";
import { trackRsvp } from "@/lib/analytics";
import { answerInvite, ApiError, getInvite, joinInviteToVote } from "@/lib/api.gen";
import { rangeLabel, timeLabel } from "@/lib/dates";
import { success } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { inviteRoute, inviteStep, rememberInvite } from "@/lib/invite-link";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/supabase-auth";
import { depth, space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";

/**
 * Where a plan's invite link lands when the app is installed: who invited, the plan, and a one-tap answer.
 * Nobody types a name here, the account is the guest. People without the app get the website's page instead.
 */
export default function InviteScreen() {
  const t = useT();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { token: raw } = useLocalSearchParams<{ token: string }>();
  const token = typeof raw === "string" ? raw : "";
  const { session, loading: sessionLoading } = useSession();
  const signedIn = !!session;
  const [busy, setBusy] = useState<"confirmed" | "declined" | null>(null);

  // null: the link is off, old or mistyped.
  const { data, failed, loading, reload } = useLoad(`invite-${token}-${session?.user.id ?? "out"}`, async () => {
    if (sessionLoading) return undefined;
    if (!inviteRoute(token)) return null;
    try {
      return await getInvite({ token });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  });
  useEffect(() => {
    if (!sessionLoading) void reload();
  }, [sessionLoading, reload]);

  const step = data ? inviteStep(data.myAnswer, signedIn) : null;
  // Someone who already answered, or whose plan it is, has nothing to answer here.
  const opened = useRef(false);
  useEffect(() => {
    if (!data || step !== "open-plan" || opened.current) return;
    opened.current = true;
    openOverHome(`/plan/${data.planId}`);
  }, [data, step]);

  const leave = () => router.replace(signedIn ? "/home" : "/");

  const answer = async (status: "confirmed" | "declined") => {
    if (!data || busy) return;
    setBusy(status);
    try {
      const saved = await answerInvite({ token, status });
      trackRsvp(saved);
      if (status === "confirmed") success();
      opened.current = true;
      openOverHome(`/plan/${saved.planId}`);
    } catch (error) {
      setBusy(null);
      if (error instanceof ApiError && error.status === 404) {
        toast.show({ message: t("This invite isn't available anymore. 😕") });
        void reload();
      } else {
        toast.show({ message: t("That didn't go through. Try again. 😕") });
      }
    }
  };

  /** While the group votes, the link adds the person as still to answer and goes straight to the vote. */
  const joinAndVote = async () => {
    if (!data || busy) return;
    setBusy("confirmed");
    try {
      const joined = await joinInviteToVote({ token });
      opened.current = true;
      openOverHome(`/vote/${joined.planId}`);
    } catch (error) {
      setBusy(null);
      if (error instanceof ApiError && error.status === 404) {
        toast.show({ message: t("This invite isn't available anymore. 😕") });
        void reload();
      } else {
        toast.show({ message: t("That didn't go through. Try again. 😕") });
      }
    }
  };

  // Straight to the vote, without a tap. If joining fails, the buttons below stay to try again.
  const tried = useRef(false);
  useEffect(() => {
    if (!data?.pollOpen || step !== "answer" || tried.current) return;
    tried.current = true;
    void joinAndVote();
  }, [data, step]);

  const logIn = (screen: "/login" | "/signup") => {
    rememberInvite(token);
    router.push(screen);
  };

  const when = data
    ? data.date
      ? `${rangeLabel(data.date, data.endDate)}${data.time && !data.endDate ? `, ${timeLabel(data.time)}` : ""}`
      : t("Date to be decided")
    : "";

  return (
    <View className="flex-1 bg-mint dark:bg-background">
      <ScrollView
        className="flex-1"
        contentContainerStyle={[
          readable,
          {
            flexGrow: 1,
            paddingHorizontal: space.margin,
            paddingTop: insets.top + space.inset,
            paddingBottom: insets.bottom + space.group,
          },
        ]}
      >
        <Text accessibilityRole="header" className="font-display text-base tracking-[5px] text-ink dark:text-foreground">
          CALI
        </Text>

        <View
          className="mt-group h-[128px] w-[128px] items-center justify-center self-center rounded-full bg-white"
          style={depth.sticker}
        >
          <CalMascot mood={data === null ? "sleepy" : "excited"} size={104} />
        </View>

        {data === null ? (
          <>
            <Text accessibilityRole="header" className="mt-group text-center font-display text-[28px] leading-[34px] text-ink dark:text-foreground">
              {t("This invite isn't available")}
            </Text>
            <Text className="mt-item text-center text-[17px] leading-[24px] text-mint-ink dark:text-muted-foreground">
              {t("The link may have been turned off. Ask the organiser for a new one.")}
            </Text>
            <Button className="mt-group" onPress={leave}>
              {signedIn ? t("Go to my plans") : t("Continue")}
            </Button>
          </>
        ) : failed && !data ? (
          <>
            <Text className="mt-group text-center text-[17px] leading-[24px] text-ink dark:text-foreground">
              {t("We couldn't load {what}. Check your connection and try again.", { what: t("the invite") })}
            </Text>
            <Button className="mt-group" variant="tinted" onPress={() => void reload()}>
              {t("Retry")}
            </Button>
          </>
        ) : !data || sessionLoading || loading || step === "open-plan" ? (
          <View accessibilityLabel={t("Loading")} className="mt-group items-center gap-item">
            <View className="h-[16px] w-1/2 rounded-full bg-white/70 dark:bg-muted" />
            <View className="h-[30px] w-3/4 rounded-full bg-white/70 dark:bg-muted" />
            <View className="mt-item h-[120px] w-full rounded-card bg-white/70 dark:bg-muted" />
          </View>
        ) : (
          <>
            <Text className="mt-group text-center font-strong text-[15px] leading-[20px] text-mint-ink dark:text-muted-foreground">
              {data.pollOpen
                ? data.inviterName
                  ? t("{name} wants your vote", { name: data.inviterName })
                  : t("Your vote is needed")
                : data.inviterName
                  ? t("{name} invited you", { name: data.inviterName })
                  : t("You're invited")}
            </Text>
            <Text accessibilityRole="header" className="mt-stack text-center font-display text-[32px] leading-[38px] text-ink dark:text-foreground">
              {data.title}
            </Text>

            <View className="mt-group rounded-card bg-white p-inset dark:bg-card" style={depth.sticker}>
              <Text className="font-display text-[19px] leading-6 text-ink dark:text-foreground">{when}</Text>
              {data.location ? (
                <Text className="mt-stack text-[17px] leading-[22px] text-ink dark:text-foreground">{data.location}</Text>
              ) : null}
              {data.goingCount > 0 ? (
                <Text className="mt-stack font-strong text-[15px] leading-[20px] text-mint-ink dark:text-muted-foreground">
                  {t("{count} going", { count: data.goingCount })}
                </Text>
              ) : null}
            </View>

            {step === "answer" && data.pollOpen ? (
              <>
                <Button className="mt-group" disabled={busy !== null} onPress={() => void joinAndVote()}>
                  {busy === "confirmed" ? t("Saving…") : t("Vote now")}
                </Button>
                <Button
                  className="mt-stack bg-white active:bg-white/80 dark:bg-card"
                  variant="tinted"
                  disabled={busy !== null}
                  onPress={() => void answer("declined")}
                >
                  {busy === "declined" ? t("Saving…") : t("Can't make it at all")}
                </Button>
                <Button className="mt-stack" variant="ghost" disabled={busy !== null} onPress={leave}>
                  {t("Not now")}
                </Button>
              </>
            ) : step === "answer" ? (
              <>
                <Button className="mt-group" disabled={busy !== null} onPress={() => void answer("confirmed")}>
                  {busy === "confirmed" ? t("Saving…") : t("I'm in")}
                </Button>
                <Button
                  className="mt-stack bg-white active:bg-white/80 dark:bg-card"
                  variant="tinted"
                  disabled={busy !== null}
                  onPress={() => void answer("declined")}
                >
                  {busy === "declined" ? t("Saving…") : t("Can't go")}
                </Button>
                <Button className="mt-stack" variant="ghost" disabled={busy !== null} onPress={leave}>
                  {t("Not now")}
                </Button>
              </>
            ) : (
              <>
                <Button className="mt-group" onPress={() => logIn("/login")}>
                  {data.pollOpen ? t("Log in to vote") : t("Log in to answer")}
                </Button>
                <Button className="mt-stack bg-white active:bg-white/80 dark:bg-card" variant="tinted" onPress={() => logIn("/signup")}>
                  {t("Create account")}
                </Button>
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
