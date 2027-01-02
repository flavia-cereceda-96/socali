// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AcceptCalendarShareInput {
  id: string;
}
export interface AcceptCalendarShareOutput {
  state: "none" | "requested" | "incoming" | "sharing" | "__unknown__";
}
/** Accepts a friend's request to share calendars; `id` is that friend's user id. */
export function acceptCalendarShare(input: AcceptCalendarShareInput): Promise<AcceptCalendarShareOutput> {
  const { id, ...rest } = input;
  return api.patch<AcceptCalendarShareOutput>(`/api/public/calendar-shares/${encodeURIComponent(String(id))}`, rest).then((data) => _knownEnums(data, {"props":{"state":{"enum":["none","requested","incoming","sharing"]}}}) as AcceptCalendarShareOutput);
}

export interface AddPlanCommentInput {
  id: string;
  text: string;
}
export interface AddPlanCommentOutput {
  id: string;
  author: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  };
  text: string;
  createdAt: string;
  isMine: boolean;
}
/** Adds a comment to a plan and tells the other guests. */
export function addPlanComment(input: AddPlanCommentInput): Promise<AddPlanCommentOutput> {
  const { id, ...rest } = input;
  return api.post<AddPlanCommentOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/comments`, rest);
}

export interface AddPlanPhotoInput {
  id: string;
  imageBase64: string;
}
export interface AddPlanPhotoOutput {
  id: string;
  url: string;
  by: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  };
  isMine: boolean;
}
/** Shares a JPEG, sent as base64, on a plan the caller is part of. */
export function addPlanPhoto(input: AddPlanPhotoInput): Promise<AddPlanPhotoOutput> {
  const { id, ...rest } = input;
  return api.post<AddPlanPhotoOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/photos`, rest);
}

export interface AddPollOptionInput {
  id: string;
  kind: "day" | "time" | "idea";
  date?: string;
  endDate?: string;
  time?: string;
  endTime?: string;
  title?: string;
}
export interface AddPollOptionOutput {
  optionId: string;
}
/** Adds one option to a question of a plan's open poll: a day (or first and last day), a time, or an idea. Organisers can always add; friends only when the organiser allowed it, one per question. */
export function addPollOption(input: AddPollOptionInput): Promise<AddPollOptionOutput> {
  const { id, ...rest } = input;
  return api.post<AddPollOptionOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/poll-options`, rest);
}

export interface AnswerInviteInput {
  token: string;
  status: "confirmed" | "declined";
}
export interface AnswerInviteOutput {
  planId: string;
  status: "confirmed" | "declined" | "__unknown__";
  isFirstReply: boolean;
}
/** The signed-in caller joins the plan behind an invite link with their answer. No name is asked: the account is the guest. While the group is still voting, "confirmed" joins them as still to answer. */
export function answerInvite(input: AnswerInviteInput): Promise<AnswerInviteOutput> {
  const { token, ...rest } = input;
  return api.post<AnswerInviteOutput>(`/api/public/invites/${encodeURIComponent(String(token))}`, rest).then((data) => _knownEnums(data, {"props":{"status":{"enum":["confirmed","declined"]}}}) as AnswerInviteOutput);
}

export interface BlockPersonInput {
  userId: string;
}
export interface BlockPersonOutput {
  ok: true | "__unknown__";
}
/** Blocks a person: their profile and everything they post is hidden from the caller. */
export function blockPerson(input: BlockPersonInput): Promise<BlockPersonOutput> {
  return api.post<BlockPersonOutput>(`/api/public/blocks`, input).then((data) => _knownEnums(data, {"props":{"ok":{"enum":[true]}}}) as BlockPersonOutput);
}

export interface ConfirmPlanDateInput {
  id: string;
  optionId: string;
}
export interface ConfirmPlanDateOutput {
  id: string;
  date: string;
}
/** Settles a plan on one of its proposed dates and tells the guests. */
export function confirmPlanDate(input: ConfirmPlanDateInput): Promise<ConfirmPlanDateOutput> {
  const { id, ...rest } = input;
  return api.post<ConfirmPlanDateOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/confirm-date`, rest);
}

export interface ConfirmPlanIdeaInput {
  id: string;
  optionId: string;
}
export interface ConfirmPlanIdeaOutput {
  id: string;
  optionId: string;
}
/** Settles what a plan will be on one of its ideas and tells the guests. */
export function confirmPlanIdea(input: ConfirmPlanIdeaInput): Promise<ConfirmPlanIdeaOutput> {
  const { id, ...rest } = input;
  return api.post<ConfirmPlanIdeaOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/confirm-idea`, rest);
}

export interface ConfirmPlanTimeInput {
  id: string;
  optionId: string;
}
export interface ConfirmPlanTimeOutput {
  id: string;
  time: string;
}
/** Settles a plan on one of its proposed times and tells the guests. */
export function confirmPlanTime(input: ConfirmPlanTimeInput): Promise<ConfirmPlanTimeOutput> {
  const { id, ...rest } = input;
  return api.post<ConfirmPlanTimeOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/confirm-time`, rest);
}

export interface CountFreeFriendsInput {
  /**
   * @minItems 1
   * @maxItems 50
   */
  friendIds: string[];
  /**
   * @minItems 1
   * @maxItems 6
   */
  options: {
    date: string;
    endDate?: string;
  }[];
}
export interface CountFreeFriendsOutput {
  total: number;
  options: {
    date: string;
    endDate: string | null;
    free: number;
  }[];
}
/** For each date option, how many of the chosen friends have no plan of their own on any day it covers. Only numbers are returned, never who is busy or with what. People who are not the caller's accepted friends count as free. */
export function countFreeFriends(input: CountFreeFriendsInput): Promise<CountFreeFriendsOutput> {
  return api.post<CountFreeFriendsOutput>(`/api/public/friends/free-days`, input);
}

export interface CountFreeFriendsByDayInput {
  /**
   * @minItems 1
   * @maxItems 50
   */
  friendIds: string[];
  from: string;
  to: string;
}
export interface CountFreeFriendsByDayOutput {
  total: number;
  days: {
    date: string;
    free: number;
  }[];
}
/** For each day of a range of up to 42 days, how many of the chosen friends have no plan of their own that day. Only numbers are returned, never who is busy or with what. People who are not the caller's accepted friends count as free. */
export function countFreeFriendsByDay(input: CountFreeFriendsByDayInput): Promise<CountFreeFriendsByDayOutput> {
  return api.post<CountFreeFriendsByDayOutput>(`/api/public/friends/free-calendar`, input);
}

