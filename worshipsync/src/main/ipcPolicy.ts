export type RendererRole = 'operator' | 'output'

export function canInvoke(role: RendererRole | null, allowedRoles: readonly RendererRole[], isMainFrame: boolean): boolean {
  return role !== null && allowedRoles.includes(role) && isMainFrame
}

export function payloadSize(args: unknown[]): number {
  try { return Buffer.byteLength(JSON.stringify(args), 'utf8') } catch { return Number.POSITIVE_INFINITY }
}
