import { getRequestListener } from "@hono/node-server";
import app from "./boot";

export default getRequestListener(app.fetch);
