import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Faltan las credenciales de Supabase en las variables de entorno');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Tipos de la base de datos
export interface Usuario {
  id: string;
  username: string;
  password: string;
  rol: 'administrador' | 'regente' | 'auxiliar';
  nombre: string;
  email: string;
  activo: boolean;
  created_at: string;
}

export interface Bodega {
  id: string;
  nombre: string;
  ubicacion: string;
  capacidad: number;
  activa: boolean;
  created_at: string;
}

export interface Medicamento {
  id: string;
  nombre: string;
  principio_activo: string;
  concentracion: string;
  forma_farmaceutica: string;
  lote: string;
  fecha_vencimiento: string;
  cantidad: number;
  bodega_id: string;
  control_especial: boolean;
  created_at: string;
}

export interface Movimiento {
  id: string;
  tipo: 'entrada' | 'salida';
  medicamento_id: string;
  bodega_origen_id?: string;
  bodega_destino_id?: string;
  cantidad: number;
  usuario_id: string;
  observaciones?: string;
  created_at: string;
}

export interface Auditoria {
  id: string;
  usuario_id: string;
  accion: string;
  tabla: string;
  registro_id: string;
  detalles: any;
  created_at: string;
}
