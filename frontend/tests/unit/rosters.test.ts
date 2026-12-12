import { describe, expect, test } from "vitest";
import { validateTransferDraft } from "../../src/lib/rosters";

const openTournament = {
  tournament_id: 1,
  status: "registration",
  locked: false,
};

describe("roster transfer draft validation", () => {
  test("rejects locked or closed tournaments", () => {
    expect(
      validateTransferDraft({
        tournament: { ...openTournament, locked: true },
        teamId: 1,
        playerId: 2,
        action: "add",
        proposedRole: "Starter",
        note: "",
        activePlayerIds: [],
      }),
    ).toBe("Roster is locked for this tournament.");

    expect(
      validateTransferDraft({
        tournament: { ...openTournament, status: "completed" },
        teamId: 1,
        playerId: 2,
        action: "add",
        proposedRole: "Starter",
        note: "",
        activePlayerIds: [],
      }),
    ).toBe("Transfers are closed for completed or cancelled tournaments.");
  });

  test("rejects adding an active member or removing an inactive player", () => {
    expect(
      validateTransferDraft({
        tournament: openTournament,
        teamId: 1,
        playerId: 7,
        action: "add",
        proposedRole: "Starter",
        note: "",
        activePlayerIds: [7, 8],
      }),
    ).toBe("Player is already on this team's active roster.");

    expect(
      validateTransferDraft({
        tournament: openTournament,
        teamId: 1,
        playerId: 9,
        action: "remove",
        proposedRole: "",
        note: "",
        activePlayerIds: [7, 8],
      }),
    ).toBe("Player is not currently active on this team.");
  });

  test("requires proposed role on add and accepts valid add or remove drafts", () => {
    expect(
      validateTransferDraft({
        tournament: openTournament,
        teamId: 1,
        playerId: 9,
        action: "add",
        proposedRole: "   ",
        note: "",
        activePlayerIds: [7, 8],
      }),
    ).toBe("Enter a proposed role for the player.");

    expect(
      validateTransferDraft({
        tournament: openTournament,
        teamId: 1,
        playerId: 9,
        action: "add",
        proposedRole: "Duelist",
        note: "Covering for group stage",
        activePlayerIds: [7, 8],
      }),
    ).toBeNull();

    expect(
      validateTransferDraft({
        tournament: openTournament,
        teamId: 1,
        playerId: 7,
        action: "remove",
        proposedRole: "",
        note: "",
        activePlayerIds: [7, 8],
      }),
    ).toBeNull();
  });
});
