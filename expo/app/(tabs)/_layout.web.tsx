import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";

import { FloatingTabBar } from "@/components/floating-tab-bar";
import { TAB_ACTION_ROUTE } from "@/components/tab-action";
import { usePendingFriendRequests } from "@/lib/badges";
import { useSampleData } from "@/lib/sample-data";
import { useSession } from "@/lib/supabase-auth";
import { tabAction, TABS } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";
import { useT } from "@/lib/i18n";

export default function TabsLayout() {
  const t = useT();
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
    <Tabs
      screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary }}
      tabBar={(props) => <FloatingTabBar {...props} action={tabAction} />}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.title),
            tabBarBadge: tab.name === "friends" && pending > 0 ? (pending > 9 ? "9+" : pending) : undefined,
            tabBarIcon: ({ color, size }) => (
              <SymbolView name={{ web: tab.web } as never} tintColor={color} size={size} />
            ),
          }}
        />
      ))}
      <Tabs.Screen name={TAB_ACTION_ROUTE} options={{ href: null }} />
    </Tabs>
  );
}
