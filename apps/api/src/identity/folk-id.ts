export const FOLK_ID_PATTERN = /^f@[a-z0-9]+(?:[._][a-z0-9]+)*$/;
export const FOLK_ID_LOCAL_PART_MIN_LENGTH = 3;
export const FOLK_ID_LOCAL_PART_MAX_LENGTH = 30;

export function normalizeFolkId(value: string) {
  return value.trim().toLowerCase();
}

export function isValidFolkId(value: string) {
  const normalized = normalizeFolkId(value);
  const localPart = normalized.slice(2);
  return (
    normalized.startsWith('f@') &&
    localPart.length >= FOLK_ID_LOCAL_PART_MIN_LENGTH &&
    localPart.length <= FOLK_ID_LOCAL_PART_MAX_LENGTH &&
    FOLK_ID_PATTERN.test(normalized)
  );
}

export function normalizeNameForFolkId(value: string) {
  return value
    .trim()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function createFolkIdCandidate(
  normalizedFirstName: string,
  normalizedLastName: string,
  collisionNumber = 1,
) {
  const suffix = collisionNumber === 1 ? '' : `.${collisionNumber}`;
  const maxNameLength = FOLK_ID_LOCAL_PART_MAX_LENGTH - suffix.length;
  const partBudget = maxNameLength - 1;
  if (
    !normalizedFirstName ||
    !normalizedLastName ||
    !Number.isInteger(collisionNumber) ||
    collisionNumber < 1 ||
    partBudget < 2
  ) {
    return null;
  }

  let firstNameLength = Math.min(
    normalizedFirstName.length,
    Math.ceil(partBudget / 2),
  );
  let lastNameLength = Math.min(
    normalizedLastName.length,
    partBudget - firstNameLength,
  );
  let remaining = partBudget - firstNameLength - lastNameLength;

  const firstNameExtra = Math.min(
    normalizedFirstName.length - firstNameLength,
    remaining,
  );
  firstNameLength += firstNameExtra;
  remaining -= firstNameExtra;
  lastNameLength += Math.min(
    normalizedLastName.length - lastNameLength,
    remaining,
  );

  return `f@${normalizedFirstName.slice(0, firstNameLength)}.${normalizedLastName.slice(0, lastNameLength)}${suffix}`;
}
