import express from "express";
import apiRoutes from "./routes/index.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { recordRequests } from "./shared/request-journal.js";

const app = express();

// The release puts nginx in front: req.ip should be the real caller (the
// SEER M4 server, a robot, Postman), not the proxy container.
app.set("trust proxy", "loopback, linklocal, uniquelocal");

// Before express.json() so malformed-JSON requests are recorded too.
app.use(recordRequests);
app.use(express.json());

app.get("/", (_request, response) => {
  response.json({
    message: "Hotel ASRS HMI Backend API",
    status: "running",
  });
});

app.get("/health", (_request, response) => {
  response.json({
    status: "ok",
  });
});

app.use("/api", apiRoutes);

app.use(errorHandler);

export default app;