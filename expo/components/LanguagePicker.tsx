import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { LANGUAGES, setLanguage, useLanguage, useT } from "@/lib/i18n";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/**
 * The app's language as a dropdown: the chosen language, and under it every language by its own name once opened.
 * The choice applies at once and is remembered on this phone; `signedIn` also saves it to the account.
 */
export function LanguagePicker({ signedIn }: { signedIn: boolean }) {
  const t = useT();
  const colors = useThemeColors();
  const language = useLanguage();
  const [open, setOpen] = useState(false);
  const current = LANGUAGES.find((l) => l.code === language)?.name ?? "English";
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t("Language")}: ${current}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          tick();
          setOpen((was) => !was);
        }}
        className="min-h-[52px] flex-row items-center gap-item rounded-control bg-input px-inset active:opacity-60"
      >
        <SymbolView {...symbolProps("globe")} size={18} tintColor={colors.mutedForeground} />
        <Text className="flex-1 text-[17px] leading-[22px]">{current}</Text>
        <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={colors.mutedForeground} />
      </Pressable>
      {open ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("Language")} className="mt-stack rounded-control bg-card px-inset">
          {LANGUAGES.map((l) => {
            const on = l.code === language;
            return (
              <Pressable
                key={l.code}
                accessibilityRole="radio"
                accessibilityLabel={l.name}
                accessibilityState={{ checked: on }}
                onPress={() => {
                  tick();
                  setLanguage(l.code, signedIn);
                  setOpen(false);
                }}
                className="min-h-[48px] flex-row items-center gap-item active:opacity-60"
              >
                <Text className={on ? "flex-1 font-strong text-[17px] leading-[22px]" : "flex-1 text-[17px] leading-[22px]"}>
                  {l.name}
                </Text>
                {on ? <SymbolView {...symbolProps("checkmark")} size={16} tintColor={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
