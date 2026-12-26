export interface PackProgress {
  total: number
  completed: number
  paid?: boolean
}

export const MAX_PACK_SIZE = 100

/** A slot sets the number of delivered videos; clicking the last delivered slot undoes one. */
export function clickPackSlot(pack: PackProgress, slot: number): PackProgress {
  if (!Number.isInteger(slot) || slot < 1 || slot > pack.total) return pack
  return { ...pack, completed: slot === pack.completed ? slot - 1 : slot }
}

/** Resize without losing the manually recorded deliveries or the payment status. */
export function resizePack(pack: PackProgress, total: number): PackProgress {
  if (!Number.isInteger(total) || total < Math.max(1, pack.completed) || total > MAX_PACK_SIZE) return pack
  return { ...pack, total }
}

/** Linked project approvals are independent; copy only when explicitly selected. */
export function syncPackApprovals(pack: PackProgress, approved: number): PackProgress {
  if (!Number.isInteger(approved) || approved < 0 || approved > pack.total) return pack
  return { ...pack, completed: approved }
}
