
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity": {
                  Row: {
                    "action": string,"actor": string,"business_id": string,"created_at": string,"detail": NonNullable<Json>,"id": number,"record_id": string,"record_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor": string,"business_id": string,"created_at": string,"detail"?: NonNullable<Json>,"id"?: never,"record_id": string,"record_type": string
                  }
                  Update: {
                    "action"?: string,"actor"?: string,"business_id"?: string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: never,"record_id"?: string,"record_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    }
                  ]
                },"appointment": {
                  Row: {
                    "business_id": string,"changes": number,"created_at": string,"ends_at": string,"id": string,"label": string | null,"lead_id": string | null,"starts_at": string,"status": string,"team_member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"changes"?: number,"created_at"?: string,"ends_at": string,"id"?: string,"label"?: string | null,"lead_id"?: string | null,"starts_at": string,"status"?: string,"team_member_id": string
                  }
                  Update: {
                    "business_id"?: string,"changes"?: number,"created_at"?: string,"ends_at"?: string,"id"?: string,"label"?: string | null,"lead_id"?: string | null,"starts_at"?: string,"status"?: string,"team_member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "lead"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_team_member_id_fkey"
      columns: ["team_member_id"]
isOneToOne: false
      referencedRelation: "team_member"
      referencedColumns: ["id"]
    }
                  ]
                },"business": {
                  Row: {
                    "clock_ahead": string,"clock_ahead_seconds": number | null,"closed_on": (string)[],"created_at": string,"form_id": string,"hours": NonNullable<Json>,"id": string,"name": string,"owner_id": string,"phone": string,"review_code": string,"review_url": string | null,"services": (string)[],"time_zone": string,"visit_length": string,"visit_notice": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clock_ahead"?: string,"clock_ahead_seconds"?: never,"closed_on"?: (string)[],"created_at"?: string,"form_id"?: string,"hours"?: NonNullable<Json>,"id"?: string,"name": string,"owner_id": string,"phone": string,"review_code"?: string,"review_url"?: string | null,"services": (string)[],"time_zone": string,"visit_length"?: string,"visit_notice"?: string
                  }
                  Update: {
                    "clock_ahead"?: string,"clock_ahead_seconds"?: never,"closed_on"?: (string)[],"created_at"?: string,"form_id"?: string,"hours"?: NonNullable<Json>,"id"?: string,"name"?: string,"owner_id"?: string,"phone"?: string,"review_code"?: string,"review_url"?: string | null,"services"?: (string)[],"time_zone"?: string,"visit_length"?: string,"visit_notice"?: string
                  }
                  Relationships: [
                    
                  ]
                },"customer": {
                  Row: {
                    "address": string | null,"business_id": string,"created_at": string,"email": string | null,"email_consent": boolean,"id": string,"name": string,"opted_out_at": string | null,"phone": string,"whatsapp_consent": boolean,"channel_for": string | null
                  }
                  ComputedFields: "channel_for"
                  Insert: {
                    "address"?: string | null,"business_id": string,"created_at"?: string,"email"?: string | null,"email_consent"?: boolean,"id"?: string,"name": string,"opted_out_at"?: string | null,"phone": string,"whatsapp_consent"?: boolean
                  }
                  Update: {
                    "address"?: string | null,"business_id"?: string,"created_at"?: string,"email"?: string | null,"email_consent"?: boolean,"id"?: string,"name"?: string,"opted_out_at"?: string | null,"phone"?: string,"whatsapp_consent"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    }
                  ]
                },"lead": {
                  Row: {
                    "assigned_to": string | null,"booking_token": string,"business_id": string,"created_at": string,"customer_id": string,"enquiries": number,"first_reply_at": string | null,"follow_ups_stopped": string | null,"id": string,"job_done_at": string | null,"last_enquiry_at": string,"needs_reply_since": string | null,"next_action": string | null,"next_action_on": string | null,"service": string,"source": string,"status": string,"urgency": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"booking_token"?: string,"business_id": string,"created_at"?: string,"customer_id": string,"enquiries"?: number,"first_reply_at"?: string | null,"follow_ups_stopped"?: string | null,"id"?: string,"job_done_at"?: string | null,"last_enquiry_at"?: string,"needs_reply_since"?: string | null,"next_action"?: string | null,"next_action_on"?: string | null,"service": string,"source": string,"status"?: string,"urgency": string
                  }
                  Update: {
                    "assigned_to"?: string | null,"booking_token"?: string,"business_id"?: string,"created_at"?: string,"customer_id"?: string,"enquiries"?: number,"first_reply_at"?: string | null,"follow_ups_stopped"?: string | null,"id"?: string,"job_done_at"?: string | null,"last_enquiry_at"?: string,"needs_reply_since"?: string | null,"next_action"?: string | null,"next_action_on"?: string | null,"service"?: string,"source"?: string,"status"?: string,"urgency"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_business_id_assigned_to_fkey"
      columns: ["business_id","assigned_to"]
isOneToOne: false
      referencedRelation: "team_member"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "lead_business_id_customer_id_fkey"
      columns: ["business_id","customer_id"]
isOneToOne: false
      referencedRelation: "customer"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "lead_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    }
                  ]
                },"message": {
                  Row: {
                    "attempts": number,"body": string,"business_id": string,"channel": string,"claimed_until": string | null,"delivery_status": string,"details": NonNullable<Json>,"direction": string,"due_at": string | null,"external_id": string | null,"failure": string | null,"id": string,"lead_id": string,"send_key": string | null,"sent_at": string | null,"step": string | null,"stop_reason": string | null,"submission_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"body"?: string,"business_id": string,"channel": string,"claimed_until"?: string | null,"delivery_status"?: string,"details"?: NonNullable<Json>,"direction": string,"due_at"?: string | null,"external_id"?: string | null,"failure"?: string | null,"id"?: string,"lead_id": string,"send_key"?: string | null,"sent_at"?: string | null,"step"?: string | null,"stop_reason"?: string | null,"submission_id"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"body"?: string,"business_id"?: string,"channel"?: string,"claimed_until"?: string | null,"delivery_status"?: string,"details"?: NonNullable<Json>,"direction"?: string,"due_at"?: string | null,"external_id"?: string | null,"failure"?: string | null,"id"?: string,"lead_id"?: string,"send_key"?: string | null,"sent_at"?: string | null,"step"?: string | null,"stop_reason"?: string | null,"submission_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "message_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "message_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "lead"
      referencedColumns: ["id"]
    }
                  ]
                },"recent_use": {
                  Row: {
                    "client": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client": string,"created_at"?: string
                  }
                  Update: {
                    "client"?: string,"created_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"review_request": {
                  Row: {
                    "business_id": string,"created_at": string,"google_at": string | null,"help_at": string | null,"id": string,"lead_id": string,"opened_at": string | null,"skipped": string | null,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at": string,"google_at"?: string | null,"help_at"?: string | null,"id"?: string,"lead_id": string,"opened_at"?: string | null,"skipped"?: string | null,"token"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"google_at"?: string | null,"help_at"?: string | null,"id"?: string,"lead_id"?: string,"opened_at"?: string | null,"skipped"?: string | null,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_request_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_request_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: true
      referencedRelation: "lead"
      referencedColumns: ["id"]
    }
                  ]
                },"review_scan": {
                  Row: {
                    "business_id": string,"created_at": string,"google": boolean,"id": number,"place": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at": string,"google": boolean,"id"?: never,"place": string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"google"?: boolean,"id"?: never,"place"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_scan_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    }
                  ]
                },"simulated_delivery": {
                  Row: {
                    "body": string,"business_id": string,"channel": string,"lead_id": string,"received_at": string,"recipient": string,"send_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"business_id": string,"channel": string,"lead_id": string,"received_at": string,"recipient": string,"send_key": string
                  }
                  Update: {
                    "body"?: string,"business_id"?: string,"channel"?: string,"lead_id"?: string,"received_at"?: string,"recipient"?: string,"send_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "simulated_delivery_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "simulated_delivery_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "lead"
      referencedColumns: ["id"]
    }
                  ]
                },"team_member": {
                  Row: {
                    "business_id": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"id"?: string,"name": string
                  }
                  Update: {
                    "business_id"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_member_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "business"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "allow_use":
{ Args: { "p_client": string,"p_limit": number }; Returns: boolean
                           },
"book_visit":
{ Args: { "p_actor": string,"p_from"?: string,"p_lead": string,"p_start": string }; Returns: string
                           },
"business_now":
{ Args: { "p_business": string }; Returns: string
                           },
"cancel_visit":
{ Args: { "p_actor": string,"p_lead": string,"p_start": string }; Returns: string
                           },
"channel_for":
{ Args: { "c": Omit<Database["public"]['Tables']["customer"]['Row'], Database["public"]['Tables']["customer"]['ComputedFields']> }; Returns: string
                           },
"claim_due_messages":
{ Args: { "p_business"?: string,"p_limit"?: number }; Returns: {
              "at": string,"attempt": number,"body": string,"business_id": string,"channel": string,"id": string,"lead_id": string,"link": string,"recipient": string,"send_key": string,"step": string,"time_zone": string
            }[]
                           },
"clear_old_demos":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"enquiry_text":
{ Args: { "b": Omit<Database["public"]['Tables']["business"]['Row'], Database["public"]['Tables']["business"]['ComputedFields']>,"c": Omit<Database["public"]['Tables']["customer"]['Row'], Database["public"]['Tables']["customer"]['ComputedFields']>,"l": Omit<Database["public"]['Tables']["lead"]['Row'], Database["public"]['Tables']["lead"]['ComputedFields']>,"p_step": string }; Returns: string
                           },
"finish_job":
{ Args: { "p_lead": string }; Returns: string
                           },
"finish_message":
{ Args: { "p_body"?: string,"p_external_id"?: string,"p_failure"?: string,"p_id": string,"p_sent": boolean }; Returns: undefined
                           },
"free_times":
{ Args: { "p_business": string,"p_days"?: number }; Returns: {
              "free": (string)[],"starts_at": string
            }[]
                           },
"mark_answered":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"message_text":
{ Args: { "b": Omit<Database["public"]['Tables']["business"]['Row'], Database["public"]['Tables']["business"]['ComputedFields']>,"c": Omit<Database["public"]['Tables']["customer"]['Row'], Database["public"]['Tables']["customer"]['ComputedFields']>,"l": Omit<Database["public"]['Tables']["lead"]['Row'], Database["public"]['Tables']["lead"]['ComputedFields']>,"p_step": string }; Returns: string
                           },
"next_open":
{ Args: { "b": Omit<Database["public"]['Tables']["business"]['Row'], Database["public"]['Tables']["business"]['ComputedFields']>,"p_at": string }; Returns: string
                           },
"opt_out_customer":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"own_lead":
{ Args: { "p_lead": string }; Returns: {
              "assigned_to": string | null,
"booking_token": string,
"business_id": string,
"created_at": string,
"customer_id": string,
"enquiries": number,
"first_reply_at": string | null,
"follow_ups_stopped": string | null,
"id": string,
"job_done_at": string | null,
"last_enquiry_at": string,
"needs_reply_since": string | null,
"next_action": string | null,
"next_action_on": string | null,
"service": string,
"source": string,
"status": string,
"urgency": string
            }
                          SetofOptions: {
        from: "*"
        to: "lead"
        isOneToOne: true
        isSetofReturn: false
      } },
"plan_visit_message":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"receive_enquiry":
{ Args: { "p_address"?: string,"p_day_limit"?: number,"p_email"?: string,"p_email_consent"?: boolean,"p_form": string,"p_name": string,"p_note"?: string,"p_phone": string,"p_service": string,"p_source": string,"p_submission": string,"p_urgency": string,"p_whatsapp_consent"?: boolean }; Returns: {
              "lead_id": string,"outcome": string
            }[]
                           },
"receive_help":
{ Args: { "p_body": string,"p_submission": string,"p_token": string }; Returns: string
                           },
"receive_reply":
{ Args: { "p_body": string,"p_business": string,"p_channel": string,"p_external_id": string,"p_from": string }; Returns: string
                           },
"record_job_done":
{ Args: { "p_actor": string,"p_lead": string }; Returns: string
                           },
"record_opt_out":
{ Args: { "p_actor": string,"p_customer": string,"p_lead": string }; Returns: undefined
                           },
"record_review_open":
{ Args: { "p_token": string,"p_what": string }; Returns: undefined
                           },
"record_scan":
{ Args: { "p_code": string,"p_google": boolean,"p_place": string }; Returns: boolean
                           },
"reopen_job":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"retry_message":
{ Args: { "p_message": string }; Returns: boolean
                           },
"schedule_follow_up":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"schedule_message":
{ Args: { "p_due": string,"p_key": string,"p_lead": string,"p_step": string }; Returns: undefined
                           },
"seed_leads":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"seed_messages":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"seed_visits":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"short_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"skip_ahead":
{ Args: { "p_lead": string }; Returns: boolean
                           },
"skip_past_visit":
{ Args: { "p_lead": string }; Returns: boolean
                           },
"start_demo":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"stop_follow_ups":
{ Args: { "p_lead": string,"p_reason": string }; Returns: undefined
                           },
"stop_messages":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"stop_review":
{ Args: { "p_lead": string }; Returns: undefined
                           },
"use_detail":
{ Args: { "p_field": string,"p_message": string }; Returns: undefined
                           },
"usual_closed_days":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
