export const CHECKIN_KEY = 'checkin';
/** Fired on window whenever the check-in changes, so every room's list can update at once. */
export const CHECKIN_CHANGED_EVENT = 'dha-queue-checkin-changed';

const notifyCheckinChanged = () => window.dispatchEvent(new Event(CHECKIN_CHANGED_EVENT));

export const checkInRoom = (providerUuid: string, queueRoom: string) => {
  const checkInVal = formatCheckinValue(providerUuid, queueRoom);
  localStorage.setItem(CHECKIN_KEY, checkInVal);
  notifyCheckinChanged();
};

const formatCheckinValue = (providerUuid: string, queueRoom: string): string => {
  return (queueRoom + providerUuid).replaceAll(' ', '');
};

export const getCheckinValue = (): string | null => {
  return localStorage.getItem(CHECKIN_KEY) ?? null;
};

export const checkOutRoom = () => {
  localStorage.removeItem(CHECKIN_KEY);
  notifyCheckinChanged();
};

export const isCheckedIn = (providerUuid: string, queueRoom): boolean => {
  if (!providerUuid || !queueRoom) {
    return false;
  }
  const checkInVal = formatCheckinValue(providerUuid, queueRoom);
  const cachedCheckedInVal = getCheckinValue();
  return checkInVal === cachedCheckedInVal;
};
