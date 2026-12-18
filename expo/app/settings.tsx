import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toggle } from "@/components/native";
import { Row, SectionTitle } from "@/components/Row";
import { LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { getMe, updateMe, type UpdateMeInput } from "@/lib/api.gen";
import { setDarkMode, useDarkMode } from "@/lib/appearance";
import { readable } from "@/lib/layout";
import { signOut } from "@/lib/supabase-auth";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";

const SUPPORT_EMAIL = "socali.project26@gmail.com";

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const dark = useDarkMode();
  const [leaving, setLeaving] = useState(false);
  const { data, setData, failed, reload } = useLoad("settings", getMe);

  // The switch moves at once; it goes back if the change is not saved.
  const change = async (patch: UpdateMeInput) => {
    const before = data;
    if (!before) return;
    setData({ ...before, ...patch });
    try {
      setData(await updateMe(patch));
    } catch {
      setData(before);
      toast.show({ message: "That setting wasn't saved. Try again." });
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      className="flex-1 bg-background"
      contentContainerStyle={[
        readable,
        { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group },
      ]}
    >
      {failed && !data ? <LoadFailed what="your settings" onRetry={() => void reload()} /> : null}

      <SectionTitle>Account</SectionTitle>
      <Row label="Edit profile" detail={data?.email} onPress={() => router.push("/edit-profile")} />

      <SectionTitle>Notifications</SectionTitle>
      <Toggle
        label="Email me about my plans"
        detail="Invitations, replies and comments"
        value={data?.emailNotifications ?? false}
        disabled={!data}
        onChange={(value) => void change({ emailNotifications: value })}
      />

      <SectionTitle>Calendar</SectionTitle>
      <Toggle
        label="Start the week on Sunday"
        value={data?.weekStartsOnSunday ?? false}
        disabled={!data}
        onChange={(value) => void change({ weekStartsOnSunday: value })}
      />

      <SectionTitle>Appearance</SectionTitle>
      <Toggle label="Dark mode" value={dark} onChange={setDarkMode} />

      <SectionTitle>Safety</SectionTitle>
      <Row label="Blocked people" onPress={() => router.push("/blocked")} />

      <SectionTitle>About</SectionTitle>
      <Row label="Privacy notice" onPress={() => router.push("/legal?doc=privacy")} />
      <Row label="Terms and community standards" onPress={() => router.push("/legal?doc=terms")} />
      <Row label="Contact support" detail={SUPPORT_EMAIL} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />

      <View className="mt-pause gap-stack">
        <Button
          variant="tinted"
          disabled={leaving}
          onPress={async () => {
            setLeaving(true);
            await signOut();
            router.replace("/");
          }}
        >
          {leaving ? "Signing out…" : "Sign out"}
        </Button>
        <Row label="Delete account" destructive onPress={() => router.push("/delete-account")} />
      </View>
    </ScrollView>
  );
}
