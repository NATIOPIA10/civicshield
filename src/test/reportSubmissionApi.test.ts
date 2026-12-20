import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("citizen report API submission", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_URL", "https://civicshield.example/api");
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("posts the actual report and photo to Django and returns its confirmation", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      reportId: "CS-2026-5831",
      trackingCode: "ABCD-2345",
      submittedAt: "2026-12-17T04:30:00Z",
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    const { submitReportToBackend } = await import("../api/client");
    const photo = new File(["photo-bytes"], "road.jpg", { type: "image/jpeg" });

    const result = await submitReportToBackend({
      category: "infrastructure",
      description: "A damaged road is blocking access near the school.",
      area: "School road",
      lat: 6.4089,
      lng: 38.31,
      photoFile: photo,
    });

    expect(result).toEqual({
      reportId: "CS-2026-5831",
      trackingCode: "ABCD-2345",
      submittedAt: "2026-12-17T04:30:00Z",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://civicshield.example/public/reports");
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(request.method).toBe("POST");
    expect(request.body).toBeInstanceOf(FormData);
    const form = request.body as FormData;
    expect(form.get("category")).toBe("infrastructure");
    expect(form.get("description")).toBe("A damaged road is blocking access near the school.");
    expect(form.get("area")).toBe("School road");
    expect(form.get("lat")).toBe("6.4089");
    expect(form.get("lng")).toBe("38.31");
    expect(form.get("photo")).toMatchObject({
      name: "road.jpg",
      type: "image/jpeg",
      size: photo.size,
    });
  });

  it("rounds high-precision map coordinates to 6 decimal places for Django", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      reportId: "CS-2026-5832",
      trackingCode: "WXYZ-6789",
      submittedAt: "2026-12-17T04:30:00Z",
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    const { submitReportToBackend } = await import("../api/client");

    await submitReportToBackend({
      category: "water",
      description: "A water pipe has been leaking beside the school.",
      area: "Near Dilla City (6.43227, 38.28769)",
      lat: 6.432271984729152,
      lng: 38.28769123456789,
    });

    const form = (fetchMock.mock.calls[0][1] as RequestInit).body as FormData;
    expect(form.get("lat")).toBe("6.432272");
    expect(form.get("lng")).toBe("38.287691");
  });

  it("preserves backend validation errors for the form to display", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      photo: ["Image must not exceed 5 MB."],
    }), { status: 400, headers: { "Content-Type": "application/json" } }));
    const { ReportSubmissionError, submitReportToBackend } = await import("../api/client");

    await expect(submitReportToBackend({
      category: "water",
      description: "A water pipe has been leaking beside the school.",
      area: "School road",
    })).rejects.toMatchObject({
      name: "ReportSubmissionError",
      message: "Your report could not be submitted. Please review the details and try again.",
      fields: { photo: "Image must not exceed 5 MB." },
    } satisfies Partial<InstanceType<typeof ReportSubmissionError>>);
  });

  it("uses the standard failure message instead of exposing backend error details", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      detail: "Private storage credentials are missing.",
    }), { status: 503, headers: { "Content-Type": "application/json" } }));
    const { submitReportToBackend } = await import("../api/client");

    await expect(submitReportToBackend({
      category: "water",
      description: "A water pipe has been leaking beside the school.",
      area: "School road",
    })).rejects.toMatchObject({
      message: "Your report could not be submitted. Please review the details and try again.",
    });
    expect(console.error).toHaveBeenCalledWith(
      "[CivicShield] Report submission API error.",
      expect.objectContaining({
        status: 503,
        detail: "Private storage credentials are missing.",
      }),
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
      "A water pipe has been leaking beside the school.",
    );
  });

  it("uses the standard failure message when the network request fails", async () => {
    fetchMock.mockRejectedValue(new Error("network unavailable"));
    const { submitReportToBackend } = await import("../api/client");

    await expect(submitReportToBackend({
      category: "water",
      description: "A water pipe has been leaking beside the school.",
      area: "School road",
    })).rejects.toMatchObject({
      message: "Your report could not be submitted. Please review the details and try again.",
    });
    expect(console.error).toHaveBeenCalledWith(
      "[CivicShield] Report submission request failed before a response.",
      expect.any(Error),
    );
  });

  it("uses the same-origin Django proxy for citizen submission without enabling other mock-backed portals", async () => {
    vi.stubEnv("VITE_API_URL", "");
    vi.stubEnv("VITE_PUBLIC_API_URL", "");
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      reportId: "CS-2026-5831",
      trackingCode: "ABCD-2345",
      submittedAt: "2026-12-17T04:30:00Z",
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    const { isLiveBackendEnabled, isPublicBackendEnabled, submitReportToBackend } = await import("../api/client");

    expect(isLiveBackendEnabled()).toBe(false);
    expect(isPublicBackendEnabled()).toBe(true);
    await submitReportToBackend({
      category: "water",
      description: "A water pipe has been leaking beside the school.",
      area: "School road",
    });

    expect(fetchMock.mock.calls[0][0]).toBe("/public/reports");
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(request.credentials).toBe("omit");
  });

  it("sends tracking credentials only in the POST body, never in the request URL", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      id: "CS-2026-5831",
      category: "water",
      status: "under_review",
      description: "A pipe has been leaking beside the school since this morning.",
      area: "School road near the main gate",
      submittedAt: "2026-12-16T05:30:00Z",
      lastUpdatedAt: "2026-12-17T06:00:00Z",
      statusLabel: "Under review",
      organizationName: null,
      isResolved: false,
      timeline: [{
        status: "submitted",
        label: "Received",
        at: "2026-12-16T05:30:00Z",
        description: "Your report was received.",
      }],
      resolution: null,
      resolutionDate: null,
      evidenceUrl: null,
      categoryChanged: false,
      feedbackGiven: false,
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const { trackReportFromBackend } = await import("../api/client");

    const tracked = await trackReportFromBackend("CS-2026-5831", "ABCD-2345");

    expect(tracked?.organizationName).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://civicshield.example/public/reports/track");
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(request.method).toBe("POST");
    expect(request.body).toBe(JSON.stringify({
      reportId: "CS-2026-5831",
      trackingCode: "ABCD-2345",
    }));
  });
});
