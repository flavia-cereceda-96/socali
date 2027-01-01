import type { ListUnavailableOutput } from "@/lib/api.gen";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { useNow } from "@/components/native";
import type { Plan } from "@/components/PlanRow";
import { Text } from "@/components/ui/Text";
import { friendDot } from "@/lib/availability";
import { timeLabel } from "@/lib/dates";
import {
  blockFrame,
  firstHour,
  fromMinutes,
  HOUR_HEIGHT,
  layoutColumns,
  splitDay,
  toMinutes,
  type PlanKind,
} from "@/lib/day-timeline";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { hairline, useThemeColors } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The person's own unavailable time; a repeating block comes once per day it falls on, each with the same id. */
export type OwnBlock = ListUnavailableOutput["blocks"][number];
export type FriendHours = { place: number; name: string; start: string; end: string };

type Shown = Exclude<PlanKind, "declined">;
const LABEL_WIDTH = 68;

type Block =
  | { key: string; type: "plan"; plan: Plan; kind: Shown; start: number; end: number }
  | { key: string; type: "mine"; block: OwnBlock; start: number; end: number }
  | { key: string; type: "friend"; friend: FriendHours; start: number; end: number };

const range = (start: number, end: number) => `${timeLabel(fromMinutes(start))} – ${timeLabel(end >= 1440 ? "00:00" : fromMinutes(end))}`;

/**
 * A day by the hour. The person's plans sit at their own times, side by side where they overlap, in the colour of
 * how they stand (with friends, just them, not answered); time they blocked and the hours compared friends are
 * busy sit beside them, quietly. An empty hour starts a plan there. `papers` are the three colours, from the
 * person's colour set.
 */
