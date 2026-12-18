import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

/** Placeholder rows in the shape of a list, shown while it loads. */
export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading" className="gap-inset">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="flex-row items-center gap-item">
          <View className="h-[56px] w-[52px] rounded-control bg-muted" />
          <View className="flex-1 gap-stack">
            <View className="h-[16px] w-3/4 rounded-full bg-muted" />
            <View className="h-[12px] w-1/3 rounded-full bg-muted" />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A failed load, in plain words, with a way to try again. */
export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <View className="items-start gap-item py-inset">
      <Text className="text-[17px] leading-[22px]">We couldn't load {what}. Check your connection and try again.</Text>
      <Button variant="tinted" onPress={onRetry}>
        Retry
      </Button>
    </View>
  );
}
