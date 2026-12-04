import { ValidationError } from '../errors/index.js';
import { MessageRole } from './enums.js';
import { ChatMessage } from './types.js';

const VALID_ROLES: ReadonlySet<MessageRole> = new Set(['system', 'user', 'assistant']);

/**
 * Client-side validation mirroring the backend's own request checks
 * (`aierrors.ErrMissingMessages`/`ErrInvalidRole`/`ErrMissingContent` in
 * `backend/internal/modules/ai/errors/errors.go`) so malformed chat
 * requests fail fast, before a network round-trip. The backend remains the
 * final authority and re-validates independently.
 */
export function validateChatMessages(messages: ChatMessage[]): void {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new ValidationError('"messages" is required and must contain at least one message.');
  }
  for (const message of messages) {
    if (!VALID_ROLES.has(message.role)) {
      throw new ValidationError(`Invalid message role "${message.role}"; must be "system", "user", or "assistant".`);
    }
    if (typeof message.content !== 'string' || message.content.length === 0) {
      throw new ValidationError('Message content cannot be empty.');
    }
  }
}
