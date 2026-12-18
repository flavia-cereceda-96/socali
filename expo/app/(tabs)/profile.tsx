import { useState } from "react";
import { ScrollView, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getMe } from "@/lib/api.gen";
import { setPendingFriendRequests } from "@/lib/badges";
import { readable } from "@/lib/layout";
import { signOut } from "@/lib/supabase-auth";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useLoad } from "@/lib/useLoad";

export default function ProfileScreen() {
  const padding = useTabScreenPadding();
  const [leaving, setLeaving] = useState(false);
  const { data, failed, loading, reload } = useLoad("profile", async () => {
    const me = await getMe();
    setPendingFriendRequests(me.pendingFriendRequests);
    return me;
  });

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={[readable, padding, { paddingHorizontal: 20 }]}>
      <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
        Profile
      </Text>

      {loading && !data ? (
        <View className="mt-group items-center gap-item" accessibilityLabel="Loading">
          <View className="h-[112px] w-[112px] rounded-full bg-muted" />
          <View className="h-[20px] w-1/2 rounded-full bg-muted" />
          <View className="h-[14px] w-1/3 rounded-full bg-muted" />
        </View>
      ) : null}
      {failed && !data ? <LoadFailed what="your profile" onRetry={() => void reload()} /> : null}

      {data ? (
        <View className="mt-group items-center">
          <Avatar person={data.me} size={112} />
          <Text className="mt-inset text-center font-display text-[22px] leading-[28px]">{data.me.name}</Text>
          {data.me.username && data.me.name !== `@${data.me.username}` ? (
            <Text className="mt-inline text-center text-[17px] leading-[22px] text-muted-foreground">
              @{data.me.username}
            </Text>
          ) : null}
          {data.bio ? <Text className="mt-item text-center text-[17px] leading-[22px]">{data.bio}</Text> : null}
          <Text className="mt-item text-center text-[13px] leading-[18px] text-muted-foreground">
            {data.friendCount === 1 ? "1 friend" : `${data.friendCount} friends`}
          </Text>
        </View>
      ) : null}

      <Button
        className="mt-pause"
        variant="tinted"
        disabled={leaving}
        onPress={async () => {
          setLeaving(true);
          await signOut();
          setLeaving(false);
        }}
      >
        {leaving ? "Signing out…" : "Sign out"}
      </Button>
    </ScrollView>
  );
}
