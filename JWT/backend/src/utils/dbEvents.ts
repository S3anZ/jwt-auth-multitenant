import { EventEmitter } from 'events';

export interface DbMutationPayload {
  tableName: string;
  action: 'insert' | 'update' | 'delete';
  timestamp: string;
  organization?: string;
  userId?: string;
}

class DbEventEmitter extends EventEmitter {}

export const dbEvents = new DbEventEmitter();
dbEvents.setMaxListeners(100);

export function notifyDbMutation(
  tableName: string,
  action: 'insert' | 'update' | 'delete' = 'insert',
  organization?: string,
  userId?: string
) {
  const payload: DbMutationPayload = {
    tableName,
    action,
    timestamp: new Date().toISOString(),
    organization,
    userId,
  };
  dbEvents.emit('mutation', payload);
}
