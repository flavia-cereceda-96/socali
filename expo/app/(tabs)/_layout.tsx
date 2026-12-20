import { Redirect } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";

import { usePlatformTabsOptions } from "@/components/native";
import { tabActionTrigger } from "@/components/tab-action-trigger";
import { usePendingFriendRequests } from "@/lib/badges";
import { useSampleData } from "@/lib/sample-data";
import { useSession } from "@/lib/supabase-auth";
import { accentTint, tabAction, TABS } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";
import { useT } from "@/lib/i18n";

export default function TabsLayout() {
  const t = useT();
  const tabs = usePlatformTabsOptions();
  const colors = useThemeColors();
  const pending = usePendingFriendRequests();
  const { session, loading } = useSession();
  const sample = useSampleData();

  // Sample-data mode shows made-up plans, so it needs no account.
  if (!sample) {
    if (loading) return null;
    if (!session) return <Redirect href="/" />;
  }

  return (
    <NativeTabs
      {...tabs}
      tintColor={colors.primary}
      indicatorColor={tabs.indicatorColor ?? accentTint}
      labelVisibilityMode="labeled"
    >
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{t(tab.title)}</NativeTabs.Trigger.Label>
          {tab.name === "friends" && pending > 0 ? (
            <NativeTabs.Trigger.Badge>{pending > 9 ? "9+" : String(pending)}</NativeTabs.Trigger.Badge>
          ) : null}
        </NativeTabs.Trigger>
      ))}
      {tabActionTrigger(tabAction)}
    </NativeTabs>
  );
}
