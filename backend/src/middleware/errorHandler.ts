import type { ErrorRequestHandler } from "express";
import { HttpError } from "../shared/errors.js";
import { log } from "../shared/logger.js";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  _next,
) => {
  if (error instanceof HttpError) {
    response.status(error.statusCode).json({
      error: {
        message: error.message,
      },
    });
    return;
  }

  // express.json() rejects a malformed body with a 400-status SyntaxError.
  // That is the caller's mistake, not a server fault: answer 400, don't log.
  if (error instanceof SyntaxError && (error as { status?: number }).status === 400) {
    const message = "Request body is not valid JSON";
    if (request.originalUrl.startsWith("/api/robot/")) {
      response.status(400).json({ messageId: null, resultCode: 400, resultMessage: message });
    } else {
      response.status(400).json({ error: { message } });
    }
    return;
  }

  void log({
    level: "error",
    category: "system",
    source: "errorHandler",
    actor: "system",
    message:
      error instanceof Error ? error.message : "Unknown server error",
    details: {
      method: request.method,
      path: request.originalUrl,
      stack: error instanceof Error ? error.stack : undefined,
    },
  }).catch((loggingError: unknown) => {
    console.error("Failed to save unexpected error log:", loggingError);
  });

  response.status(500).json({
    error: {
      message: "Internal server error",
    },
  });
};