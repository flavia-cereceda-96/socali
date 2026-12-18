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

export interface CreatePlanInput {
  title: string;
  emoji?: string;
  date: string;
  time?: string;
  location?: string;
  /**
   * @maxItems 50
   */
  inviteUserIds?: string[];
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
}
/** Creates a plan on a set day and invites the chosen friends. */
export function createPlan(input: CreatePlanInput): Promise<CreatePlanOutput> {
  return api.post<CreatePlanOutput>(`/api/public/plans`, input).then((data) => _knownEnums(data, {"props":{"myStatus":{"enum":["confirmed","declined","pending"]}}}) as CreatePlanOutput);
}

export interface GetMeOutput {
  me: {
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  };
  bio: string | null;
  weekStartsOnSunday: boolean;
  friendCount: number;
  pendingFriendRequests: number;
}
/** The caller's own profile and what is waiting for them. */
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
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
  }[];
}
/** Plans the caller made or is invited to, soonest first; declined invitations are left out. */
export function listPlans(input: ListPlansInput = {}): Promise<ListPlansOutput> {
  return api.get<ListPlansOutput>(`/api/public/plans` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"plans":{"items":{"props":{"myStatus":{"enum":["confirmed","declined","pending"]}}}}}}) as ListPlansOutput);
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

export interface RespondToPlanInput {
  id: string;
  status: "confirmed" | "declined";
}
export interface RespondToPlanOutput {
  id: string;
  status: "confirmed" | "declined" | "__unknown__";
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
