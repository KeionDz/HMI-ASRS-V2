import type { AgvState } from "../agv/agv.types.js";
import type { AsrsCallResult } from "../asrs-interface/asrs-interface.client.js";
import {
  liftStatus,
  moveLift,
  moveShutter,
  shutterStatus,
} from "../asrs-interface/asrs-interface.service.js";
import {
  listRobotEvents,
  assertRobotExists,
  recordEvent,
  recordHeartbeat,
  runOnce,
} from "./robot.repository.js";
import type {
  RobotCommandInput,
  RobotEventInput,
  RobotHeartbeatInput,
  RobotReply,
} from "./robot.types.js";

export function reply<T>(
  status: number,
  messageId: string | null,
  resultMessage: string,
  data?: T,
): RobotReply<T> {
  return {
    status,
    body: { messageId, resultCode: 0, resultMessage, ...(data === undefined ? {} : { data }) },
  };
}

export async function heartbeat(input: RobotHeartbeatInput): Promise<RobotReply<{ robot: AgvState }>> {
  const robot = await recordHeartbeat(input);
  return reply(200, null, "Heartbeat received", { robot });
}

export async function event(input: RobotEventInput, rawBody: unknown) {
  return runOnce(
    { messageId: input.messageId, robotId: input.robotId, route: "events", body: rawBody },
    async (client) => {
      const result = await recordEvent(client, input);
      return reply(200, input.messageId, result.note ?? "Event recorded", {
        eventId: result.eventId,
        robot: result.robot,
      });
    },
  );
}

// ── Scissor lift and shutter door commands, forwarded to the ASRS ──────────

export type RobotCommand = "scissor-lift/up" | "scissor-lift/down" | "shutter-door/open" | "shutter-door/close";

function sendToAsrs(command: RobotCommand, who: { actor: string; messageId: string }): Promise<AsrsCallResult> {
  switch (command) {
    case "scissor-lift/up":
      return moveLift("up", who);
    case "scissor-lift/down":
      return moveLift("down", who);
    case "shutter-door/open":
      return moveShutter("open", who);
    case "shutter-door/close":
      return moveShutter("close", who);
  }
}

// Accepted by the ASRS: 200, resultCode 0. Refused by the ASRS (busy,
// emergency stop, interlock, already in position, …): 409 with the ASRS's own
// ResultCode and message. Both are final answers for this messageId and are
// stored. If the ASRS cannot be reached, nothing is stored and the error is
// thrown (502/503/504): the robot retries with the SAME messageId, which
// reaches the ASRS with the same InterId.
export async function command(commandName: RobotCommand, input: RobotCommandInput, rawBody: unknown) {
  return runOnce(
    { messageId: input.messageId, robotId: input.robotId, route: commandName, body: rawBody },
    async (client) => {
      await assertRobotExists(client, input.robotId);
      const result = await sendToAsrs(commandName, { actor: input.robotId, messageId: input.messageId });
      const asrs = {
        InterId: result.interId,
        ResultCode: result.reply.ResultCode,
        ResultMessage: result.reply.ResultMessage,
      };
      if (result.accepted) {
        return reply(200, input.messageId, "Accepted by the ASRS; poll the status until the move is finished", { asrs });
      }
      return {
        status: 409,
        body: {
          messageId: input.messageId,
          resultCode: 409,
          resultMessage: `ASRS refused: ${result.reply.ResultCode} ${result.reply.ResultMessage}`.trim(),
          data: { asrs },
        },
      };
    },
  );
}

export async function scissorLiftStatus(robotId: string) {
  return reply(200, null, "OK", { scissorLift: await liftStatus({ actor: robotId }) });
}

export async function shutterDoorStatus(robotId: string) {
  return reply(200, null, "OK", { shutterDoor: await shutterStatus({ actor: robotId }) });
}

// Operator screen (read-only).
export async function operatorRobotEvents(robotId: string | null, limit: number) {
  return listRobotEvents(robotId, limit);
}