export interface CreateGroupInput {
  name: string;
  emoji?: string;
  /**
   * @minItems 1
   * @maxItems 50
   */
  memberIds: string[];
}
export interface CreateGroupOutput {
  id: string;
  name: string;
  emoji: string;
  description: string | null;
  avatarUrl: string | null;
  memberCount: number;
}
/** Creates a group and invites the chosen friends to it. */
export function createGroup(input: CreateGroupInput): Promise<CreateGroupOutput> {
  return api.post<CreateGroupOutput>(`/api/public/groups`, input);
}

export interface CreatePlanInput {
  title: string;
  emoji?: string;
  date?: string;
  time?: string;
  endTime?: string;
  poll?: {
    /**
     * @minItems 1
     * @maxItems 6
     */
    dates?: {
      date: string;
      endDate?: string;
    }[];
    /**
     * @minItems 1
     * @maxItems 6
     */
    times?: {
      time: string;
      endTime?: string;
    }[];
    /**
     * @minItems 1
     * @maxItems 8
     */
    ideas?: string[];
    ideasPickOne?: boolean;
    deadline?: string;
    guestsCanAdd?: boolean;
    remindDayBefore?: boolean;
    remindClosingDay?: boolean;
    myVotes?: {
      /**
       * @maxItems 6
       */
      dates?: number[];
      /**
       * @maxItems 6
       */
      times?: number[];
      /**
       * @maxItems 8
       */
      ideas?: number[];
    };
  };
  location?: string;
  endDate?: string;
  linkUrl?: string;
  linkLabel?: string;
  latitude?: number;
  longitude?: number;
  /**
   * @maxItems 50
   */
  inviteUserIds?: string[];
  repeat?: "daily" | "weekly" | "biweekly" | "monthly";
  repeatUntil?: string;
  voteEachTime?: {
    day?: boolean;
    time?: boolean;
    what?: boolean;
    opensDaysBefore?: number;
    closesDaysBefore?: number;
  };
}
export interface CreatePlanOutput {
  id: string;
  title: string;
  emoji: string;
  date: string | null;
  endDate: string | null;
  time: string | null;
  endTime: string | null;
  location: string | null;
  dateConfirmed: boolean;
  isMine: boolean;
  myStatus: "confirmed" | "declined" | "pending" | "__unknown__";
  going: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  }[];
  goingCount: number;
  pollStatus?: ("open" | "set" | "__unknown__") | null;
  pollVoted?: boolean;
  pollMissing?: ("day" | "time" | "idea" | "__unknown__")[];
  pollDeadline?: string | null;
  organizerName?: string;
  pollVotedCount?: number;
  pollPeopleCount?: number;
  pollEveryoneVoted?: boolean;
  repeat?: ("daily" | "weekly" | "biweekly" | "monthly" | "__unknown__") | null;
  seriesId?: string | null;
  planNumber: number;
  invitedCount: number;
}
/** Creates a plan and invites the chosen friends. The day is set, or put to a vote with `poll.dates`; the time and what to do can be put to a vote too. With `repeat` the plan repeats, each date a plan of its own. */
export function createPlan(input: CreatePlanInput): Promise<CreatePlanOutput> {
  return api.post<CreatePlanOutput>(`/api/public/plans`, input).then((data) => _knownEnums(data, {"props":{"myStatus":{"enum":["confirmed","declined","pending"]},"pollStatus":{"anyOf":{"string":{"enum":["open","set"]}}},"pollMissing":{"items":{"enum":["day","time","idea"]}},"repeat":{"anyOf":{"string":{"enum":["daily","weekly","biweekly","monthly"]}}}}}) as CreatePlanOutput);
}

export interface CreateUnavailableInput {
  date: string;
  start?: string;
  end?: string;
  label?: string;
  repeat?: "daily" | "weekly" | "biweekly" | "monthly";
  repeatUntil?: string;
}
export interface CreateUnavailableOutput {
  id: string;
  date: string;
  start: string | null;
  end: string | null;
  label: string | null;
  repeat?: ("daily" | "weekly" | "biweekly" | "monthly" | "__unknown__") | null;
  repeatUntil?: string | null;
}
/** Marks a day, or hours of it, as unavailable for the caller, with an optional private label, once or repeating. Friends then see the caller as busy for that time and nothing else. */
export function createUnavailable(input: CreateUnavailableInput): Promise<CreateUnavailableOutput> {
  return api.post<CreateUnavailableOutput>(`/api/public/unavailable`, input).then((data) => _knownEnums(data, {"props":{"repeat":{"anyOf":{"string":{"enum":["daily","weekly","biweekly","monthly"]}}}}}) as CreateUnavailableOutput);
}

export interface DeleteGroupInput {
  id: string;
}
export interface DeleteGroupOutput {
  id: string;
}
/** Deletes a group the caller created, for all its members. */
export function deleteGroup(input: DeleteGroupInput): Promise<DeleteGroupOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteGroupOutput>(`/api/public/groups/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface DeleteMyAccountInput {
  confirmation: "DELETE";
}
export interface DeleteMyAccountOutput {
  deleted: true | "__unknown__";
}
/** Permanently deletes the caller's account, plans, groups and photos. */
export function deleteMyAccount(input: DeleteMyAccountInput): Promise<DeleteMyAccountOutput> {
  return api.delete<DeleteMyAccountOutput>(`/api/public/me` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"deleted":{"enum":[true]}}}) as DeleteMyAccountOutput);
}

export interface DeletePlanInput {
  id: string;
}
export interface DeletePlanOutput {
  id: string;
}
/** Deletes a plan the caller organised, for everyone invited. */
export function deletePlan(input: DeletePlanInput): Promise<DeletePlanOutput> {
  const { id, ...rest } = input;
  return api.delete<DeletePlanOutput>(`/api/public/plans/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface DeletePlanCommentInput {
  id: string;
}
export interface DeletePlanCommentOutput {
  id: string;
}
/** Deletes one of the caller's own comments. */
export function deletePlanComment(input: DeletePlanCommentInput): Promise<DeletePlanCommentOutput> {
  const { id, ...rest } = input;
  return api.delete<DeletePlanCommentOutput>(`/api/public/comments/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface DeletePlanPhotoInput {
  id: string;
}
export interface DeletePlanPhotoOutput {
  id: string;
}
/** Deletes one of the caller's own photos from a plan. */
export function deletePlanPhoto(input: DeletePlanPhotoInput): Promise<DeletePlanPhotoOutput> {
  const { id, ...rest } = input;
  return api.delete<DeletePlanPhotoOutput>(`/api/public/photos/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface DeleteUnavailableInput {
  id: string;
  date?: string;
}
export interface DeleteUnavailableOutput {
  id: string;
}
/** Removes one of the caller's unavailable blocks, so that time is free again. With `date`, only that day of a repeating block is freed and the rest stays. */
export function deleteUnavailable(input: DeleteUnavailableInput): Promise<DeleteUnavailableOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteUnavailableOutput>(`/api/public/unavailable/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface EndCalendarShareInput {
  id: string;
}
export interface EndCalendarShareOutput {
  state: "none" | "requested" | "incoming" | "sharing" | "__unknown__";
}
/** Stops sharing calendars with a person, declines their request or withdraws the caller's own; `id` is that person's user id. */
export function endCalendarShare(input: EndCalendarShareInput): Promise<EndCalendarShareOutput> {
  const { id, ...rest } = input;
  return api.delete<EndCalendarShareOutput>(`/api/public/calendar-shares/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"state":{"enum":["none","requested","incoming","sharing"]}}}) as EndCalendarShareOutput);
}

