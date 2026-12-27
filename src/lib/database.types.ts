export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      administradores: {
        Row: {
          creado_en: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          user_id: string
        }
        Update: {
          creado_en?: string
          user_id?: string
        }
        Relationships: []
      }
      clientes: {
        Row: {
          actualizado_en: string
          creado_en: string
          direccion: string | null
          email: string | null
          id: number
          nombre: string
          notas: string | null
          ruc_ci: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          creado_en?: string
          direccion?: string | null
          email?: string | null
          id?: never
          nombre: string
          notas?: string | null
          ruc_ci?: string | null
          telefono?: string | null
        }
        Update: {
          actualizado_en?: string
          creado_en?: string
          direccion?: string | null
          email?: string | null
          id?: never
          nombre?: string
          notas?: string | null
          ruc_ci?: string | null
          telefono?: string | null
        }
        Relationships: []
      }
      configuracion: {
        Row: {
          actualizado_en: string
          direccion: string | null
          id: boolean
          instagram: string | null
          lema: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          direccion?: string | null
          id?: boolean
          instagram?: string | null
          lema?: string | null
          whatsapp?: string | null
        }
        Update: {
          actualizado_en?: string
          direccion?: string | null
          id?: boolean
          instagram?: string | null
          lema?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      marcas: {
        Row: {
          actualizado_en: string
          creado_en: string
          id: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          creado_en?: string
          id?: never
          nombre: string
        }
        Update: {
          actualizado_en?: string
          creado_en?: string
          id?: never
          nombre?: string
        }
        Relationships: []
      }
      producto_tonos: {
        Row: {
          actualizado_en: string
          creado_en: string
          id: number
          nombre: string
          orden: number
          producto_id: number
          stock: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          creado_en?: string
          id?: never
          nombre: string
          orden?: number
          producto_id: number
          stock?: number
        }
        Update: {
          actualizado_en?: string
          creado_en?: string
          id?: never
          nombre?: string
          orden?: number
          producto_id?: number
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "producto_tonos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      productos: {
        Row: {
          actualizado_en: string
          categoria: string | null
          creado_en: string
          descripcion: string | null
          foto_path: string | null
          id: number
          marca_id: number
          margen_mayorista: number | null
          margen_minorista: number | null
          margen_minorista_pct: number | null
          nombre: string
          precio_compra: number
          precio_mayorista: number
          precio_minorista: number
          stock: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          categoria?: string | null
          creado_en?: string
          descripcion?: string | null
          foto_path?: string | null
          id?: never
          marca_id: number
          margen_mayorista?: never
          margen_minorista?: never
          margen_minorista_pct?: never
          nombre: string
          precio_compra: number
          precio_mayorista: number
          precio_minorista: number
          stock?: number
        }
        Update: {
          actualizado_en?: string
          categoria?: string | null
          creado_en?: string
          descripcion?: string | null
          foto_path?: string | null
          id?: never
          marca_id?: number
          margen_mayorista?: never
          margen_minorista?: never
          margen_minorista_pct?: never
          nombre?: string
          precio_compra?: number
          precio_mayorista?: number
          precio_minorista?: number
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "productos_marca_id_fkey"
            columns: ["marca_id"]
            isOneToOne: false
            referencedRelation: "marcas"
            referencedColumns: ["id"]
          },
        ]
      }
      venta_items: {
        Row: {
          cantidad: number
          costo_unitario: number
          descripcion: string
          id: number
          precio_unitario: number
          producto_id: number | null
          stock_descontado: number
          subtotal: number | null
          tono_id: number | null
          venta_id: number
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo_unitario?: number
          descripcion: string
          id?: never
          precio_unitario: number
          producto_id?: number | null
          stock_descontado?: number
          subtotal?: never
          tono_id?: number | null
          venta_id: number
        }
        Update: {
          cantidad?: number
          costo_unitario?: number
          descripcion?: string
          id?: never
          precio_unitario?: number
          producto_id?: number | null
          stock_descontado?: number
          subtotal?: never
          tono_id?: number | null
          venta_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "venta_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_items_tono_id_fkey"
            columns: ["tono_id"]
            isOneToOne: false
            referencedRelation: "producto_tonos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_items_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas: {
        Row: {
          anulada_en: string | null
          cliente_id: number | null
          cliente_nombre: string | null
          cliente_ruc_ci: string | null
          con_envio: boolean
          costo_envio: number
          creado_en: string
          creado_por: string | null
          descuento: number
          direccion_envio: string | null
          estado: string
          id: number
          metodo_pago: string
          notas: string | null
          subtotal: number
          tipo_precio: string
          total: number
        }
        ComputedFields: never
        Insert: {
          anulada_en?: string | null
          cliente_id?: number | null
          cliente_nombre?: string | null
          cliente_ruc_ci?: string | null
          con_envio?: boolean
          costo_envio?: number
          creado_en?: string
          creado_por?: string | null
          descuento?: number
          direccion_envio?: string | null
          estado?: string
          id?: never
          metodo_pago: string
          notas?: string | null
          subtotal: number
          tipo_precio: string
          total: number
        }
        Update: {
          anulada_en?: string | null
          cliente_id?: number | null
          cliente_nombre?: string | null
          cliente_ruc_ci?: string | null
          con_envio?: boolean
          costo_envio?: number
          creado_en?: string
          creado_por?: string | null
          descuento?: number
          direccion_envio?: string | null
          estado?: string
          id?: never
          metodo_pago?: string
          notas?: string | null
          subtotal?: number
          tipo_precio?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "ventas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas_anteriores: {
        Row: {
          costo: number
          creado_en: string
          descripcion: string
          id: number
          vendido: number
          ventas: number
        }
        ComputedFields: never
        Insert: {
          costo: number
          creado_en?: string
          descripcion: string
          id?: never
          vendido: number
          ventas: number
        }
        Update: {
          costo?: number
          creado_en?: string
          descripcion?: string
          id?: never
          vendido?: number
          ventas?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      anular_venta: { Args: { p_venta_id: number }; Returns: undefined }
      registrar_venta: {
        Args: {
          p_cliente_id?: number
          p_cliente_nombre?: string
          p_cliente_ruc_ci?: string
          p_con_envio?: boolean
          p_costo_envio?: number
          p_descuento?: number
          p_direccion_envio?: string
          p_items: Json
          p_metodo_pago: string
          p_notas?: string
          p_tipo_precio: string
        }
        Returns: number
      }
      reporte_ventas: {
        Args: {
          p_categoria?: string
          p_desde?: string
          p_entrega?: string
          p_hasta?: string
          p_marca_id?: number
          p_metodo_pago?: string
          p_tipo_precio?: string
        }
        Returns: Json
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
    Enums: {},
  },
} as const