export function DayTimeline({
  day,
  plans,
  blocks,
  friendHours,
  friendsAllDay,
  papers,
  isToday,
  onBlock,
}: {
  day: string;
  plans: Plan[];
  blocks: OwnBlock[];
  friendHours: FriendHours[];
  friendsAllDay: { place: number; name: string }[];
  papers: Record<Shown, string>;
  isToday: boolean;
  onBlock: (block: OwnBlock) => void;
}) {
  const t = useT();
  const colors = useThemeColors();
  const now = useNow("minute");
  const { timed, allDay } = splitDay(plans);
  const kindWords: Record<Shown, string> = {
    friends: t("With friends"),
    solo: t("Just me"),
    pending: t("Not answered"),
  };

  const wholeDayBlocks = blocks.filter((block) => !block.start || !block.end);
  const all: Block[] = [
    ...timed.map((item): Block => ({ key: `plan-${item.plan.id}`, type: "plan", ...item })),
    ...blocks.flatMap((block): Block[] =>
      block.start && block.end
        ? [{ key: `mine-${block.id}`, type: "mine", block, start: toMinutes(block.start), end: toMinutes(block.end) }]
        : [],
    ),
    ...friendHours.map(
      (friend, index): Block => ({
        key: `friend-${friend.place}-${index}`,
        type: "friend",
        friend,
        start: toMinutes(friend.start),
        end: toMinutes(friend.end),
      }),
    ),
  ];
  const first = firstHour(all.map((block) => block.start));
  const hours = Array.from({ length: 24 - first }, (_, i) => first + i);
  const laid = layoutColumns(all);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNow = isToday && nowMinutes >= first * 60;
  const hasAllDay = allDay.length > 0 || wholeDayBlocks.length > 0 || friendsAllDay.length > 0;

  return (
    <View>
      <View className="mb-item flex-row flex-wrap gap-x-inset gap-y-stack">
        {(["friends", "solo", "pending"] as const).map((kind) => (
          <View key={kind} className="flex-row items-center gap-stack">
            <View className={cn("h-[12px] w-[12px] rounded-[3px]", papers[kind])} />
            <Text className="text-[13px] leading-[18px] text-muted-foreground">{kindWords[kind]}</Text>
          </View>
        ))}
      </View>

      {hasAllDay ? (
        <View className="mb-stack flex-row gap-stack">
          <Text style={{ width: LABEL_WIDTH - 8 }} className="pt-[13px] text-[13px] leading-[18px] text-muted-foreground">
            {t("All day")}
          </Text>
          <View className="flex-1 gap-inline">
            {allDay.map(({ plan, kind }) => (
              <Pressable
                key={plan.id}
                accessibilityRole="button"
                accessibilityLabel={`${plan.title}, ${t("All day")}, ${kindWords[kind]}`}
                onPress={() => router.push(`/plan/${plan.id}`)}
                className={cn("min-h-[44px] justify-center rounded-control px-item active:opacity-60", papers[kind])}
              >
                <Text className="font-strong text-[15px] leading-[20px] text-ink" numberOfLines={2}>
                  {plan.title}
                </Text>
              </Pressable>
            ))}
            {wholeDayBlocks.map((block) => (
              <Pressable
                key={block.id}
                accessibilityRole="button"
                accessibilityLabel={`${block.label ?? t("Unavailable")}, ${t("All day")}. ${t("Shows what you can do with it")}`}
                onPress={() => onBlock(block)}
                className="min-h-[44px] flex-row items-center gap-stack rounded-control bg-foreground/10 px-item active:opacity-60"
              >
                <SymbolView {...symbolProps("moon.zzz")} size={16} tintColor={colors.mutedForeground} />
                <Text className="flex-1 font-strong text-[15px] leading-[20px] text-muted-foreground" numberOfLines={2}>
                  {block.label ?? t("Unavailable")}
                </Text>
              </Pressable>
            ))}
            {friendsAllDay.map((friend) => (
              <View key={friend.place} className="min-h-[44px] flex-row items-center gap-stack rounded-control bg-foreground/10 px-item">
                <View className={cn("h-[10px] w-[10px] rounded-full", friendDot(friend.place))} />
                <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground" numberOfLines={2}>
                  {t("{name} is busy", { name: friend.name })}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View>
        {hours.map((hour) => {
          const label = timeLabel(`${String(hour).padStart(2, "0")}:00`);
          return (
            <Pressable
              key={hour}
              accessibilityRole="button"
              accessibilityLabel={t("Make a plan at {time}", { time: label })}
              onPress={() => {
                tick();
                router.push({ pathname: "/create", params: { date: day, time: `${String(hour).padStart(2, "0")}:00` } });
              }}
              style={{ height: HOUR_HEIGHT }}
              className="flex-row active:bg-secondary"
            >
              <Text style={{ width: LABEL_WIDTH }} className="-mt-[8px] text-[13px] leading-[16px] text-muted-foreground">
                {label}
              </Text>
              <View style={{ height: hairline }} className="flex-1 bg-foreground/10" />
            </Pressable>
          );
        })}

        <View pointerEvents="box-none" style={{ position: "absolute", top: 0, bottom: 0, left: LABEL_WIDTH, right: 0 }}>
          {laid.map((item) => {
            const frame = blockFrame(item.start, item.end, first);
            const style = {
              position: "absolute" as const,
              top: frame.top + 1,
              height: frame.height - 2,
              left: `${(item.column / item.columns) * 100}%` as const,
              width: `${100 / item.columns}%` as const,
              paddingRight: 2,
            };
            const tall = frame.height >= 54;
            const when = range(item.start, item.end);
            if (item.type === "plan") {
              return (
                <View key={item.key} style={style}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.plan.title}, ${when}, ${kindWords[item.kind]}`}
                    onPress={() => router.push(`/plan/${item.plan.id}`)}
                    className={cn("flex-1 overflow-hidden rounded-control px-stack py-inline active:opacity-60", papers[item.kind])}
                  >
                    <Text className="font-strong text-[15px] leading-[19px] text-ink" numberOfLines={tall ? 2 : 1}>
                      {item.plan.title}
                    </Text>
                    <Text className="text-[13px] leading-[17px] text-ink" numberOfLines={1}>
                      {when}
                    </Text>
                  </Pressable>
                </View>
              );
            }
            if (item.type === "mine") {
              const name = item.block.label ?? t("Unavailable");
              return (
                <View key={item.key} style={style}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${name}, ${when}. ${t("Shows what you can do with it")}`}
                    onPress={() => onBlock(item.block)}
                    className="flex-1 overflow-hidden rounded-control bg-foreground/10 px-stack py-inline active:opacity-60"
                  >
                    <View className="flex-row items-center gap-inline">
                      <SymbolView {...symbolProps("moon.zzz")} size={14} tintColor={colors.mutedForeground} />
                      <Text className="flex-1 font-strong text-[15px] leading-[19px] text-muted-foreground" numberOfLines={1}>
                        {name}
                      </Text>
                    </View>
                    <Text className="text-[13px] leading-[17px] text-muted-foreground" numberOfLines={1}>
                      {when}
                    </Text>
                  </Pressable>
                </View>
              );
            }
            return (
              <View key={item.key} style={style} pointerEvents="none">
                <View
                  accessible
                  accessibilityLabel={`${t("{name} is busy", { name: item.friend.name })}, ${when}`}
                  className="flex-1 overflow-hidden rounded-control bg-foreground/10 px-stack py-inline"
                >
                  <View className="flex-row items-center gap-inline">
                    <View className={cn("h-[8px] w-[8px] rounded-full", friendDot(item.friend.place))} />
                    <Text className="flex-1 text-[13px] leading-[19px] text-muted-foreground" numberOfLines={1}>
                      {t("{name} is busy", { name: item.friend.name })}
                    </Text>
                  </View>
                  <Text className="text-[13px] leading-[17px] text-muted-foreground" numberOfLines={1}>
                    {when}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {showNow ? (
          <View
            pointerEvents="none"
            accessibilityLabel={t("Now")}
            style={{ position: "absolute", left: LABEL_WIDTH - 4, right: 0, top: ((nowMinutes - first * 60) / 60) * HOUR_HEIGHT - 4 }}
            className="flex-row items-center"
          >
            <View className="h-[8px] w-[8px] rounded-full bg-destructive" />
            <View className="h-[2px] flex-1 bg-destructive" />
          </View>
        ) : null}
      </View>
    </View>
  );
}