export interface GetAnalyticsConfigOutput {
  posthogToken: string | null;
}
/** The PostHog project token the phone app reports usage with; null when none is set. */
export function getAnalyticsConfig(): Promise<GetAnalyticsConfigOutput> {
  return api.get<GetAnalyticsConfigOutput>(`/api/public/analytics-config`);
}

export interface GetGroupInput {
  id: string;
}
export interface GetGroupOutput {
  group: {
    id: string;
    name: string;
    emoji: string;
    description: string | null;
    avatarUrl: string | null;
    memberCount: number;
  };
  members: {
    person: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
    isAdmin: boolean;
    isCreator: boolean;
  }[];
  invited: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  }[];
  isCreator: boolean;
  isAdmin: boolean;
  isInvited: boolean;
}
/** One group with its members and the people still invited. */
export function getGroup(input: GetGroupInput): Promise<GetGroupOutput> {
  const { id, ...rest } = input;
  return api.get<GetGroupOutput>(`/api/public/groups/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetInviteInput {
  token: string;
}
export interface GetInviteOutput {
  planId: string;
  title: string;
  inviterName: string | null;
  date: string | null;
  endDate: string | null;
  time: string | null;
  location: string | null;
  goingCount: number;
  myAnswer: "none" | "pending" | "confirmed" | "declined" | "organiser" | "__unknown__";
  pollOpen?: boolean;
}
/** What a plan's invite link shows when it opens in the phone app, and whether the caller already answered. */
export function getInvite(input: GetInviteInput): Promise<GetInviteOutput> {
  const { token, ...rest } = input;
  return api.get<GetInviteOutput>(`/api/public/invites/${encodeURIComponent(String(token))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"myAnswer":{"enum":["none","pending","confirmed","declined","organiser"]}}}) as GetInviteOutput);
}

export interface GetMeOutput {
  me: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  };
  displayName: string | null;
  email: string;
  bio: string | null;
  inviteTo: string | null;
  weekStartsOnSunday: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
  language: string;
  timeZone: string;
  holidayCountry: string | null;
  friendCount: number;
  sentFriendRequests: number;
  plansMade: number;
  pendingFriendRequests: number;
  unreadActivity: number;
  friendRequests?: {
    id: string;
    from: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
  }[];
}
/** The caller's own profile and what is waiting for them. */
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
}

export interface GetMyPlanHistoryInput {
  today: string;
  offset?: number;
}
export interface GetMyPlanHistoryOutput {
  upcomingCount: number;
  pastCount: number;
  pastPlans: {
    id: string;
    title: string;
    emoji: string;
    date: string | null;
    endDate: string | null;
    time: string | null;
    endTime: string | null;
    location: string | null;
    dateConfirmed: boolean;
    isMine: boolean;
    myStatus: "confirmed" | "declined" | "pending" | "__unknown__";
    going: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    }[];
    goingCount: number;
    pollStatus?: ("open" | "set" | "__unknown__") | null;
    pollVoted?: boolean;
    pollMissing?: ("day" | "time" | "idea" | "__unknown__")[];
    pollDeadline?: string | null;
    organizerName?: string;
    pollVotedCount?: number;
    pollPeopleCount?: number;
    pollEveryoneVoted?: boolean;
    repeat?: ("daily" | "weekly" | "biweekly" | "monthly" | "__unknown__") | null;
    seriesId?: string | null;
  }[];
  nextOffset: number | null;
}
/** How many plans the caller has coming up and how many they went to, with one page of the past ones, most recent first. `today` is the caller's local day. */
export function getMyPlanHistory(input: GetMyPlanHistoryInput): Promise<GetMyPlanHistoryOutput> {
  return api.get<GetMyPlanHistoryOutput>(`/api/public/me/history` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"pastPlans":{"items":{"props":{"myStatus":{"enum":["confirmed","declined","pending"]},"pollStatus":{"anyOf":{"string":{"enum":["open","set"]}}},"pollMissing":{"items":{"enum":["day","time","idea"]}},"repeat":{"anyOf":{"string":{"enum":["daily","weekly","biweekly","monthly"]}}}}}}}}) as GetMyPlanHistoryOutput);
}

