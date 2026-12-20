import { Redirect, router } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CalMascot } from "@/components/CalMascot";
import { LanguagePicker } from "@/components/LanguagePicker";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { useEntrance } from "@/lib/motion";
import { useSampleData } from "@/lib/sample-data";
import { useSession } from "@/lib/supabase-auth";
import { depth, space } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

const FACES = [
  { initial: "M", paper: "bg-lilac" },
  { initial: "S", paper: "bg-mint-strong" },
  { initial: "J", paper: "bg-peach" },
];

/** One paper sticker of the collage: it rises in once, then sits tilted. */
function Sticker({
  order,
  tilt,
  place,
  paper,
  children,
}: {
  order: number;
  tilt: string;
  place: string;
  paper: string;
  children: ReactNode;
}) {
  const enter = useEntrance("welcome");
  const entering = enter(order);
  return (
    <View className={cn("absolute", place)}>
      <Animated.View {...(entering ? { entering } : {})}>
        <View
          className={cn("rounded-card p-inset", paper)}
          style={[depth.sticker, { transform: [{ rotate: tilt }] }]}
        >
          {children}
        </View>
      </Animated.View>
    </View>
  );
}

function DayTag({
  day,
  className,
  textClassName,
}: {
  day: string;
  className: string;
  textClassName: string;
}) {
  return (
    <View
      className={cn("self-start rounded-full px-item py-inline", className)}
    >
      <Text
        className={cn(
          "font-display text-[11px] tracking-widest",
          textClassName,
        )}
      >
        {day}
      </Text>
    </View>
  );
}

export default function WelcomeScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();

  // Someone already signed in goes straight to their plans.
  const sample = useSampleData();
  if (sample || (!loading && session)) return <Redirect href="/home" />;

  return (
    <View className="flex-1 bg-mint dark:bg-background">
      <ScrollView
        className="flex-1"
        contentContainerStyle={[
          readable,
          {
            flexGrow: 1,
            paddingTop: insets.top + space.inset,
            paddingBottom: space.inset,
          },
        ]}
      >
        <View className="flex-1 px-margin">
          <Text
            accessibilityRole="header"
            className="font-display text-base tracking-[5px] text-ink dark:text-foreground"
          >
            CALI
          </Text>

          {/* Illustrative plans, not live data. */}
          <View
            className="mt-inset h-[400px]"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Sticker
              order={0}
              tilt="-6deg"
              place="left-0 top-2 w-[212px]"
              paper="bg-white"
            >
              <DayTag day={t("SAT")} className="bg-mint" textClassName="text-ink" />
              <Text className="mt-stack font-display text-[19px] leading-6 text-ink">
                {t("Brunch at Bloom")}
              </Text>
              <View className="mt-item flex-row items-center">
                {FACES.map((face, i) => (
                  <View
                    key={face.initial}
                    className={cn(
                      "h-7 w-7 items-center justify-center rounded-full border-2 border-white",
                      face.paper,
                    )}
                    style={i > 0 ? { marginLeft: -8 } : undefined}
                  >
                    <Text className="font-display text-[11px] text-ink">
                      {face.initial}
                    </Text>
                  </View>
                ))}
                <Text className="ml-stack font-strong text-[13px] text-ink">
                  {t("3 going")}
                </Text>
              </View>
            </Sticker>

            <Sticker
              order={1}
              tilt="5deg"
              place="right-0 top-[118px] w-[176px]"
              paper="bg-lime"
            >
              <DayTag day={t("FRI")} className="bg-ink" textClassName="text-white" />
              <Text className="mt-stack font-display text-[19px] leading-6 text-ink">
                {t("Gig night")}
              </Text>
              <Text className="mt-inline font-strong text-[13px] text-ink">
                {t("2 spots left")}
              </Text>
            </Sticker>

            <Sticker
              order={2}
              tilt="-3deg"
              place="bottom-[64px] left-0 w-[224px]"
              paper="bg-grape"
            >
              <DayTag
                day={t("SUN")}
                className="bg-mint-strong"
                textClassName="text-ink"
              />
              <Text className="mt-stack font-display text-[19px] leading-6 text-white">
                {t("Sunset hike")}
              </Text>
              <Text className="mt-inline font-strong text-[13px] text-white">
                {t("Date poll · 4 votes")}
              </Text>
            </Sticker>

            <View className="absolute bottom-0 right-2">
              <View
                className="h-[128px] w-[128px] items-center justify-center rounded-full bg-white"
                style={[depth.sticker, { transform: [{ rotate: "8deg" }] }]}
              >
                <CalMascot mood="happy" size={108} />
              </View>
            </View>
          </View>

          <Text
            accessibilityRole="header"
            className="mt-group font-display text-[32px] leading-[38px] text-ink dark:text-foreground"
          >
            {t("Your social calendar, shared with friends")}
          </Text>
          <Text className="mt-item text-[17px] leading-[24px] text-mint-ink dark:text-muted-foreground">
            {t("See who's free, make plans in seconds, never miss a hangout.")}
          </Text>
        </View>
      </ScrollView>
      <View
        className="px-margin pt-item"
        style={[readable, { paddingBottom: insets.bottom + space.inset }]}
      >
        <View className="mb-item">
          <LanguagePicker signedIn={false} />
        </View>
        <Button disabled={loading} onPress={() => router.push("/signup")}>
          {t("Create account")}
        </Button>
        <Button className="mt-stack" variant="tinted" disabled={loading} onPress={() => router.push("/login")}>
          {t("I already have an account")}
        </Button>
      </View>
    </View>
  );
}
