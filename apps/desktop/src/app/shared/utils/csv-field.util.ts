export function quoteCsvField(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}