export interface GetPersonInput {
  id: string;
}
export interface GetPersonOutput {
  person: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  };
  bio: string | null;
  inviteTo: string | null;
  relation: "self" | "friends" | "requested" | "incoming" | "none" | "__unknown__";
  requestId: string | null;
  calendarShare: "none" | "requested" | "incoming" | "sharing" | "__unknown__";
}
/** Another person's profile and how the caller is connected to them. */
export function getPerson(input: GetPersonInput): Promise<GetPersonOutput> {
  const { id, ...rest } = input;
  return api.get<GetPersonOutput>(`/api/public/people/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"relation":{"enum":["self","friends","requested","incoming","none"]},"calendarShare":{"enum":["none","requested","incoming","sharing"]}}}) as GetPersonOutput);
}

export interface GetPlanInput {
  id: string;
}
export interface GetPlanOutput {
  plan: {
    id: string;
    title: string;
    emoji: string;
    date: string | null;
    endDate: string | null;
    time: string | null;
    endTime: string | null;
    location: string | null;
    dateConfirmed: boolean;
    isMine: boolean;
    myStatus: "confirmed" | "declined" | "pending" | "__unknown__";
    going: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    }[];
    goingCount: number;
    pollStatus?: ("open" | "set" | "__unknown__") | null;
    pollVoted?: boolean;
    pollMissing?: ("day" | "time" | "idea" | "__unknown__")[];
    pollDeadline?: string | null;
    organizerName?: string;
    pollVotedCount?: number;
    pollPeopleCount?: number;
    pollEveryoneVoted?: boolean;
    repeat?: ("daily" | "weekly" | "biweekly" | "monthly" | "__unknown__") | null;
    seriesId?: string | null;
  };
  notes: string | null;
  linkUrl: string | null;
  linkLabel: string | null;
  latitude: number | null;
  longitude: number | null;
  organiser: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  };
  canManage: boolean;
  guests: {
    person: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
    status: "confirmed" | "declined" | "pending" | "__unknown__";
    role: "organiser" | "co-organiser" | "guest" | "__unknown__";
    nudged?: boolean;
    votedForThis?: boolean;
  }[];
  outsideGuests?: {
    id: string;
    name: string;
    going: boolean;
    status?: "confirmed" | "declined" | "pending" | "__unknown__";
  }[];
  dateOptions: {
    id: string;
    date: string;
    endDate?: string | null;
    startTime: string | null;
    endTime: string | null;
    yesCount: number;
    myVote: ("yes" | "no" | "__unknown__") | null;
    friendsFree?: number;
    addedBy?: "organiser" | "me" | "friend" | "__unknown__";
    canRemove?: boolean;
  }[];
  timeOptions?: {
    id: string;
    startTime: string;
    endTime: string | null;
    yesCount: number;
    myVote: ("yes" | "no" | "__unknown__") | null;
    addedBy?: "organiser" | "me" | "friend" | "__unknown__";
    canRemove?: boolean;
  }[];
  poll?: {
    deadline: string | null;
    closed: boolean;
    ideasPickOne: boolean;
    status?: ("open" | "set" | "__unknown__") | null;
    questions?: ("day" | "time" | "idea" | "__unknown__")[];
    guestsCanAdd?: boolean;
    remindDayBefore?: boolean;
    remindClosingDay?: boolean;
    nextReminder?: string | null;
    iVoted?: boolean;
    votedCount?: number;
    peopleCount?: number;
    voters?: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    }[];
    missing?: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    }[];
    ballots?: {
      dateIds: string[];
      timeIds: string[];
      ideaIds: string[];
    }[];
    myMissing?: ("day" | "time" | "idea" | "__unknown__")[];
    noneCounts?: {
      day: number;
      time: number;
      idea: number;
    };
    partialCount?: number;
    partialVoters?: {
      name: string;
      missing: ("day" | "time" | "idea" | "__unknown__")[];
    }[];
    myVotes?: {
      day: boolean | null;
      time: boolean | null;
      idea: boolean | null;
    };
  };
  ideas: {
    id: string;
    title: string;
    link: string | null;
    yesCount: number;
    myVote: ("yes" | "no" | "__unknown__") | null;
    chosen: boolean;
    addedBy?: "organiser" | "me" | "friend" | "__unknown__";
    canRemove?: boolean;
  }[];
}
/** One plan with its guests and its poll on the day, the time and what to do. */
export function getPlan(input: GetPlanInput): Promise<GetPlanOutput> {
  const { id, ...rest } = input;
  return api.get<GetPlanOutput>(`/api/public/plans/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"plan":{"props":{"myStatus":{"enum":["confirmed","declined","pending"]},"pollStatus":{"anyOf":{"string":{"enum":["open","set"]}}},"pollMissing":{"items":{"enum":["day","time","idea"]}},"repeat":{"anyOf":{"string":{"enum":["daily","weekly","biweekly","monthly"]}}}}},"guests":{"items":{"props":{"status":{"enum":["confirmed","declined","pending"]},"role":{"enum":["organiser","co-organiser","guest"]}}}},"outsideGuests":{"items":{"props":{"status":{"enum":["confirmed","declined","pending"]}}}},"dateOptions":{"items":{"props":{"myVote":{"anyOf":{"string":{"enum":["yes","no"]}}},"addedBy":{"enum":["organiser","me","friend"]}}}},"timeOptions":{"items":{"props":{"myVote":{"anyOf":{"string":{"enum":["yes","no"]}}},"addedBy":{"enum":["organiser","me","friend"]}}}},"poll":{"props":{"status":{"anyOf":{"string":{"enum":["open","set"]}}},"questions":{"items":{"enum":["day","time","idea"]}},"myMissing":{"items":{"enum":["day","time","idea"]}},"partialVoters":{"items":{"props":{"missing":{"items":{"enum":["day","time","idea"]}}}}}}},"ideas":{"items":{"props":{"myVote":{"anyOf":{"string":{"enum":["yes","no"]}}},"addedBy":{"enum":["organiser","me","friend"]}}}}}}) as GetPlanOutput);
}

export interface GetPlanLinkInput {
  id: string;
}
export interface GetPlanLinkOutput {
  url: string | null;
}
/** The link that lets anyone join a plan, for its organisers; null when it is turned off. */
export function getPlanLink(input: GetPlanLinkInput): Promise<GetPlanLinkOutput> {
  const { id, ...rest } = input;
  return api.get<GetPlanLinkOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/link` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface InvitePeopleToPlanInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 50
   */
  userIds: string[];
}
export interface InvitePeopleToPlanOutput {
  invited: number;
}
/** Invites more of the caller's friends to a plan they organise. */
export function invitePeopleToPlan(input: InvitePeopleToPlanInput): Promise<InvitePeopleToPlanOutput> {
  const { id, ...rest } = input;
  return api.post<InvitePeopleToPlanOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/invites`, rest);
}

export interface InviteToGroupInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 50
   */
  userIds: string[];
}
export interface InviteToGroupOutput {
  invited: number;
}
/** Invites more of the caller's friends to a group they administer. */
export function inviteToGroup(input: InviteToGroupInput): Promise<InviteToGroupOutput> {
  const { id, ...rest } = input;
  return api.post<InviteToGroupOutput>(`/api/public/groups/${encodeURIComponent(String(id))}/members`, rest);
}

export interface JoinInviteToVoteInput {
  token: string;
}
export interface JoinInviteToVoteOutput {
  planId: string;
  joined: boolean;
}
/** The signed-in caller joins the plan behind an invite link as still to answer, so they can vote on its poll. Someone already on the plan keeps their answer. */
export function joinInviteToVote(input: JoinInviteToVoteInput): Promise<JoinInviteToVoteOutput> {
  const { token, ...rest } = input;
  return api.post<JoinInviteToVoteOutput>(`/api/public/invites/${encodeURIComponent(String(token))}/join`, rest);
}

