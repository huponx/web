import { DEFAULT_SETTINGS, MAX_TIERS, addTier, draftOf, removeTier, mergeConsumerSettings, parseConsumerSettings, parseEvnSettings, readAlerts, readDraft, tierBoundaries, withEvnConsumer } from "./settings";

describe("parseEvnSettings", () => {
  it("gives the defaults when nothing is stored or the text is broken", () => {
    expect(parseEvnSettings("")).toEqual(DEFAULT_SETTINGS);
    expect(parseEvnSettings("{not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseEvnSettings("[]")).toEqual(DEFAULT_SETTINGS);
    expect(parseEvnSettings(JSON.stringify({ bill: { direction: "payable" } }))).toEqual(DEFAULT_SETTINGS);
  });

  it("reads what is stored", () => {
    const evn = { tariff: { tiers: [{ upTo: 100, price: 1000 }, { price: 2000 }], vat: 0.1 }, forecast: "week" };
    expect(parseEvnSettings(JSON.stringify({ evn }))).toEqual(evn);
  });

  it("falls back to the default of what is not valid", () => {
    expect(parseEvnSettings(JSON.stringify({ evn: { tariff: { tiers: [{ price: -1 }], vat: 0.1 }, forecast: "year" } }))).toEqual(DEFAULT_SETTINGS);
    expect(parseEvnSettings(JSON.stringify({ evn: { tariff: { tiers: [{ price: 5 }], vat: 3 }, forecast: "week" } }))).toEqual({ tariff: { tiers: [{ price: 5 }], vat: 0.08 }, forecast: "week" });
  });
});

describe("mergeConsumerSettings", () => {
  it("replaces only the evn key and keeps the other consumers", () => {
    const existing = JSON.stringify({ bill: { direction: "payable" }, evn: { forecast: "week" } });
    const out = JSON.parse(mergeConsumerSettings(existing, DEFAULT_SETTINGS));
    expect(out.bill).toEqual({ direction: "payable" });
    expect(out.evn).toEqual(DEFAULT_SETTINGS);
  });

  it("starts from nothing", () => {
    expect(JSON.parse(mergeConsumerSettings("", DEFAULT_SETTINGS))).toEqual({ evn: DEFAULT_SETTINGS });
    expect(parseConsumerSettings("")).toEqual({});
  });
});

describe("withEvnConsumer", () => {
  it("adds evn once", () => {
    expect(withEvnConsumer(["bill"])).toEqual(["bill", "evn"]);
    expect(withEvnConsumer(["evn", "bill"])).toEqual(["evn", "bill"]);
    expect(withEvnConsumer([])).toEqual(["evn"]);
  });
});

describe("readDraft", () => {
  it("round-trips the defaults, with VAT in percent", () => {
    const d = draftOf(DEFAULT_SETTINGS.tariff);
    expect(d.vatPercent).toBe("8");
    expect(d.tiers[5]).toEqual({ upTo: "", price: "3460" });
    expect(readDraft(d)).toEqual({ tariff: DEFAULT_SETTINGS.tariff, issues: [] });
  });

  it("refuses thresholds that do not increase", () => {
    const d = draftOf(DEFAULT_SETTINGS.tariff);
    d.tiers[2]!.upTo = "100";
    expect(readDraft(d).issues).toEqual([{ code: "upToNotIncreasing", row: 2 }]);
    d.tiers[2]!.upTo = "";
    expect(readDraft(d).issues).toEqual([{ code: "upToInvalid", row: 2 }]);
    d.tiers[2]!.upTo = "0";
    expect(readDraft(d).issues).toEqual([{ code: "upToInvalid", row: 2 }]);
  });

  it("refuses a price below 0 or not a number and a VAT outside 0..100", () => {
    const d = draftOf(DEFAULT_SETTINGS.tariff);
    d.tiers[0]!.price = "-1";
    d.tiers[5]!.price = "abc";
    d.vatPercent = "101";
    expect(readDraft(d).issues).toEqual([{ code: "priceInvalid", row: 0 }, { code: "priceInvalid", row: 5 }, { code: "vatInvalid" }]);
  });

  it("accepts 0 as price and VAT, and a comma as decimal mark", () => {
    const d = draftOf(DEFAULT_SETTINGS.tariff);
    d.tiers[0]!.price = "0";
    d.vatPercent = "8,5";
    const r = readDraft(d);
    expect(r.tariff?.tiers[0]?.price).toBe(0);
    expect(r.tariff?.vat).toBe(0.085);
    d.vatPercent = "0";
    expect(readDraft(d).tariff?.vat).toBe(0);
  });
});

describe("alerts", () => {
  const evnWith = (alerts: unknown) => JSON.stringify({ evn: { alerts } });

  it("reads the thresholds defensively: numbers above 0, no duplicates, ascending, at most 5", () => {
    expect(parseEvnSettings(evnWith({ monthKwh: [300, "x", 200, -1, 0, 200, null, 50.5, 10, 20, 30] })).alerts).toEqual({ monthKwh: [10, 20, 30, 50.5, 200] });
    expect(parseEvnSettings(evnWith({ monthKwh: "nope" })).alerts).toBeUndefined();
    expect(parseEvnSettings(evnWith({ monthKwh: [] })).alerts).toBeUndefined();
    expect(parseEvnSettings(evnWith(5)).alerts).toBeUndefined();
  });

  it("writes the thresholds and keeps the other consumers and the unknown keys of evn", () => {
    const existing = JSON.stringify({ bill: { x: 1 }, evn: { extra: true, alerts: { monthKwh: [1], other: "k" } } });
    const merged = JSON.parse(mergeConsumerSettings(existing, { ...DEFAULT_SETTINGS, alerts: { monthKwh: [200, 300] } }));
    expect(merged).toEqual({ bill: { x: 1 }, evn: { extra: true, tariff: DEFAULT_SETTINGS.tariff, forecast: "month", alerts: { monthKwh: [200, 300], other: "k" } } });
  });

  it("drops the thresholds when there are none", () => {
    const existing = JSON.stringify({ evn: { alerts: { monthKwh: [1] } } });
    expect(JSON.parse(mergeConsumerSettings(existing, DEFAULT_SETTINGS))).toEqual({ evn: DEFAULT_SETTINGS });
  });

  it("validates the fields", () => {
    expect(readAlerts(["300", " ", "200,5"])).toEqual({ monthKwh: [200.5, 300], issues: [] });
    expect(readAlerts([])).toEqual({ monthKwh: [], issues: [] });
    expect(readAlerts(["0", "abc", "1.25", "5", "5"]).issues).toEqual([
      { code: "alertInvalid", row: 0 },
      { code: "alertInvalid", row: 1 },
      { code: "alertDecimals", row: 2 },
      { code: "alertDuplicate", row: 4 },
    ]);
    expect(readAlerts(["1", "2", "3", "4", "5", "6"]).issues).toEqual([{ code: "alertTooMany" }]);
  });

  it("takes the tier boundaries of a tariff", () => {
    expect(tierBoundaries(DEFAULT_SETTINGS.tariff)).toEqual([50, 100, 200, 300, 400]);
  });
});

describe("adding and removing tiers", () => {
  const draft = () => draftOf(DEFAULT_SETTINGS.tariff);

  it("adds a valid tier before the last one: 50 kWh above the tier before, the price of the last tier", () => {
    const d = addTier(draft());
    expect(d.tiers).toHaveLength(7);
    expect(d.tiers[5]).toEqual({ upTo: "450", price: "3460" });
    expect(d.tiers[6]).toEqual(draft().tiers[5]); // the one that takes the rest is still last
    expect(readDraft(d).tariff?.tiers).toHaveLength(7);
  });

  it("adds to a one-tier tariff and keeps a tier that takes the rest", () => {
    const d = addTier({ tiers: [{ upTo: "", price: "2000" }], vatPercent: "8" });
    expect(d.tiers).toEqual([
      { upTo: "50", price: "2000" },
      { upTo: "", price: "2000" },
    ]);
    expect(readDraft(d).tariff?.tiers).toEqual([{ upTo: 50, price: 2000 }, { price: 2000 }]);
  });

  it("stops at MAX_TIERS", () => {
    let d = draft();
    for (let i = 0; i < 20; i++) d = addTier(d);
    expect(d.tiers).toHaveLength(MAX_TIERS);
  });

  it("removes a tier; the last one going makes the one before take the rest; one tier always stays", () => {
    expect(removeTier(draft(), 1).tiers.map((t) => t.price)).toEqual(["1984", "2380", "2998", "3350", "3460"]);
    const lastGone = removeTier(draft(), 5);
    expect(lastGone.tiers).toHaveLength(5);
    expect(readDraft(lastGone).tariff?.tiers.at(-1)).toEqual({ price: 3350 }); // no threshold: it takes the rest
    let d = draft();
    for (let i = 0; i < 10; i++) d = removeTier(d, 0);
    expect(d.tiers).toHaveLength(1);
    expect(removeTier(d, 0)).toBe(d);
    expect(removeTier(draft(), 9).tiers).toHaveLength(6);
  });
});
