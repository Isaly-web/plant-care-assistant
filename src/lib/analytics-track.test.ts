import { describe, it, expect } from "vitest";
import { isValidIncomingEvent, mapHubStatus, prepareHubEvents } from "./analytics-track";

const good = {
  event_id: "11111111-1111-1111-1111-111111111111",
  event_name: "dashboard_viewed",
  session_id: "s1",
  anonymous_id: "a1",
  external_user_id: "u1",
  timestamp: "2026-10-14T10:00:00.000Z",
  properties: { household_id: "h1" },
};

describe("prepareHubEvents (the /api/public/track proxy)", () => {
  it("maps fields to the Hub shape and forwards event_id as properties.$event_id", () => {
    const { events, dropped } = prepareHubEvents([good], {});
    expect(dropped).toBe(0);
    expect(events[0]).toEqual({
      eventName: "dashboard_viewed",
      externalUserId: "u1",
      anonymousId: "a1",
      sessionId: "s1",
      occurredAt: "2026-10-14T10:00:00.000Z",
      properties: { household_id: "h1", $event_id: good.event_id },
    });
  });

  it("drops invalid events individually and keeps the valid ones", () => {
    const { events, dropped } = prepareHubEvents(
      [
        good,
        { ...good, event_name: "" },
        { ...good, session_id: undefined },
        { ...good, event_name: "x".repeat(201) },
        { ...good, external_user_id: "u".repeat(201) },
        { ...good, timestamp: "t".repeat(51) },
        { ...good, properties: "not an object" },
        null,
        "string",
        { ...good, event_name: "second_good" },
      ],
      {},
    );
    expect(events.map((e) => e.eventName)).toEqual(["dashboard_viewed", "second_good"]);
    expect(dropped).toBe(8);
  });

  it("masks invite/reset secrets server-side even if an old client sent them", () => {
    const { events } = prepareHubEvents(
      [
        {
          ...good,
          event_name: "$context",
          properties: {
            landingPage: "/invite/TOKEN-ABC",
            referrer: "https://a.example/reset-password?code=Z",
          },
        },
      ],
      {},
    );
    expect(events[0]!.properties.landingPage).toBe("/invite/:token");
    expect(events[0]!.properties.referrer).toBe("https://a.example/reset-password");
    expect(JSON.stringify(events)).not.toMatch(/TOKEN-ABC|code=Z/);
  });

  it("adds geo only to $context", () => {
    const { events } = prepareHubEvents([{ ...good, event_name: "$context" }, good], {
      country: "SE",
      region: "AB",
    });
    expect(events[0]!.properties).toMatchObject({ country: "SE", region: "AB" });
    expect(events[1]!.properties.country).toBeUndefined();
  });

  it("ignores a malformed or oversized event_id and an existing $event_id", () => {
    const long = prepareHubEvents([{ ...good, event_id: "x".repeat(65) }], {}).events[0]!;
    expect(long.properties.$event_id).toBeUndefined();
    const keep = prepareHubEvents([{ ...good, properties: { $event_id: "mine" } }], {}).events[0]!;
    expect(keep.properties.$event_id).toBe("mine");
  });

  it("accepts events from an old client that sends no event_id", () => {
    const { event_id: _omit, ...legacy } = good;
    const { events } = prepareHubEvents([legacy], {});
    expect(events).toHaveLength(1);
    expect(events[0]!.properties.$event_id).toBeUndefined();
  });

  it("isValidIncomingEvent rejects non-objects and arrays", () => {
    expect(isValidIncomingEvent(null)).toBe(false);
    expect(isValidIncomingEvent([])).toBe(false);
    expect(isValidIncomingEvent(good)).toBe(true);
  });
});

describe("mapHubStatus", () => {
  it("tells the SDK a rejected payload is permanent (400), not a server error", () => {
    for (const s of [400, 413, 422]) expect(mapHubStatus(s, null)).toEqual({ status: 400 });
  });
  it("passes 429 through with Retry-After", () => {
    expect(mapHubStatus(429, "30")).toEqual({ status: 429, retryAfter: "30" });
    expect(mapHubStatus(429, null)).toEqual({ status: 429 });
  });
  it("maps everything else to a retryable 502", () => {
    for (const s of [401, 403, 404, 500, 502, 503])
      expect(mapHubStatus(s, null)).toEqual({ status: 502 });
  });
});