export interface ListActivityOutput {
  items: {
    id: string;
    type: string;
    isRead: boolean;
    createdAt: string;
    actor: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    } | null;
    planId: string | null;
    planTitle: string | null;
    groupId: string | null;
    groupName: string | null;
    commentText: string | null;
  }[];
}
/** The caller's latest notifications, newest first. */
export function listActivity(): Promise<ListActivityOutput> {
  return api.get<ListActivityOutput>(`/api/public/activity`);
}

export interface ListBlocksOutput {
  blocks: {
    id: string;
    blockedAt: string;
  }[];
}
/** The people the caller has blocked, newest first. Their profiles stay hidden, so only the date is given. */
export function listBlocks(): Promise<ListBlocksOutput> {
  return api.get<ListBlocksOutput>(`/api/public/blocks`);
}

export interface ListCalendarSharesOutput {
  shares: {
    person: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
    state: "none" | "requested" | "incoming" | "sharing" | "__unknown__";
  }[];
}
/** The friends the caller shares calendars with, and the requests still waiting either way. */
export function listCalendarShares(): Promise<ListCalendarSharesOutput> {
  return api.get<ListCalendarSharesOutput>(`/api/public/calendar-shares`).then((data) => _knownEnums(data, {"props":{"shares":{"items":{"props":{"state":{"enum":["none","requested","incoming","sharing"]}}}}}}) as ListCalendarSharesOutput);
}

