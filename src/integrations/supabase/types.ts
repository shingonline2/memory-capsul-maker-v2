export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      chapters: {
        Row: {
          cover_url: string | null;
          created_at: string;
          id: string;
          mode: string;
          owner_id: string;
          resource_ids: string[];
          spec_json: Json;
          title: string;
          trip_id: string;
        };
        Insert: {
          cover_url?: string | null;
          created_at?: string;
          id?: string;
          mode?: string;
          owner_id: string;
          resource_ids: string[];
          spec_json: Json;
          title: string;
          trip_id: string;
        };
        Update: {
          cover_url?: string | null;
          created_at?: string;
          id?: string;
          mode?: string;
          owner_id?: string;
          resource_ids?: string[];
          spec_json?: Json;
          title?: string;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapters_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_steps: {
        Row: {
          date: string;
          steps: number;
          trip_id: string;
        };
        Insert: {
          date: string;
          steps: number;
          trip_id: string;
        };
        Update: {
          date?: string;
          steps?: number;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "daily_steps_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      geocode_cache: {
        Row: {
          fetched_at: string;
          lat_round: number;
          lng_round: number;
          payload: Json;
        };
        Insert: {
          fetched_at?: string;
          lat_round: number;
          lng_round: number;
          payload: Json;
        };
        Update: {
          fetched_at?: string;
          lat_round?: number;
          lng_round?: number;
          payload?: Json;
        };
        Relationships: [];
      };
      places_cache: {
        Row: {
          cached_at: string;
          display_name: string;
          lat: number;
          lng: number;
          query: string;
        };
        Insert: {
          cached_at?: string;
          display_name: string;
          lat: number;
          lng: number;
          query: string;
        };
        Update: {
          cached_at?: string;
          display_name?: string;
          lat?: number;
          lng?: number;
          query?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          ui_language: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          ui_language?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          ui_language?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      resource_enrichments: {
        Row: {
          city: string | null;
          generated_at: string;
          mood: string | null;
          ocr_text: string | null;
          people: string[];
          people_actions: Json | null;
          place_name: string | null;
          resource_id: string;
          summary: string | null;
          tags: string[];
          title: string | null;
          weather_json: Json | null;
        };
        Insert: {
          city?: string | null;
          generated_at?: string;
          mood?: string | null;
          ocr_text?: string | null;
          people?: string[];
          people_actions?: Json | null;
          place_name?: string | null;
          resource_id: string;
          summary?: string | null;
          tags?: string[];
          title?: string | null;
          weather_json?: Json | null;
        };
        Update: {
          city?: string | null;
          generated_at?: string;
          mood?: string | null;
          ocr_text?: string | null;
          people?: string[];
          people_actions?: Json | null;
          place_name?: string | null;
          resource_id?: string;
          summary?: string | null;
          tags?: string[];
          title?: string | null;
          weather_json?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "resource_enrichments_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: true;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
        ];
      };
      resources: {
        Row: {
          captured_at: string;
          created_at: string;
          device_tz: string;
          duration_ms: number | null;
          enriched_at: string | null;
          enrichment_attempts: number;
          enrichment_error: string | null;
          enrichment_status: Database["public"]["Enums"]["enrichment_status"];
          face_boxes_json: Json | null;
          id: string;
          kind: Database["public"]["Enums"]["resource_kind"];
          lat: number | null;
          lng: number | null;
          owner_id: string;
          raw_text: string | null;
          storage_path: string | null;
          sub_type: Database["public"]["Enums"]["resource_sub_type"] | null;
          tagged_member_ids: string[];
          trip_id: string;
        };
        Insert: {
          captured_at: string;
          created_at?: string;
          device_tz: string;
          duration_ms?: number | null;
          enriched_at?: string | null;
          enrichment_attempts?: number;
          enrichment_error?: string | null;
          enrichment_status?: Database["public"]["Enums"]["enrichment_status"];
          face_boxes_json?: Json | null;
          id?: string;
          kind: Database["public"]["Enums"]["resource_kind"];
          lat?: number | null;
          lng?: number | null;
          owner_id: string;
          raw_text?: string | null;
          storage_path?: string | null;
          sub_type?: Database["public"]["Enums"]["resource_sub_type"] | null;
          tagged_member_ids?: string[];
          trip_id: string;
        };
        Update: {
          captured_at?: string;
          created_at?: string;
          device_tz?: string;
          duration_ms?: number | null;
          enriched_at?: string | null;
          enrichment_attempts?: number;
          enrichment_error?: string | null;
          enrichment_status?: Database["public"]["Enums"]["enrichment_status"];
          face_boxes_json?: Json | null;
          id?: string;
          kind?: Database["public"]["Enums"]["resource_kind"];
          lat?: number | null;
          lng?: number | null;
          owner_id?: string;
          raw_text?: string | null;
          storage_path?: string | null;
          sub_type?: Database["public"]["Enums"]["resource_sub_type"] | null;
          tagged_member_ids?: string[];
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resources_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_members: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          relationship: string | null;
          trip_id: string;
        };
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          id?: string;
          relationship?: string | null;
          trip_id: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          relationship?: string | null;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_members_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trips: {
        Row: {
          cities: string[];
          cover_url: string | null;
          created_at: string;
          default_language: string;
          end_date: string;
          id: string;
          owner_id: string;
          start_date: string;
          title: string;
        };
        Insert: {
          cities?: string[];
          cover_url?: string | null;
          created_at?: string;
          default_language?: string;
          end_date: string;
          id?: string;
          owner_id: string;
          start_date: string;
          title: string;
        };
        Update: {
          cities?: string[];
          cover_url?: string | null;
          created_at?: string;
          default_language?: string;
          end_date?: string;
          id?: string;
          owner_id?: string;
          start_date?: string;
          title?: string;
        };
        Relationships: [];
      };
      weather_cache: {
        Row: {
          date: string;
          fetched_at: string;
          lat_round: number;
          lng_round: number;
          payload: Json;
        };
        Insert: {
          date: string;
          fetched_at?: string;
          lat_round: number;
          lng_round: number;
          payload: Json;
        };
        Update: {
          date?: string;
          fetched_at?: string;
          lat_round?: number;
          lng_round?: number;
          payload?: Json;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      enrichment_status: "pending" | "succeeded" | "failed";
      resource_kind: "photo" | "voice" | "text";
      resource_sub_type: "photo" | "receipt" | "ticket" | "screenshot";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      enrichment_status: ["pending", "succeeded", "failed"],
      resource_kind: ["photo", "voice", "text"],
      resource_sub_type: ["photo", "receipt", "ticket", "screenshot"],
    },
  },
} as const;
