import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import * as Linking from "expo-linking";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useT } from "@/lib/i18n";


const SUPPORT_EMAIL = "socali.project26@gmail.com";

const PRIVACY: [string, string][] = [
  [
    "Information in Cali",
    "Cali is a social planning app. Account information includes your email, username, profile photo, bio, and preferences. Content you add can include plans, event locations, photos, comments, group messages, votes, and bucket lists. Reports and blocks are also recorded.",
  ],
  [
    "How information is used",
    "Information is used to provide accounts, coordinate plans, show profiles and shared content, deliver notifications you enable, and handle safety reports. Profile information is visible to signed-in users. Event and group content is available according to membership and invitations. Photos use public image links, so anyone with a direct image URL may access that image.",
  ],
  [
    "Services involved",
    "Cali uses Lovable Cloud to operate accounts, store content, and run app functions. Resend delivers notification emails. Optional AI planning and bio suggestions process the text and relevant planning context you submit. Maps load map data from external map services.",
  ],
  [
    "Your choices",
    "You can edit your profile and preferences, turn off notification emails, report content, block users, and permanently delete your account in Settings. Deletion also removes events and groups you created. Other people may retain copies they previously downloaded or received by email. For access, correction, or privacy questions, contact the support address below.",
  ],
];

const TERMS: [string, string][] = [
  [
    "Using Cali",
    "Keep your account credentials secure and provide information you are entitled to share. You are responsible for the plans and content you post. Only upload photos and other material you have permission to use.",
  ],
  [
    "Community standards",
    "Harassment, threats, hate speech, exploitation, sexual abuse material, spam, impersonation, and unlawful content are not permitted. Do not share another person's private information without permission. Do not use the app to endanger others.",
  ],
  [
    "Reports and moderation",
    "You can report content or block users from content and profile menus. Reported content is hidden from your view while open. The review team can dismiss reports or hide content from the app. Contact support if you want to provide further evidence or question a moderation decision. Cali is not an emergency service; contact local emergency services for immediate danger.",
  ],
  [
    "Leaving the app",
    "You can delete your account in Settings. Deletion is permanent and also deletes your created events and groups for their members. Review those consequences before confirming.",
  ],
];

export default function LegalScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ doc?: string }>();
  const [doc, setDoc] = useState<"privacy" | "terms">(params.doc === "terms" ? "terms" : "privacy");
  const sections = doc === "privacy" ? PRIVACY : TERMS;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      className="flex-1 bg-background"
      contentContainerStyle={[
        readable,
        { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group },
      ]}
    >
      <Stack.Screen options={{ title: t("Privacy and terms") }} />
      <SegmentedControl
        options={[
          { value: "privacy", label: t("Privacy notice") },
          { value: "terms", label: t("Terms") },
        ]}
        value={doc}
        onChange={setDoc}
      />
      <Text accessibilityRole="header" className="mt-group font-display text-[28px] leading-[34px]">
        {doc === "privacy" ? t("Privacy notice") : t("Terms and community standards")}
      </Text>
      <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{t("Updated October 31, 2026")}</Text>
      {sections.map(([title, body]) => (
        <View key={title} className="mt-group">
          <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
            {title}
          </Text>
          <Text className="mt-stack text-[17px] leading-[24px]">{body}</Text>
        </View>
      ))}
      <View className="mt-group">
        <Text accessibilityRole="header" className="font-display text-[17px] leading-[22px]">
          {t("Contact")}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
          className="min-h-[44px] justify-center active:opacity-60"
        >
          <Text className="text-[17px] leading-[22px] text-primary">{SUPPORT_EMAIL}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