export interface ListFriendBusyDaysInput {
  /**
   * @minItems 1
   * @maxItems 5
   */
  friendIds: string[];
  from: string;
  to: string;
}
export interface ListFriendBusyDaysOutput {
  friends: {
    userId: string;
    days: string[];
  }[];
}
/** The days, from `from` to `to`, on which each chosen friend already has a plan they made or said yes to. Only the days are returned, never anything about the plans. People who are not the caller's accepted friends come back with no days. */
export function listFriendBusyDays(input: ListFriendBusyDaysInput): Promise<ListFriendBusyDaysOutput> {
  return api.get<ListFriendBusyDaysOutput>(`/api/public/friends/busy-days` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListFriendBusyHoursInput {
  /**
   * @minItems 1
   * @maxItems 5
   */
  friendIds: string[];
  from: string;
  to: string;
}
export interface ListFriendBusyHoursOutput {
  friends: {
    userId: string;
    busy: {
      date: string;
      start: string | null;
      end: string | null;
    }[];
  }[];
}
/** When each chosen friend is busy from `from` to `to`: the hours of plans they made or said yes to and of time they marked unavailable. A block without hours covers its whole day. Only the day and hours are returned, never what it is. People who are not the caller's accepted friends come back with nothing. */
export function listFriendBusyHours(input: ListFriendBusyHoursInput): Promise<ListFriendBusyHoursOutput> {
  return api.get<ListFriendBusyHoursOutput>(`/api/public/friends/busy-hours` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListFriendsOutput {
  friends: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  }[];
  requests: {
    id: string;
    from: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
  }[];
}
/** The caller's friends and the friend requests waiting for their answer. */
export function listFriends(): Promise<ListFriendsOutput> {
  return api.get<ListFriendsOutput>(`/api/public/friends`);
}

export interface ListFriendsToCatchUpInput {
  today: string;
}
export interface ListFriendsToCatchUpOutput {
  people: {
    person: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
    lastSeen: string | null;
  }[];
}
/** Friends the caller has not been on a plan with for a while and has no coming plan with, longest gap first. `lastSeen` is the day of the last plan both went to, or null when there is none. `today` is the caller's local day. */
export function listFriendsToCatchUp(input: ListFriendsToCatchUpInput): Promise<ListFriendsToCatchUpOutput> {
  return api.get<ListFriendsToCatchUpOutput>(`/api/public/friends/catch-up` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListGroupsOutput {
  groups: {
    id: string;
    name: string;
    emoji: string;
    description: string | null;
    avatarUrl: string | null;
    memberCount: number;
  }[];
  invitations: {
    id: string;
    name: string;
    emoji: string;
    description: string | null;
    avatarUrl: string | null;
    memberCount: number;
  }[];
}
/** The groups the caller belongs to and the group invitations waiting for their answer. */
export function listGroups(): Promise<ListGroupsOutput> {
  return api.get<ListGroupsOutput>(`/api/public/groups`);
}

export interface ListHolidaysInput {
  country: string;
  year: number;
}
export interface ListHolidaysOutput {
  holidays: {
    date: string;
    name: string;
    localName: string;
  }[];
}
/** The country-wide public holidays of one country in one year, in date order. */
export function listHolidays(input: ListHolidaysInput): Promise<ListHolidaysOutput> {
  return api.get<ListHolidaysOutput>(`/api/public/holidays` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListMemoriesInput {
  today: string;
}
export interface ListMemoriesOutput {
  memories: {
    planId: string;
    title: string;
    date: string;
    photoCount: number;
    photos: {
      id: string;
      url: string;
    }[];
  }[];
}
/** Past plans the caller went to that have photos, most recent first, each with a few of its photos. `today` is the caller's local day. */
export function listMemories(input: ListMemoriesInput): Promise<ListMemoriesOutput> {
  return api.get<ListMemoriesOutput>(`/api/public/memories` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListPlanCommentsInput {
  id: string;
}
export interface ListPlanCommentsOutput {
  comments: {
    id: string;
    author: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
    text: string;
    createdAt: string;
    isMine: boolean;
  }[];
}
/** The comments on a plan, oldest first. */
export function listPlanComments(input: ListPlanCommentsInput): Promise<ListPlanCommentsOutput> {
  const { id, ...rest } = input;
  return api.get<ListPlanCommentsOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/comments` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListPlanPhotosInput {
  id: string;
}
export interface ListPlanPhotosOutput {
  photos: {
    id: string;
    url: string;
    by: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
    isMine: boolean;
  }[];
}
/** The photos guests shared on a plan, newest first. */
export function listPlanPhotos(input: ListPlanPhotosInput): Promise<ListPlanPhotosOutput> {
  const { id, ...rest } = input;
  return api.get<ListPlanPhotosOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/photos` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListPlansInput {
  from?: string;
  to?: string;
}
export interface ListPlansOutput {
  plans: {
    id: string;
    title: string;
    emoji: string;
    date: string | null;
    endDate: string | null;
    time: string | null;
    endTime: string | null;
    location: string | null;
    dateConfirmed: boolean;
    isMine: boolean;
    myStatus: "confirmed" | "declined" | "pending" | "__unknown__";
    going: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    }[];
    goingCount: number;
    pollStatus?: ("open" | "set" | "__unknown__") | null;
    pollVoted?: boolean;
    pollMissing?: ("day" | "time" | "idea" | "__unknown__")[];
    pollDeadline?: string | null;
    organizerName?: string;
    pollVotedCount?: number;
    pollPeopleCount?: number;
    pollEveryoneVoted?: boolean;
    repeat?: ("daily" | "weekly" | "biweekly" | "monthly" | "__unknown__") | null;
    seriesId?: string | null;
  }[];
}
/** Plans the caller made or is invited to, soonest first; declined invitations are left out. */
export function listPlans(input: ListPlansInput = {}): Promise<ListPlansOutput> {
  return api.get<ListPlansOutput>(`/api/public/plans` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"plans":{"items":{"props":{"myStatus":{"enum":["confirmed","declined","pending"]},"pollStatus":{"anyOf":{"string":{"enum":["open","set"]}}},"pollMissing":{"items":{"enum":["day","time","idea"]}},"repeat":{"anyOf":{"string":{"enum":["daily","weekly","biweekly","monthly"]}}}}}}}}) as ListPlansOutput);
}

export interface ListSharedCalendarPlansInput {
  /**
   * @minItems 1
   * @maxItems 5
   */
  friendIds: string[];
  from: string;
  to: string;
}
export interface ListSharedCalendarPlansOutput {
  friends: {
    userId: string;
    plans: {
      title: string;
      emoji: string;
      date: string;
      endDate: string | null;
      time: string | null;
      endTime: string | null;
    }[];
  }[];
}
/** The plans, from `from` to `to`, of each chosen friend who shares calendars with the caller: what and when, for plans they made or said yes to. A friend who does not share calendars comes back with no plans. */
export function listSharedCalendarPlans(input: ListSharedCalendarPlansInput): Promise<ListSharedCalendarPlansOutput> {
  return api.get<ListSharedCalendarPlansOutput>(`/api/public/calendar-shares/plans` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListUnavailableInput {
  from: string;
  to: string;
}
export interface ListUnavailableOutput {
  blocks: {
    id: string;
    date: string;
    start: string | null;
    end: string | null;
    label: string | null;
    repeat?: ("daily" | "weekly" | "biweekly" | "monthly" | "__unknown__") | null;
    repeatUntil?: string | null;
  }[];
}
/** The time the caller marked as unavailable from `from` to `to`, with their private labels. A block without hours covers its whole day; a repeating block comes once per day it falls on. Nobody else can read these. */
export function listUnavailable(input: ListUnavailableInput): Promise<ListUnavailableOutput> {
  return api.get<ListUnavailableOutput>(`/api/public/unavailable` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"blocks":{"items":{"props":{"repeat":{"anyOf":{"string":{"enum":["daily","weekly","biweekly","monthly"]}}}}}}}}) as ListUnavailableOutput);
}

export interface MarkActivityReadOutput {
  ok: true | "__unknown__";
}
/** Marks the caller's notifications as read; group invitations stay unread until answered. */
export function markActivityRead(): Promise<MarkActivityReadOutput> {
  return api.post<MarkActivityReadOutput>(`/api/public/activity`).then((data) => _knownEnums(data, {"props":{"ok":{"enum":[true]}}}) as MarkActivityReadOutput);
}

export interface NudgePlanGuestsInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 100
   */
  userIds?: string[];
}
export interface NudgePlanGuestsOutput {
  nudged: string[];
}
/** Asks guests who have not answered a plan to reply; leave userIds out to ask all of them. */
export function nudgePlanGuests(input: NudgePlanGuestsInput): Promise<NudgePlanGuestsOutput> {
  const { id, ...rest } = input;
  return api.post<NudgePlanGuestsOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/nudges`, rest);
}

export interface RegisterPushDeviceInput {
  token: string;
  platform: "ios" | "android";
}
export interface RegisterPushDeviceOutput {
  registered: boolean;
}
/** Lets this phone receive the caller's notifications. Answers false while they have push turned off. */
export function registerPushDevice(input: RegisterPushDeviceInput): Promise<RegisterPushDeviceOutput> {
  return api.post<RegisterPushDeviceOutput>(`/api/public/push-devices`, input);
}

export interface RemoveFriendInput {
  id: string;
}
export interface RemoveFriendOutput {
  id: string;
}
/** Ends the friendship with a person, or withdraws a request the caller sent them. */
export function removeFriend(input: RemoveFriendInput): Promise<RemoveFriendOutput> {
  const { id, ...rest } = input;
  return api.delete<RemoveFriendOutput>(`/api/public/people/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemoveFromGroupInput {
  id: string;
  userId: string;
}
export interface RemoveFromGroupOutput {
  id: string;
}
/** Removes a member from a group; with the caller's own id, leaves the group. */
export function removeFromGroup(input: RemoveFromGroupInput): Promise<RemoveFromGroupOutput> {
  const { id, ...rest } = input;
  return api.delete<RemoveFromGroupOutput>(`/api/public/groups/${encodeURIComponent(String(id))}/members` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemovePlanGuestInput {
  id: string;
  userId: string;
}
export interface RemovePlanGuestOutput {
  ok: true | "__unknown__";
}
/** Takes a guest off a plan. Organisers only; the organiser and co-organisers can't be removed. */
export function removePlanGuest(input: RemovePlanGuestInput): Promise<RemovePlanGuestOutput> {
  const { id, ...rest } = input;
  return api.delete<RemovePlanGuestOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/guests` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"ok":{"enum":[true]}}}) as RemovePlanGuestOutput);
}

export interface RemovePlanOutsideGuestInput {
  id: string;
  guestId: string;
}
export interface RemovePlanOutsideGuestOutput {
  ok: true | "__unknown__";
}
/** Takes someone who answered the plan's link without an account off the plan. Organisers only. */
export function removePlanOutsideGuest(input: RemovePlanOutsideGuestInput): Promise<RemovePlanOutsideGuestOutput> {
  const { id, ...rest } = input;
  return api.delete<RemovePlanOutsideGuestOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/outside-guests` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"ok":{"enum":[true]}}}) as RemovePlanOutsideGuestOutput);
}

export interface RemovePollOptionInput {
  id: string;
  kind: "day" | "time" | "idea";
  optionId: string;
}
export interface RemovePollOptionOutput {
  optionId: string;
}
/** Takes an option out of a plan's open poll, with its votes. Organisers remove any option; the person who added one removes their own while voting is open. */
export function removePollOption(input: RemovePollOptionInput): Promise<RemovePollOptionOutput> {
  const { id, ...rest } = input;
  return api.delete<RemovePollOptionOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/poll-options` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemovePushDeviceInput {
  token: string;
}
export interface RemovePushDeviceOutput {
  removed: true | "__unknown__";
}
/** Stops this phone receiving the caller's notifications, as on sign-out. */
export function removePushDevice(input: RemovePushDeviceInput): Promise<RemovePushDeviceOutput> {
  return api.delete<RemovePushDeviceOutput>(`/api/public/push-devices` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"removed":{"enum":[true]}}}) as RemovePushDeviceOutput);
}

export interface ReportContentInput {
  contentType: "profile" | "event_comment" | "event_photo" | "event" | "group";
  contentId: string;
  authorId: string;
  reason: "harassment" | "inappropriate" | "spam" | "other";
  details?: string;
}
export interface ReportContentOutput {
  ok: true | "__unknown__";
}
/** Reports a person or something they posted to the review team and hides it from the caller. */
export function reportContent(input: ReportContentInput): Promise<ReportContentOutput> {
  return api.post<ReportContentOutput>(`/api/public/reports`, input).then((data) => _knownEnums(data, {"props":{"ok":{"enum":[true]}}}) as ReportContentOutput);
}

export interface RequestCalendarShareInput {
  userId: string;
}
export interface RequestCalendarShareOutput {
  state: "none" | "requested" | "incoming" | "sharing" | "__unknown__";
}
/** Asks a friend to share calendars, so both see each other's plans by name. When that friend already asked the caller, this accepts their request. */
export function requestCalendarShare(input: RequestCalendarShareInput): Promise<RequestCalendarShareOutput> {
  return api.post<RequestCalendarShareOutput>(`/api/public/calendar-shares`, input).then((data) => _knownEnums(data, {"props":{"state":{"enum":["none","requested","incoming","sharing"]}}}) as RequestCalendarShareOutput);
}

export interface RespondToFriendRequestInput {
  id: string;
  accept: boolean;
}
export interface RespondToFriendRequestOutput {
  id: string;
  accepted: boolean;
}
/** Accepts or declines a friend request sent to the caller. */
export function respondToFriendRequest(input: RespondToFriendRequestInput): Promise<RespondToFriendRequestOutput> {
  const { id, ...rest } = input;
  return api.post<RespondToFriendRequestOutput>(`/api/public/friend-requests/${encodeURIComponent(String(id))}`, rest);
}

export interface RespondToGroupInvitationInput {
  id: string;
  accept: boolean;
}
export interface RespondToGroupInvitationOutput {
  id: string;
  joined: boolean;
}
/** Joins a group the caller was invited to, or turns the invitation down. */
export function respondToGroupInvitation(input: RespondToGroupInvitationInput): Promise<RespondToGroupInvitationOutput> {
  const { id, ...rest } = input;
  return api.post<RespondToGroupInvitationOutput>(`/api/public/groups/${encodeURIComponent(String(id))}/invitation`, rest);
}

export interface RespondToPlanInput {
  id: string;
  status: "confirmed" | "declined";
}
export interface RespondToPlanOutput {
  id: string;
  status: "confirmed" | "declined" | "__unknown__";
  isFirstReply: boolean | null;
}
/** Records whether the caller is going to a plan. */
export function respondToPlan(input: RespondToPlanInput): Promise<RespondToPlanOutput> {
  const { id, ...rest } = input;
  return api.post<RespondToPlanOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/rsvp`, rest).then((data) => _knownEnums(data, {"props":{"status":{"enum":["confirmed","declined"]}}}) as RespondToPlanOutput);
}

export interface SearchPeopleInput {
  query: string;
}
export interface SearchPeopleOutput {
  people: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  }[];
}
/** People matching a username who are not yet the caller's friends and have no open request. */
export function searchPeople(input: SearchPeopleInput): Promise<SearchPeopleOutput> {
  return api.get<SearchPeopleOutput>(`/api/public/people` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface SearchPlacesInput {
  query: string;
  language?: string;
}
export interface SearchPlacesOutput {
  places: {
    name: string;
    detail: string;
    latitude: number;
    longitude: number;
  }[];
}
/** Places matching what the person typed for where a plan is, from OpenStreetMap. An empty list when nothing matches or the map search cannot be reached, so the typed text can still be used as it is. */
export function searchPlaces(input: SearchPlacesInput): Promise<SearchPlacesOutput> {
  return api.get<SearchPlacesOutput>(`/api/public/places` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface SendFriendRequestInput {
  userId: string;
}
export interface SendFriendRequestOutput {
  id: string;
}
/** Asks another person to be friends. */
export function sendFriendRequest(input: SendFriendRequestInput): Promise<SendFriendRequestOutput> {
  return api.post<SendFriendRequestOutput>(`/api/public/friends`, input);
}

export interface SendPlanVotesInput {
  id: string;
  /**
   * @maxItems 20
   */
  dateIds?: string[];
  /**
   * @maxItems 20
   */
  timeIds?: string[];
  /**
   * @maxItems 20
   */
  ideaIds?: string[];
  /**
   * @maxItems 3
   */
  answered?: ("day" | "time" | "idea")[];
}
export interface SendPlanVotesOutput {
  id: string;
  firstVote: boolean;
}
/** Sends all of the caller's votes on a plan's open poll at once, replacing earlier ones. `answered` names the questions the person answered, "none of these" included; a question left out stays open for them. Without `answered`, a question with no picks stays open unless nothing was picked anywhere. A vote never counts as going. */
export function sendPlanVotes(input: SendPlanVotesInput): Promise<SendPlanVotesOutput> {
  const { id, ...rest } = input;
  return api.post<SendPlanVotesOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/votes`, rest);
}

export interface SetMyAvatarInput {
  imageBase64: string;
}
export interface SetMyAvatarOutput {
  avatarUrl: string;
}
/** Replaces the caller's profile photo with a JPEG sent as base64. */
export function setMyAvatar(input: SetMyAvatarInput): Promise<SetMyAvatarOutput> {
  return api.post<SetMyAvatarOutput>(`/api/public/me/avatar`, input);
}

export interface SetPlanFromPollInput {
  id: string;
  dateOptionId?: string;
  timeOptionId?: string;
  ideaId?: string;
}
export interface SetPlanFromPollOutput {
  id: string;
  votedCount: number;
  invitedCount: number;
}
/** The organisers settle a plan's poll in one step: one choice for each question that was voted on. Voting ends, the plan gets its day, time and idea, and everyone who hasn't declined is told once and asked if they're going. */
export function setPlanFromPoll(input: SetPlanFromPollInput): Promise<SetPlanFromPollOutput> {
  const { id, ...rest } = input;
  return api.post<SetPlanFromPollOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/set`, rest);
}

export interface SharePlanLinkInput {
  id: string;
}
export interface SharePlanLinkOutput {
  url: string;
}
/** Returns the plan's join link, making one when it has none. Organisers only. */
export function sharePlanLink(input: SharePlanLinkInput): Promise<SharePlanLinkOutput> {
  const { id, ...rest } = input;
  return api.post<SharePlanLinkOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/link`, rest);
}

export interface StopPlanRepeatInput {
  id: string;
}
export interface StopPlanRepeatOutput {
  removed: number;
}
/** Stops a repeating plan from this date on: every later date is removed for everyone, this date and earlier ones stay as plans that no longer repeat. Organiser only. */
export function stopPlanRepeat(input: StopPlanRepeatInput): Promise<StopPlanRepeatOutput> {
  const { id, ...rest } = input;
  return api.delete<StopPlanRepeatOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/series` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface TurnOffPlanLinkInput {
  id: string;
}
export interface TurnOffPlanLinkOutput {
  ok: true | "__unknown__";
}
/** Deletes the plan's join link, so it stops working. People who joined stay. Organisers only. */
export function turnOffPlanLink(input: TurnOffPlanLinkInput): Promise<TurnOffPlanLinkOutput> {
  const { id, ...rest } = input;
  return api.delete<TurnOffPlanLinkOutput>(`/api/public/plans/${encodeURIComponent(String(id))}/link` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"ok":{"enum":[true]}}}) as TurnOffPlanLinkOutput);
}

export interface UnblockPersonInput {
  id: string;
}
export interface UnblockPersonOutput {
  id: string;
}
/** Lifts one of the caller's blocks. */
export function unblockPerson(input: UnblockPersonInput): Promise<UnblockPersonOutput> {
  const { id, ...rest } = input;
  return api.delete<UnblockPersonOutput>(`/api/public/blocks/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface UpdateGroupInput {
  id: string;
  name?: string;
  description?: string | null;
}
export interface UpdateGroupOutput {
  id: string;
}
/** Renames a group or changes its description. */
export function updateGroup(input: UpdateGroupInput): Promise<UpdateGroupOutput> {
  const { id, ...rest } = input;
  return api.patch<UpdateGroupOutput>(`/api/public/groups/${encodeURIComponent(String(id))}`, rest);
}

export interface UpdateMeInput {
  displayName?: string | null;
  username?: string;
  bio?: string | null;
  inviteTo?: string | null;
  weekStartsOnSunday?: boolean;
  emailNotifications?: boolean;
  pushNotifications?: boolean;
  language?: "en" | "es" | "fr" | "nl" | "de";
  timeZone?: string;
  holidayCountry?: string | null;
}
export interface UpdateMeOutput {
  me: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  };
  displayName: string | null;
  email: string;
  bio: string | null;
  inviteTo: string | null;
  weekStartsOnSunday: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
  language: string;
  timeZone: string;
  holidayCountry: string | null;
  friendCount: number;
  sentFriendRequests: number;
  plansMade: number;
  pendingFriendRequests: number;
  unreadActivity: number;
  friendRequests?: {
    id: string;
    from: {
      userId: string;
      name: string;
      username: string;
      avatarUrl: string | null;
    };
  }[];
}
/** Changes the caller's profile and preferences; fields left out stay as they are. */
export function updateMe(input: UpdateMeInput = {}): Promise<UpdateMeOutput> {
  return api.patch<UpdateMeOutput>(`/api/public/me`, input);
}

export interface UpdatePlanInput {
  id: string;
  title?: string;
  date?: string;
  time?: string | null;
  endTime?: string | null;
  location?: string | null;
  notes?: string | null;
  endDate?: string | null;
  linkUrl?: string | null;
  linkLabel?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}
export interface UpdatePlanOutput {
  id: string;
}
/** Changes a plan's name, days, time, place, link or notes; fields left out stay as they are. */
export function updatePlan(input: UpdatePlanInput): Promise<UpdatePlanOutput> {
  const { id, ...rest } = input;
  return api.patch<UpdatePlanOutput>(`/api/public/plans/${encodeURIComponent(String(id))}`, rest);
}

export interface VoteOnPlanDateInput {
  id: string;
  vote: ("yes" | "no") | null;
}
export interface VoteOnPlanDateOutput {
  id: string;
  vote: ("yes" | "no" | "__unknown__") | null;
}
/** Sets or clears the caller's vote on one proposed date of a plan. */
export function voteOnPlanDate(input: VoteOnPlanDateInput): Promise<VoteOnPlanDateOutput> {
  const { id, ...rest } = input;
  return api.post<VoteOnPlanDateOutput>(`/api/public/date-options/${encodeURIComponent(String(id))}/vote`, rest).then((data) => _knownEnums(data, {"props":{"vote":{"anyOf":{"string":{"enum":["yes","no"]}}}}}) as VoteOnPlanDateOutput);
}

export interface VoteOnPlanIdeaInput {
  id: string;
  vote: ("yes" | "no") | null;
}
export interface VoteOnPlanIdeaOutput {
  id: string;
  vote: ("yes" | "no" | "__unknown__") | null;
}
/** Sets or clears the caller's vote on one idea for what to do on a plan. On a plan where each person picks one idea, a yes takes away their yes for the other ideas. */
export function voteOnPlanIdea(input: VoteOnPlanIdeaInput): Promise<VoteOnPlanIdeaOutput> {
  const { id, ...rest } = input;
  return api.post<VoteOnPlanIdeaOutput>(`/api/public/idea-options/${encodeURIComponent(String(id))}/vote`, rest).then((data) => _knownEnums(data, {"props":{"vote":{"anyOf":{"string":{"enum":["yes","no"]}}}}}) as VoteOnPlanIdeaOutput);
}

export interface VoteOnPlanTimeInput {
  id: string;
  vote: ("yes" | "no") | null;
}
export interface VoteOnPlanTimeOutput {
  id: string;
  vote: ("yes" | "no" | "__unknown__") | null;
}
/** Sets or clears the caller's vote on one proposed time of a plan. */
export function voteOnPlanTime(input: VoteOnPlanTimeInput): Promise<VoteOnPlanTimeOutput> {
  const { id, ...rest } = input;
  return api.post<VoteOnPlanTimeOutput>(`/api/public/time-options/${encodeURIComponent(String(id))}/vote`, rest).then((data) => _knownEnums(data, {"props":{"vote":{"anyOf":{"string":{"enum":["yes","no"]}}}}}) as VoteOnPlanTimeOutput);
}
