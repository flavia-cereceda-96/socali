import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** One line of a settings-style list that opens something, with a chevron at its trailing edge. */
export function Row({
  label,
  detail,
  destructive,
  onPress,
}: {
  label: string;
  detail?: string | undefined;
  destructive?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[52px] flex-row items-center gap-item active:opacity-60"
    >
      <View className="flex-1">
        <Text className={cn("text-[17px] leading-[22px]", destructive && "text-destructive")}>{label}</Text>
        {detail ? (
          <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {destructive ? null : (
        <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
      )}
    </Pressable>
  );
}

/** A section's title in a settings-style list. */
export function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
      {children}
    </Text>
  );
}
