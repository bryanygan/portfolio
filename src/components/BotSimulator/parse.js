// The longest message the API takes.
export const MAX_LENGTH = 2048;

// Splits `/add_email email:a@b.co pool:main` into a command and its options. A
// value in quotes can have spaces, and anything without a slash is a message.
export function parseCommand(text) {
  const message = text.trim();
  if (!message.startsWith('/')) return { command: message, params: {} };
  const [command] = message.split(/\s/, 1);
  const params = {};
  for (const [, key, quoted, plain] of message.slice(command.length).matchAll(/(\w+):(?:"([^"]*)"|(\S+))/g)) params[key] = quoted ?? plain;
  return { command, params };
}
