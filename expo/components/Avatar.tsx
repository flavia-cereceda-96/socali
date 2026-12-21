import { Image } from "expo-image";
import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { usePapers } from "@/lib/date-palette";
import { cn } from "@/lib/utils";

type AvatarPerson = { name: string; avatarUrl: string | null };

/** A person's photo, or their initial on a paper from the person's colour set. */
export function Avatar({ person, size = 44 }: { person: AvatarPerson; size?: number }) {
  const papers = usePapers();
  const initial = person.name.replace(/^@/, "").charAt(0).toUpperCase() || "?";
  return (
    <View
      accessibilityLabel={person.name}
      className={cn("items-center justify-center overflow-hidden", papers[1])}
      style={{ width: size, height: size, borderRadius: size / 2 }}
    >
      {/* The initial sits under the photo, so a slow or missing photo never leaves a blank disc. */}
      <Text className="font-display text-ink" style={{ fontSize: Math.round(size * 0.4) }}>
        {initial}
      </Text>
      {person.avatarUrl ? (
        <Image
          source={{ uri: person.avatarUrl }}
          contentFit="cover"
          transition={200}
          style={{ position: "absolute", top: 0, left: 0, width: size, height: size }}
        />
      ) : null}
    </View>
  );
}

/** Up to three faces, overlapping, as on the plan stickers. */
export function Faces({ people, size = 28 }: { people: AvatarPerson[]; size?: number }) {
  if (people.length === 0) return null;
  return (
    <View className="flex-row items-center" accessibilityLabel={`${people.length} going`}>
      {people.slice(0, 3).map((person, i) => (
        <View
          key={`${person.name}-${i}`}
          className="rounded-full border-2 border-background"
          style={i > 0 ? { marginLeft: -8 } : undefined}
        >
          <Avatar person={person} size={size} />
        </View>
      ))}
    </View>
  );
}
