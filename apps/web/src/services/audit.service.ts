import { supabase } from '../lib/supabase'

type AuditOutcome = 'success' | 'created' | 'updated' | 'deleted' | 'received' | 'requested'

export class AuditService {
  static async record(input: {
    action: string
    entityType: string
    entityId?: string
    outcome?: AuditOutcome
    metadata?: Record<string, unknown>
  }) {
    try {
      const { error } = await supabase.functions.invoke('record-audit', {
        body: {
          action: input.action,
          entity_type: input.entityType,
          entity_id: input.entityId,
          outcome: input.outcome || 'success',
          metadata: input.metadata || {}
        }
      })
      if (error) throw error
    } catch {
      // Audit failure must not block the user flow.
    }
  }
}
