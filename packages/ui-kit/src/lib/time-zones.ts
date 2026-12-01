/**
 * Old names of IANA zones that Chromium still lists (and Safari and Firefox do not) mapped to the current ones, so every
 * browser offers, shows and stores the same value (Asia/Saigon → Asia/Ho_Chi_Minh). The server knows both spellings.
 */
const CURRENT_NAME: Record<string, string> = {
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Dacca": "Asia/Dhaka",
  "Asia/Thimbu": "Asia/Thimphu",
  "Asia/Ujung_Pandang": "Asia/Makassar",
  "Asia/Ulan_Bator": "Asia/Ulaanbaatar",
  "Asia/Macao": "Asia/Macau",
  "Asia/Istanbul": "Europe/Istanbul",
  "Europe/Kiev": "Europe/Kyiv",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Catamarca": "America/Argentina/Catamarca",
  "America/Cordoba": "America/Argentina/Cordoba",
  "America/Jujuy": "America/Argentina/Jujuy",
  "America/Mendoza": "America/Argentina/Mendoza",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Louisville": "America/Kentucky/Louisville",
  "Pacific/Truk": "Pacific/Chuuk",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Yap": "Pacific/Chuuk",
};

/** The current IANA name of a zone (the name itself when it is not an old one). */
export function canonicalTimeZone(zone: string): string {
  return CURRENT_NAME[zone] ?? zone;
}

/** The IANA time zones to choose from, the same in every browser, sorted; `current` is added when the list lacks it. */
export function timeZoneOptions(current?: string): string[] {
  const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  const zones = new Set(list.map(canonicalTimeZone));
  if (current) zones.add(canonicalTimeZone(current));
  return [...zones].sort();
}
