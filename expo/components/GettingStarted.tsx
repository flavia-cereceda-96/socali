import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { showStart, startSteps, type StartFacts, type StartStep } from "@/lib/getting-started";
import { msg, useT } from "@/lib/i18n";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const COPY: Record<StartStep["id"], { label: string; detail: string; to: "/edit-profile" | "/friends" | "/create" }> = {
  photo: { label: msg("Add a profile photo"), detail: msg("So friends recognize you."), to: "/edit-profile" },
  friends: { label: msg("Find your friends"), detail: msg("Search by name or username."), to: "/friends" },
  plan: { label: msg("Make your first plan"), detail: msg("Pick a day and invite people."), to: "/create" },
};

const key = (userId: string) => `cali.startHidden.${userId}`;

/**
 * The first steps of a new account, on Home: each one opens where it is done and ticks off on its own. It leaves
 * once all are done, or when the person hides it (remembered on this phone, per account).
 */
export function GettingStarted({ userId, facts }: { userId: string; facts: StartFacts }) {
  const t = useT();
  const colors = useThemeColors();
  const toast = useToast();
  // Hidden until the saved answer is read, so it never flashes for someone who dismissed it.
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key(userId))
      .then((value) => live && setHidden(value === "1"))
      .catch(() => live && setHidden(false));
    return () => {
      live = false;
    };
  }, [userId]);

  const steps = startSteps(facts);
  if (!showStart(steps, hidden)) return null;
  const done = steps.filter((step) => step.done).length;

  const hide = () => {
    setHidden(true);
    void AsyncStorage.setItem(key(userId), "1").catch(() => undefined);
    toast.show({
      message: t("Getting started is hidden"),
      action: {
        label: t("Undo"),
        onPress: () => {
          setHidden(false);
          void AsyncStorage.removeItem(key(userId)).catch(() => undefined);
        },
      },
    });
  };

  return (
    <View className="mt-group">
      <View className="flex-row items-center gap-item">
        <View className="flex-1">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            {t("Get started")}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">
            {t("{done} of {total} done", { done, total: steps.length })}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Hide getting started")}
          onPress={hide}
          className="min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60"
        >
          <Text className="text-[15px] leading-[20px] text-primary">{t("Hide")}</Text>
        </Pressable>
      </View>
      <View className="mt-stack">
        {steps.map((step, i) => {
          const copy = COPY[step.id];
          return (
            <View key={step.id}>
              {i > 0 ? <View className="ml-[40px] h-hairline bg-border" /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={step.done ? t("{step}, done", { step: t(copy.label) }) : t(copy.label)}
                disabled={step.done}
                onPress={() => router.push(copy.to)}
                className="min-h-[60px] flex-row items-center gap-item active:opacity-60"
              >
                {step.done ? (
                  <SymbolView {...symbolProps("checkmark.circle.fill", { android: "check_circle" })} size={28} tintColor={colors.primary} />
                ) : (
                  <View className="h-[28px] w-[28px] items-center justify-center">
                    <View className="h-[22px] w-[22px] rounded-full border-[1.5px] border-muted-foreground" />
                  </View>
                )}
                <View className="flex-1">
                  <Text
                    className={cn("text-[17px] leading-[22px]", step.done && "text-muted-foreground")}
                    style={step.done ? { textDecorationLine: "line-through" } : undefined}
                  >
                    {t(copy.label)}
                  </Text>
                  {step.done ? null : (
                    <Text className="text-[13px] leading-[18px] text-muted-foreground">{t(copy.detail)}</Text>
                  )}
                </View>
                {step.done ? null : (
                  <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
