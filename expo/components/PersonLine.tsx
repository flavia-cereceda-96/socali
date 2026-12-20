import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { Text } from "@/components/ui/Text";
import { useT } from "@/lib/i18n";

type LinePerson = { userId: string; name: string; username: string; avatarUrl: string | null };

/** A person in a list: their face and name open their profile; `children` sit at the trailing edge. */
export function PersonLine({
  person,
  note,
  children,
}: {
  person: LinePerson;
  note?: string | undefined;
  children?: React.ReactNode;
}) {
  const t = useT();
  const handle = person.username && person.name !== `@${person.username}` ? `@${person.username}` : undefined;
  const second = note ?? handle;
  return (
    <View className="min-h-[60px] flex-row items-center gap-item py-stack">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("{name}'s profile", { name: person.name })}
        onPress={() => router.push(`/person/${person.userId}`)}
        className="flex-1 flex-row items-center gap-item active:opacity-60"
      >
        <Avatar person={person} />
        <View className="flex-1">
          <Text className="font-display text-[17px] leading-[22px]" numberOfLines={1}>
            {person.name}
          </Text>
          {second ? (
            <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
              {second}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {children}
    </View>
  );
}
