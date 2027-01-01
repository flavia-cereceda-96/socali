import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { DateField, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { addDays, dayKey, parseDay } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { REPEAT_CHOICES, type Repeat } from "@/lib/repeat";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** One choice in a row of pills: filled with a tick when chosen. `multi` makes it a tick box instead of one-of. */
export function ChoiceChip({
  label,
  on,
  onPress,
  disabled = false,
  multi = false,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  disabled?: boolean;
  multi?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole={multi ? "checkbox" : "radio"}
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "min-h-[44px] flex-row items-center gap-inline rounded-full px-inset",
        on ? "bg-primary" : "bg-primary/15 active:bg-primary/20",
        disabled && "opacity-40",
      )}
    >
      {on ? <SymbolView {...symbolProps("checkmark")} size={14} tintColor={colors.primaryForeground} /> : null}
      <Text className={cn("font-display text-[15px] leading-[20px]", on ? "text-primary-foreground" : "text-primary")}>{label}</Text>
    </Pressable>
  );
}

/**
 * How often something repeats, and optionally the last day it does. `first` is the day it starts (2027-03-13);
 * `until` is null while it goes on without an end.
 */
export function RepeatField({
  value,
  until,
  first,
  onChange,
}: {
  value: Repeat | null;
  until: string | null;
  first: string;
  onChange: (value: Repeat | null, until: string | null) => void;
}) {
  const t = useT();
  // A last day before the first day can't be: it follows the first day forward.
  const last = until !== null && until < first ? first : until;
  return (
    <View>
      <Text className="mb-stack font-strong text-[13px] leading-[18px]">{t("Repeat")}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("Repeat")} className="flex-row flex-wrap gap-stack">
        {REPEAT_CHOICES.map((choice) => (
          <ChoiceChip
            key={choice.value ?? "none"}
            label={t(choice.label)}
            on={value === choice.value}
            onPress={() => onChange(choice.value, choice.value ? last : null)}
          />
        ))}
      </View>
      {value ? (
        <View className="mt-item gap-item">
          <Toggle
            label={t("Set a last day")}
            detail={last === null ? t("It keeps repeating until you stop it.") : undefined}
            value={last !== null}
            onChange={(on) => onChange(value, on ? dayKey(addDays(parseDay(first), 90)) : null)}
          />
          {last !== null ? (
            <DateField
              label={t("Repeats until")}
              value={parseDay(last)}
              onChange={(next) => onChange(value, dayKey(next) < first ? first : dayKey(next))}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
