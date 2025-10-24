import { supabase } from '../db';

export const logAuditEvent = async (
  usuarioId: string,
  accion: string,
  tabla: string,
  registroId: string,
  detalles: any
) => {
  try {
    await supabase.from('auditoria').insert({
      usuario_id: usuarioId,
      accion,
      tabla,
      registro_id: registroId,
      detalles
    });
  } catch (error) {
    console.error('Error al registrar auditoría:', error);
  }
};
