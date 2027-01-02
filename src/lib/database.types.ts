// Generated from the connected Beyond Vigintillion Supabase project.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      bv_ack_sync_events: {
        Args: { p_device_id: string; p_event_seq: string };
        Returns: Json;
      };
      bv_enqueue_command: {
        Args: {
          p_command_id: string;
          p_command_type: string;
          p_device_id: string;
          p_payload: Json;
          p_schema_version: number;
        };
        Returns: Json;
      };
      bv_pull_sync_events: {
        Args: {
          p_after_event_seq?: string;
          p_device_id: string;
          p_limit?: number;
        };
        Returns: Json;
      };
      bv_register_device: {
        Args: {
          p_client_version?: string;
          p_device_id: string;
          p_device_name?: string;
          p_platform?: string;
        };
        Returns: Json;
      };
      bv_get_player_profile: {
        Args: Record<never, never>;
        Returns: Json;
      };
      bv_upsert_player_profile: {
        Args: {
          p_revision_id: string;
          p_expected_revision: number;
          p_snapshot: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
