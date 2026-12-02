// ISO-3166 alpha-2 codes (PayGrid card billing `country`). Labels come from Intl.DisplayNames.
const CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

let cache: { code: string; name: string }[] | null = null;

export function countryOptions(): { code: string; name: string }[] {
  if (cache) return cache;
  const dn = new Intl.DisplayNames(["en"], { type: "region" });
  cache = CODES.map((code) => ({ code, name: dn.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
  return cache;
}

const ALIASES: Record<string, string> = {
  uk: "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "great britain": "GB",
  usa: "US",
  "united states of america": "US",
  america: "US",
  holland: "NL",
  zanzibar: "TZ",
  "south korea": "KR",
  russia: "RU",
  uae: "AE",
};

/** Best-effort free-text country → ISO-2 (null when unknown). */
export function countryToIso(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  if (/^[A-Za-z]{2}$/.test(s) && CODES.includes(s.toUpperCase())) return s.toUpperCase();
  const lower = s.toLowerCase();
  if (ALIASES[lower]) return ALIASES[lower];
  return countryOptions().find((c) => c.name.toLowerCase() === lower)?.code ?? null;
}

export function isIsoCountry(code: string): boolean {
  return CODES.includes(code);
}
