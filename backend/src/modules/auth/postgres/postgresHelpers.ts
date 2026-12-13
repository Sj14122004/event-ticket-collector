/** Postgres error code for a unique index violation. */
export const UNIQUE_VIOLATION = '23505'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Ids come from URLs and cookies; anything that isn't a UUID can't match a row, and would make Postgres throw. */
export const isUuid = (value: string): boolean => UUID_PATTERN.test(value)
