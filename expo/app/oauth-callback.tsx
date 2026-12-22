import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useT } from "@/lib/i18n";
import { space } from "@/lib/theme";

/** Where the button in an account email lands. The root layout does the signing in and moves on from here. */
export default function AuthLinkScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <View
      className="flex-1 justify-center bg-background"
      style={{ paddingHorizontal: space.margin, paddingTop: insets.top, paddingBottom: insets.bottom + space.group }}
    >
      <Text accessibilityRole="header" className="text-center font-display text-[28px] leading-[34px]">
        {t("Opening Cali…")}
      </Text>
      <Text className="mt-stack text-center text-[17px] leading-[22px] text-muted-foreground">
        {t("Hang on while we sign you in.")}
      </Text>
      <Button className="mt-group" variant="ghost" onPress={() => router.replace("/")}>
        {t("Continue")}
      </Button>
    </View>
  );
}
