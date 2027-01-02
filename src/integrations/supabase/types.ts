export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_feed: {
        Row: {
          comment_id: string | null
          created_at: string
          dedupe_key: string | null
          event_id: string | null
          group_id: string | null
          id: string
          is_read: boolean
          source_user_id: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          event_id?: string | null
          group_id?: string | null
          id?: string
          is_read?: boolean
          source_user_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          event_id?: string | null
          group_id?: string | null
          id?: string
          is_read?: boolean
          source_user_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_feed_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "event_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_feed_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      app_updates: {
        Row: {
          created_at: string
          created_by: string
          emoji: string
          id: string
          summary: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          emoji?: string
          id?: string
          summary: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          emoji?: string
          id?: string
          summary?: string
          title?: string
        }
        Relationships: []
      }
      bucket_list_items: {
        Row: {
          added_by: string
          bucket_list_id: string
          created_at: string
          description: string | null
          done_at: string | null
          emoji: string | null
          id: string
          linked_event_id: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          added_by: string
          bucket_list_id: string
          created_at?: string
          description?: string | null
          done_at?: string | null
          emoji?: string | null
          id?: string
          linked_event_id?: string | null
          status?: string
          title: string
        }
        Update: {
          added_by?: string
          bucket_list_id?: string
          created_at?: string
          description?: string | null
          done_at?: string | null
          emoji?: string | null
          id?: string
          linked_event_id?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "bucket_list_items_bucket_list_id_fkey"
            columns: ["bucket_list_id"]
            isOneToOne: false
            referencedRelation: "bucket_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      bucket_lists: {
        Row: {
          created_at: string
          group_id: string | null
          id: string
          type: string
          user_a: string | null
          user_b: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id?: string | null
          id?: string
          type: string
          user_a?: string | null
          user_b?: string | null
        }
        Update: {
          created_at?: string
          group_id?: string | null
          id?: string
          type?: string
          user_a?: string | null
          user_b?: string | null
        }
        Relationships: []
      }
      calendar_shares: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          requester_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          requester_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_shares_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "calendar_shares_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      comment_votes: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          user_id: string
          vote_type: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          user_id: string
          vote_type?: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          user_id?: string
          vote_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_votes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "feedback_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      event_comments: {
        Row: {
          content: string
          created_at: string
          event_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          event_id: string
          id?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          event_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_comments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_date_options: {
        Row: {
          created_at: string
          end_date: string | null
          end_time: string | null
          event_id: string
          id: string
          proposed_date: string
          start_time: string | null
          suggested_by: string | null
          suggested_by_guest: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date?: string | null
          end_time?: string | null
          event_id: string
          id?: string
          proposed_date: string
          start_time?: string | null
          suggested_by?: string | null
          suggested_by_guest?: string | null
        }
        Update: {
          created_at?: string
          end_date?: string | null
          end_time?: string | null
          event_id?: string
          id?: string
          proposed_date?: string
          start_time?: string | null
          suggested_by?: string | null
          suggested_by_guest?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_date_options_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_date_options_suggested_by_guest_fkey"
            columns: ["suggested_by_guest"]
            isOneToOne: false
            referencedRelation: "event_link_guests"
            referencedColumns: ["id"]
          },
        ]
      }
      event_date_votes: {
        Row: {
          created_at: string
          date_option_id: string
          id: string
          user_id: string
          vote: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_option_id: string
          id?: string
          user_id: string
          vote: string
        }
        Update: {
          created_at?: string
          date_option_id?: string
          id?: string
          user_id?: string
          vote?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_date_votes_date_option_id_fkey"
            columns: ["date_option_id"]
            isOneToOne: false
            referencedRelation: "event_date_options"
            referencedColumns: ["id"]
          },
        ]
      }
      event_invite_links: {
        Row: {
          created_at: string
          created_by: string
          event_id: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          event_id: string
          id?: string
          token?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          event_id?: string
          id?: string
          token?: string
        }
        Relationships: []
      }
      event_link_guest_votes: {
        Row: {
          created_at: string
          guest_id: string
          id: string
          kind: string
          option_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest_id: string
          id?: string
          kind: string
          option_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          id?: string
          kind?: string
          option_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_link_guest_votes_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "event_link_guests"
            referencedColumns: ["id"]
          },
        ]
      }
      event_link_guests: {
        Row: {
          answered: string[] | null
          created_at: string
          event_id: string
          guest_key: string
          id: string
          name: string
          status: string
          updated_at: string
          voted_at: string | null
        }
        ComputedFields: never
        Insert: {
          answered?: string[] | null
          created_at?: string
          event_id: string
          guest_key?: string
          id?: string
          name: string
          status: string
          updated_at?: string
          voted_at?: string | null
        }
        Update: {
          answered?: string[] | null
          created_at?: string
          event_id?: string
          guest_key?: string
          id?: string
          name?: string
          status?: string
          updated_at?: string
          voted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_link_guests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_participants: {
        Row: {
          created_at: string
          decline_note: string | null
          event_id: string
          id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decline_note?: string | null
          event_id: string
          id?: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decline_note?: string | null
          event_id?: string
          id?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_photos: {
        Row: {
          created_at: string
          event_id: string
          id: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_photos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_poll_voters: {
        Row: {
          answered: string[] | null
          event_id: string
          user_id: string
          voted_at: string
        }
        ComputedFields: never
        Insert: {
          answered?: string[] | null
          event_id: string
          user_id: string
          voted_at?: string
        }
        Update: {
          answered?: string[] | null
          event_id?: string
          user_id?: string
          voted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_poll_voters_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_time_options: {
        Row: {
          created_at: string
          end_time: string | null
          event_id: string
          id: string
          start_time: string
          suggested_by: string | null
          suggested_by_guest: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time?: string | null
          event_id: string
          id?: string
          start_time: string
          suggested_by?: string | null
          suggested_by_guest?: string | null
        }
        Update: {
          created_at?: string
          end_time?: string | null
          event_id?: string
          id?: string
          start_time?: string
          suggested_by?: string | null
          suggested_by_guest?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_time_options_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_time_options_suggested_by_guest_fkey"
            columns: ["suggested_by_guest"]
            isOneToOne: false
            referencedRelation: "event_link_guests"
            referencedColumns: ["id"]
          },
        ]
      }
      event_time_votes: {
        Row: {
          created_at: string
          id: string
          time_option_id: string
          user_id: string
          vote: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          time_option_id: string
          user_id: string
          vote?: string
        }
        Update: {
          created_at?: string
          id?: string
          time_option_id?: string
          user_id?: string
          vote?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_time_votes_time_option_id_fkey"
            columns: ["time_option_id"]
            isOneToOne: false
            referencedRelation: "event_time_options"
            referencedColumns: ["id"]
          },
        ]
      }
      event_what_options: {
        Row: {
          created_at: string
          event_id: string
          id: string
          link: string | null
          suggested_by: string
          suggested_by_guest: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          link?: string | null
          suggested_by: string
          suggested_by_guest?: string | null
          title: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          link?: string | null
          suggested_by?: string
          suggested_by_guest?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_what_options_suggested_by_guest_fkey"
            columns: ["suggested_by_guest"]
            isOneToOne: false
            referencedRelation: "event_link_guests"
            referencedColumns: ["id"]
          },
        ]
      }
      event_what_votes: {
        Row: {
          created_at: string
          id: string
          user_id: string
          vote: string
          what_option_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
          vote: string
          what_option_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
          vote?: string
          what_option_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_what_votes_what_option_id_fkey"
            columns: ["what_option_id"]
            isOneToOne: false
            referencedRelation: "event_what_options"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          confirmed_what_option_id: string | null
          cover_image: string | null
          created_at: string
          created_by: string
          creator_rsvp: string
          date: string | null
          date_confirmed: boolean
          emoji: string
          end_date: string | null
          end_time: string | null
          guests_can_add_options: boolean
          id: string
          is_trip: boolean
          latitude: number | null
          link_label: string | null
          link_url: string | null
          location: string | null
          longitude: number | null
          notes: string | null
          poll_asks_what: boolean
          poll_deadline: string | null
          poll_remind_closing_day: boolean
          poll_remind_day_before: boolean
          poll_status: string | null
          repeat: string | null
          series_id: string | null
          time: string | null
          time_confirmed: boolean
          title: string
          updated_at: string
          what_multi_choice: boolean
        }
        ComputedFields: never
        Insert: {
          confirmed_what_option_id?: string | null
          cover_image?: string | null
          created_at?: string
          created_by: string
          creator_rsvp?: string
          date?: string | null
          date_confirmed?: boolean
          emoji?: string
          end_date?: string | null
          end_time?: string | null
          guests_can_add_options?: boolean
          id?: string
          is_trip?: boolean
          latitude?: number | null
          link_label?: string | null
          link_url?: string | null
          location?: string | null
          longitude?: number | null
          notes?: string | null
          poll_asks_what?: boolean
          poll_deadline?: string | null
          poll_remind_closing_day?: boolean
          poll_remind_day_before?: boolean
          poll_status?: string | null
          repeat?: string | null
          series_id?: string | null
          time?: string | null
          time_confirmed?: boolean
          title: string
          updated_at?: string
          what_multi_choice?: boolean
        }
        Update: {
          confirmed_what_option_id?: string | null
          cover_image?: string | null
          created_at?: string
          created_by?: string
          creator_rsvp?: string
          date?: string | null
          date_confirmed?: boolean
          emoji?: string
          end_date?: string | null
          end_time?: string | null
          guests_can_add_options?: boolean
          id?: string
          is_trip?: boolean
          latitude?: number | null
          link_label?: string | null
          link_url?: string | null
          location?: string | null
          longitude?: number | null
          notes?: string | null
          poll_asks_what?: boolean
          poll_deadline?: string | null
          poll_remind_closing_day?: boolean
          poll_remind_day_before?: boolean
          poll_status?: string | null
          repeat?: string | null
          series_id?: string | null
          time?: string | null
          time_confirmed?: boolean
          title?: string
          updated_at?: string
          what_multi_choice?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "events_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "plan_series"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      feedback_comments: {
        Row: {
          content: string
          created_at: string
          feedback_id: string
          id: string
          is_developer_response: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          feedback_id: string
          id?: string
          is_developer_response?: boolean
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          feedback_id?: string
          id?: string
          is_developer_response?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_comments_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_votes: {
        Row: {
          created_at: string
          feedback_id: string
          id: string
          user_id: string
          vote_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feedback_id: string
          id?: string
          user_id: string
          vote_type: string
        }
        Update: {
          created_at?: string
          feedback_id?: string
          id?: string
          user_id?: string
          vote_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_votes_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback"
            referencedColumns: ["id"]
          },
        ]
      }
      friends: {
        Row: {
          created_at: string
          friend_id: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          friend_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          friend_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      group_members: {
        Row: {
          added_at: string
          group_id: string
          id: string
          membership_status: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          group_id: string
          id?: string
          membership_status?: string
          role?: string
          user_id: string
        }
        Update: {
          added_at?: string
          group_id?: string
          id?: string
          membership_status?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_messages: {
        Row: {
          content: string
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      groups: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string
          description: string | null
          emoji: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          emoji?: string
          id?: string
          name: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          emoji?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      moderation_hidden: {
        Row: {
          content_id: string
          content_type: string
          created_at: string
          hidden_by: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: string
          created_at?: string
          hidden_by: string
        }
        Update: {
          content_id?: string
          content_type?: string
          created_at?: string
          hidden_by?: string
        }
        Relationships: []
      }
      plan_series: {
        Row: {
          created_at: string
          created_by: string
          emoji: string
          end_time: string | null
          first_day: string
          id: string
          invitee_ids: string[]
          latitude: number | null
          link_label: string | null
          link_url: string | null
          location: string | null
          longitude: number | null
          made_through: string | null
          repeat: string
          span_days: number
          start_time: string | null
          stopped_at: string | null
          title: string
          until: string | null
          vote_closes_days: number
          vote_day: boolean
          vote_opens_days: number
          vote_time: boolean
          vote_what: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          emoji?: string
          end_time?: string | null
          first_day: string
          id?: string
          invitee_ids?: string[]
          latitude?: number | null
          link_label?: string | null
          link_url?: string | null
          location?: string | null
          longitude?: number | null
          made_through?: string | null
          repeat: string
          span_days?: number
          start_time?: string | null
          stopped_at?: string | null
          title: string
          until?: string | null
          vote_closes_days?: number
          vote_day?: boolean
          vote_opens_days?: number
          vote_time?: boolean
          vote_what?: boolean
        }
        Update: {
          created_at?: string
          created_by?: string
          emoji?: string
          end_time?: string | null
          first_day?: string
          id?: string
          invitee_ids?: string[]
          latitude?: number | null
          link_label?: string | null
          link_url?: string | null
          location?: string | null
          longitude?: number | null
          made_through?: string | null
          repeat?: string
          span_days?: number
          start_time?: string | null
          stopped_at?: string | null
          title?: string
          until?: string | null
          vote_closes_days?: number
          vote_day?: boolean
          vote_opens_days?: number
          vote_time?: boolean
          vote_what?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "plan_series_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          email: string
          email_notifications: boolean | null
          holiday_country: string | null
          id: string
          invite_to: string | null
          notification_timezone: string
          preferred_language: string
          push_comments: boolean
          push_friends: boolean
          push_group_chat: boolean
          push_notifications: boolean
          push_plans: boolean
          push_rsvps: boolean
          usage: string
          user_id: string
          username: string
          week_starts_on: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          email: string
          email_notifications?: boolean | null
          holiday_country?: string | null
          id?: string
          invite_to?: string | null
          notification_timezone?: string
          preferred_language?: string
          push_comments?: boolean
          push_friends?: boolean
          push_group_chat?: boolean
          push_notifications?: boolean
          push_plans?: boolean
          push_rsvps?: boolean
          usage: string
          user_id: string
          username: string
          week_starts_on?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          email?: string
          email_notifications?: boolean | null
          holiday_country?: string | null
          id?: string
          invite_to?: string | null
          notification_timezone?: string
          preferred_language?: string
          push_comments?: boolean
          push_friends?: boolean
          push_group_chat?: boolean
          push_notifications?: boolean
          push_plans?: boolean
          push_rsvps?: boolean
          usage?: string
          user_id?: string
          username?: string
          week_starts_on?: string
        }
        Relationships: []
      }
      public_holiday_years: {
        Row: {
          country_code: string
          fetched_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          country_code: string
          fetched_at?: string
          year: number
        }
        Update: {
          country_code?: string
          fetched_at?: string
          year?: number
        }
        Relationships: []
      }
      public_holidays: {
        Row: {
          country_code: string
          day: string
          local_name: string
          name: string
        }
        ComputedFields: never
        Insert: {
          country_code: string
          day: string
          local_name: string
          name: string
        }
        Update: {
          country_code?: string
          day?: string
          local_name?: string
          name?: string
        }
        Relationships: []
      }
      push_outbox: {
        Row: {
          activity_id: string
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          retry_at: string
          sent_token_ids: string[]
          status: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          retry_at?: string
          sent_token_ids?: string[]
          status?: string
        }
        Update: {
          activity_id?: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          retry_at?: string
          sent_token_ids?: string[]
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_outbox_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: true
            referencedRelation: "activity_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      unavailable_blocks: {
        Row: {
          created_at: string
          day: string
          end_time: string | null
          id: string
          label: string | null
          repeat: string
          repeat_until: string | null
          skipped_days: string[]
          start_time: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          end_time?: string | null
          id?: string
          label?: string | null
          repeat?: string
          repeat_until?: string | null
          skipped_days?: string[]
          start_time?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          day?: string
          end_time?: string | null
          id?: string
          label?: string | null
          repeat?: string
          repeat_until?: string | null
          skipped_days?: string[]
          start_time?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unavailable_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_user_id: string
          blocker_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          blocked_user_id: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_user_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      user_push_tokens: {
        Row: {
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_reports: {
        Row: {
          content_id: string
          content_preview: string
          content_type: string
          created_at: string
          details: string
          id: string
          reason: string
          reported_user_id: string
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_preview?: string
          content_type: string
          created_at?: string
          details?: string
          id?: string
          reason: string
          reported_user_id: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          content_id?: string
          content_preview?: string
          content_type?: string
          created_at?: string
          details?: string
          id?: string
          reason?: string
          reported_user_id?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_update_reads: {
        Row: {
          id: string
          read_at: string
          update_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          read_at?: string
          update_id: string
          user_id: string
        }
        Update: {
          id?: string
          read_at?: string
          update_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_update_reads_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "app_updates"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_poll_option: {
        Args: {
          _date?: string
          _end_date?: string
          _end_time?: string
          _event_id: string
          _kind: string
          _start_time?: string
          _title?: string
        }
        Returns: string
      }
      add_poll_option_checked: {
        Args: {
          _date: string
          _end: string
          _end_date: string
          _event_id: string
          _guest: string
          _is_admin: boolean
          _kind: string
          _start: string
          _title: string
          _user: string
        }
        Returns: string
      }
      can_share_calendar_with: { Args: { _other: string }; Returns: boolean }
      claim_push_delivery: {
        Args: { _id: string }
        Returns: {
          activity_id: string
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          retry_at: string
          sent_token_ids: string[]
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "push_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      content_visible: {
        Args: { _author: string; _id: string; _type: string }
        Returns: boolean
      }
      due_reminders: {
        Args: { _now?: string }
        Returns: {
          dedupe_key: string
          event_id: string
          type: string
          user_id: string
        }[]
      }
      event_id_for_date_option: {
        Args: { _option_id: string }
        Returns: string
      }
      event_id_for_time_option: {
        Args: { _option_id: string }
        Returns: string
      }
      event_id_for_what_option: {
        Args: { _option_id: string }
        Returns: string
      }
      extend_plan_series: { Args: { _series_id: string }; Returns: number }
      friend_busy_days: {
        Args: { _friend_ids: string[]; _from: string; _to: string }
        Returns: {
          day: string
          user_id: string
        }[]
      }
      friend_busy_hours: {
        Args: { _friend_ids: string[]; _from: string; _to: string }
        Returns: {
          day: string
          end_time: string
          start_time: string
          user_id: string
        }[]
      }
      generate_due_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_comment_votes: {
        Args: Record<PropertyKey, never>
        Returns: {
          comment_id: string
          user_id: string
        }[]
      }
      get_feedback_votes: {
        Args: Record<PropertyKey, never>
        Returns: {
          feedback_id: string
          user_id: string
          vote_type: string
        }[]
      }
      get_invite_details: {
        Args: { _token: string }
        Returns: {
          cover_image: string
          date_confirmed: boolean
          emoji: string
          event_date: string
          event_end_date: string
          event_end_time: string
          event_id: string
          event_time: string
          going_count: number
          inviter_avatar: string
          inviter_display_name: string
          inviter_id: string
          inviter_username: string
          location: string
          title: string
        }[]
      }
      get_invite_info: {
        Args: { _token: string }
        Returns: {
          cover_image: string
          emoji: string
          event_date: string
          event_end_date: string
          event_end_time: string
          event_id: string
          event_time: string
          inviter_avatar: string
          inviter_display_name: string
          inviter_id: string
          inviter_username: string
          location: string
          title: string
        }[]
      }
      get_invite_polls: {
        Args: { _guest_key?: string; _token: string }
        Returns: Json
      }
      get_my_bucket_lists: {
        Args: Record<PropertyKey, never>
        Returns: {
          done_count: number
          group_id: string
          id: string
          other_user_id: string
          total_count: number
          type: string
        }[]
      }
      get_or_create_friend_bucket_list: {
        Args: { _other_user: string }
        Returns: string
      }
      get_or_create_group_bucket_list: {
        Args: { _group_id: string }
        Returns: string
      }
      get_public_user_stats: {
        Args: { _user_id: string }
        Returns: {
          events_attended: number
          friends_count: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_accepted_group_member: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_bucket_list_member: {
        Args: { _bucket_list_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_admin: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_co_admin: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_creator: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_participant: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_group_admin: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_group_creator: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_group_member: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      join_event_via_invite: {
        Args: { _status?: string; _token: string }
        Returns: string
      }
      my_poll_missing: {
        Args: { _event_ids: string[] }
        Returns: {
          event_id: string
          missing: string[]
        }[]
      }
      my_unavailable: {
        Args: { _from: string; _to: string }
        Returns: {
          day: string
          end_time: string
          first_day: string
          id: string
          label: string
          repeat: string
          repeat_until: string
          start_time: string
        }[]
      }
      nudge_plan_guests: {
        Args: { _event_id: string; _user_ids?: string[] }
        Returns: {
          nudged_user_id: string
        }[]
      }
      open_series_votes: { Args: { _series_id?: string }; Returns: number }
      plan_link_guest_votes: {
        Args: { _event_id: string }
        Returns: {
          kind: string
          option_id: string
          votes: number
        }[]
      }
      plan_link_guests: {
        Args: { _event_id: string }
        Returns: {
          id: string
          name: string
          status: string
        }[]
      }
      plan_poll_open: { Args: { _event_id: string }; Returns: boolean }
      plan_poll_progress: { Args: { _event_id: string }; Returns: Json }
      plan_poll_votes: {
        Args: { _event_id: string }
        Returns: {
          kind: string
          option_id: string
          votes: number
        }[]
      }
      plan_polls_closed: { Args: { _event_id: string }; Returns: boolean }
      poll_option_votes: {
        Args: { _event_id: string }
        Returns: {
          kind: string
          option_id: string
          votes: number
        }[]
      }
      poll_questions: { Args: { _event_id: string }; Returns: string[] }
      poll_voter_states: {
        Args: { _event_id: string }
        Returns: {
          guest_id: string
          missing: string[]
          nopick: string[]
          user_id: string
        }[]
      }
      profile_related: { Args: { _other: string }; Returns: boolean }
      purge_account_data: { Args: { _user_id: string }; Returns: undefined }
      recently_nudged_guests: {
        Args: { _event_id: string }
        Returns: {
          nudged_user_id: string
        }[]
      }
      remove_plan_link_guest: { Args: { _guest_id: string }; Returns: boolean }
      remove_poll_option: {
        Args: { _kind: string; _option_id: string }
        Returns: boolean
      }
      repeat_days: {
        Args: {
          _from: string
          _repeat: string
          _start: string
          _to: string
          _until: string
        }
        Returns: string[]
      }
      reply_to_invite_as_guest: {
        Args: {
          _guest_key?: string
          _name: string
          _status: string
          _token: string
        }
        Returns: string
      }
      review_user_report: {
        Args: { _action: string; _report_id: string }
        Returns: undefined
      }
      search_profiles: {
        Args: { _query: string }
        Returns: {
          avatar_url: string
          bio: string
          display_name: string
          user_id: string
          username: string
        }[]
      }
      send_invite_poll_answers: {
        Args: {
          _answered?: string[]
          _date_ids?: string[]
          _guest_key?: string
          _name: string
          _new_options?: Json
          _time_ids?: string[]
          _token: string
          _what_ids?: string[]
        }
        Returns: string
      }
      send_invite_poll_votes: {
        Args: {
          _date_ids?: string[]
          _guest_key?: string
          _name: string
          _new_options?: Json
          _time_ids?: string[]
          _token: string
          _what_ids?: string[]
        }
        Returns: string
      }
      send_poll_answers: {
        Args: {
          _answered?: string[]
          _date_ids?: string[]
          _event_id: string
          _time_ids?: string[]
          _what_ids?: string[]
        }
        Returns: boolean
      }
      send_poll_votes: {
        Args: {
          _date_ids?: string[]
          _event_id: string
          _time_ids?: string[]
          _what_ids?: string[]
        }
        Returns: boolean
      }
      set_plan_from_poll: {
        Args: {
          _date_option_id?: string
          _event_id: string
          _time_option_id?: string
          _what_option_id?: string
        }
        Returns: Json
      }
      shared_calendar_plans: {
        Args: { _friend_id: string; _from: string; _to: string }
        Returns: {
          emoji: string
          end_time: string
          event_id: string
          first_day: string
          last_day: string
          start_time: string
          title: string
        }[]
      }
      stop_plan_series: { Args: { _event_id: string }; Returns: number }
      vote_on_invite_as_guest: {
        Args: {
          _date_ids?: string[]
          _guest_key?: string
          _name: string
          _time_ids?: string[]
          _token: string
          _what_ids?: string[]
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
