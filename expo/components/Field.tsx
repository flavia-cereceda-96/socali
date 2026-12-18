import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/utils";

/** A form field's label above its control; `required` adds the asterisk every mandatory field carries. */
export function Field({
  label,
  required,
  hint,
  problem,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  problem?: string | null | undefined;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <View className={cn("mt-inset", className)}>
      <Text className="mb-stack font-strong text-[13px] leading-[18px]">
        {label}
        {required ? <Text className="font-strong text-[13px] text-destructive"> *</Text> : null}
      </Text>
      {children}
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-destructive">
          {problem}
        </Text>
      ) : hint ? (
        <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{hint}</Text>
      ) : null}
    </View>
  );
}
