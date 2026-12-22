import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { searchPlaces, type SearchPlacesOutput } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { getLanguage, useT } from "@/lib/i18n";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Found = SearchPlacesOutput["places"][number];
export type Spot = { latitude: number; longitude: number };

/**
 * Where a plan is. Typing looks places up on the map and lists them underneath; picking one fills the field and
 * keeps its spot on the map. Anything typed can also be kept as it is, such as "Mum's house".
 */
export function PlaceField({
  value,
  onChange,
  search = true,
}: {
  value: string;
  /** The text, with the spot on the map when a found place was picked and null once the text is typed over. */
  onChange: (text: string, spot: Spot | null) => void;
  /** Off for store screenshots, which must not look anything up. */
  search?: boolean;
}) {
  const t = useT();
  const colors = useThemeColors();
  const [found, setFound] = useState<Found[]>([]);
  // Only text the person typed is looked up: not a place just picked, nor a saved plan's place.
  const [typed, setTyped] = useState(false);

  const term = value.trim();
  useEffect(() => {
    if (!search || !typed || term.length < 3) {
      setFound([]);
      return;
    }
    let current = true;
    // A moment after typing stops, so each keystroke is not a request.
    const timer = setTimeout(async () => {
      try {
        const result = await searchPlaces({ query: term, language: getLanguage() });
        if (current) setFound(result.places);
      } catch {
        // The typed text stays usable without suggestions.
        if (current) setFound([]);
      }
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term, typed, search]);

  const pick = (place: Found) => {
    tick();
    const text = [place.name, place.detail].filter(Boolean).join(", ").slice(0, 200);
    setTyped(false);
    setFound([]);
    onChange(text, { latitude: place.latitude, longitude: place.longitude });
  };

  return (
    <View>
      <Input
        value={value}
        onChangeText={(text) => {
          setTyped(true);
          onChange(text, null);
        }}
        accessibilityLabel={t("Where")}
        placeholder={t("Search for a place or type an address")}
        maxLength={200}
        autoCorrect={false}
        returnKeyType="done"
      />
      {found.length > 0 ? (
        <View className="mt-stack rounded-control bg-card px-inset">
          {found.map((place) => (
            <Pressable
              key={`${place.latitude},${place.longitude},${place.name}`}
              accessibilityRole="button"
              accessibilityLabel={[place.name, place.detail].filter(Boolean).join(", ")}
              onPress={() => pick(place)}
              className="min-h-[52px] flex-row items-center gap-item py-stack active:opacity-60"
            >
              <SymbolView {...symbolProps("mappin")} size={18} tintColor={colors.mutedForeground} />
              <View className="flex-1">
                <Text className="font-strong text-[15px] leading-[20px]" numberOfLines={1}>
                  {place.name}
                </Text>
                {place.detail ? (
                  <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
                    {place.detail}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
          <Text className="pb-stack text-[11px] leading-[16px] text-muted-foreground">{t("Places from OpenStreetMap")}</Text>
        </View>
      ) : null}
    </View>
  );
}
